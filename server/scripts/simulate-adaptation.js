// Статичні проти адаптивних профілів: node scripts/simulate-adaptation.js [dataDir] [--sessions=N] [--users=N]
import path from 'node:path'
import fs from 'node:fs'
import { openStore } from '../src/store.js'
import { catalog } from '../src/catalog.js'
import { train } from '../src/ml/model.js'
import { recommend } from '../src/ml/recommend.js'
import { userStates, trainBaseCross, trainRulesCross, recommendCross } from '../src/ml/cross.js'
import { mulberry32 } from '../src/ml/kmeans.js'
import { withoutSynthetic } from '../src/ml/features.js'

const argv = process.argv.slice(2)
const num = (name, d) => +(argv.find(a => a.startsWith(`--${name}=`))?.split('=')[1] ?? d)
const dir = path.resolve(argv.find(a => !a.startsWith('--')) || 'data-combined')
const T = num('sessions', 6), MAX_USERS = num('users', 1000), K = 3
const TARGET_F1 = 0.8

const all = await (await openStore(dir)).readAll()
const events = argv.includes('--real-only') ? withoutSynthetic(all) : all
const synthetic = events.length > 0 && events.every(e => e.synthetic)
const hash = s => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7)
const isTest = id => Math.abs(hash(id)) % 10 < 3

function buildModels(trainEvents) {
  const users = userStates(trainEvents)
  return {
    group: train(trainEvents),
    cross: { ...trainBaseCross(users), ...trainRulesCross(users, { minConfidence: 0.05, algorithm: 'fpgrowth' }) },
  }
}
const trainEvents = events.filter(e => !isTest(e.userId))
const full = buildModels(trainEvents)
const coldIds = new Set(userStates(trainEvents).slice(0, 20).map(u => u.userId))
const cold = buildModels(trainEvents.filter(e => coldIds.has(e.userId)))

const testUsers = userStates(events).filter(u => isTest(u.userId))
  .sort((a, b) => hash(a.userId) - hash(b.userId))

const CROSS_MIN_CONF = 0.3
function getRecs(models, state, rejected) {
  const items = []
  for (const [gk, cfg] of Object.entries(state)) {
    const g = catalog[gk]
    const touched = g.ids.filter(id => cfg[id])
    const r = recommend(models.group, { profile: g.profile, level: g.level, current: cfg, touched, rejected })
    for (const it of r.items) if (it.kind === 'checkbox') items.push({ gk, id: it.checkboxId, action: it.action, share: it.share })
  }
  const rc = recommendCross(models.cross, state, { method: 'rules', minConfidence: CROSS_MIN_CONF, minLift: 1.2, rejected, limit: 20 })
  for (const it of rc.items) items.push({ gk: `${it.profile}_${it.level}`, id: it.checkboxId, action: 'enable', share: it.share })
  const seen = new Set()
  return items.sort((a, b) => b.share - a.share).filter(r => !seen.has(r.gk + r.id) && seen.add(r.gk + r.id)).slice(0, K)
}

const keyOf = (gk, id) => `${gk}/${id}`
const onSet = state => new Set(Object.entries(state).flatMap(([gk, cfg]) => catalog[gk].ids.filter(id => cfg[id]).map(id => keyOf(gk, id))))

function quality(state, idealOn) {
  const A = onSet(state)
  let tp = 0
  for (const k of A) if (idealOn.has(k)) tp++
  const p = A.size ? tp / A.size : 0, r = idealOn.size ? tp / idealOn.size : 0
  return { f1: p + r ? (2 * p * r) / (p + r) : 0, unmet: idealOn.size - tp, annoy: A.size - tp }
}

function simulate(user, dynamic, scn, models, u) {
  const ideal = user.state
  const idealOn = onSet(ideal)
  const g0 = catalog[user.primary]
  const state = { [user.primary]: Object.fromEntries(g0.ids.map(id => [id, true])) }
  const rejected = []
  const log = [quality(state, idealOn)]
  let actions = 0, shown = 0, accepted = 0, cumulative = 0, reached = null
  if (log[0].f1 >= TARGET_F1) reached = 0

  for (let t = 1; t <= T; t++) {
    if (dynamic) {
      getRecs(models, state, rejected).forEach((rec, i) => {
        shown++; actions++
        const correct = rec.gk in ideal ? ideal[rec.gk][rec.id] === (rec.action === 'enable') : rec.action === 'disable'
        if (u.acc[t][i] < (correct ? scn.pAcc : scn.pErr)) {
          accepted++
          if (!state[rec.gk]) state[rec.gk] = Object.fromEntries(catalog[rec.gk].ids.map(id => [id, false]))
          state[rec.gk][rec.id] = rec.action === 'enable'
        } else rejected.push(`${rec.gk}_${rec.id}`)
      })
    }
    if (u.manual[t] < scn.pManual) {
      const wrong = []
      for (const [gk, cfg] of Object.entries(ideal)) for (const id of catalog[gk].ids) {
        if (!!(state[gk]?.[id]) !== !!cfg[id]) wrong.push([gk, id])
      }
      if (wrong.length) {
        const [gk, id] = wrong[Math.floor(u.pick[t] * wrong.length)]
        if (!state[gk]) state[gk] = Object.fromEntries(catalog[gk].ids.map(i => [i, false]))
        state[gk][id] = !state[gk][id]
        actions++
      }
    }
    const q = quality(state, idealOn)
    log.push(q)
    cumulative += q.f1
    if (reached === null && q.f1 >= TARGET_F1) reached = t
  }
  const last = log[T]
  return { f1Start: log[0].f1, f1End: last.f1, f1Mean: cumulative / T, unmet: last.unmet, annoy: last.annoy, actions, shown, accepted, reached }
}

const BASE = { pManual: 0.3, pAcc: 0.7, pErr: 0.1 }
const SCENARIOS = [
  { id: 'S1', name: 'Один стан (одна група)',        ...BASE, filter: u => Object.keys(u.state).length === 1, models: full },
  { id: 'S2', name: 'Коморбідність (≥2 групи)',      ...BASE, filter: u => Object.keys(u.state).length >= 2, models: full },
  { id: 'S3', name: 'Холодний старт (20 людей у моделі)', ...BASE, filter: () => true, models: cold },
  { id: 'S4', name: 'Пасивний користувач (pManual=0.05)', ...BASE, pManual: 0.05, filter: () => true, models: full },
  { id: 'S5', name: 'Активний користувач (pManual=0.8)',  ...BASE, pManual: 0.8,  filter: () => true, models: full },
  { id: 'S6', name: 'Ненадійний користувач (pAcc=0.4, pErr=0.3)', ...BASE, pAcc: 0.4, pErr: 0.3, filter: () => true, models: full },
]

const boot = (diffs, B = 2000) => {
  const r = mulberry32(5), n = diffs.length, ms = []
  for (let b = 0; b < B; b++) { let s = 0; for (let i = 0; i < n; i++) s += diffs[Math.floor(r() * n)]; ms.push(s / n) }
  ms.sort((a, b) => a - b)
  return { lo: ms[Math.floor(B * 0.025)], hi: ms[Math.floor(B * 0.975)] }
}
const mean = xs => xs.reduce((s, x) => s + x, 0) / (xs.length || 1)
const f = (x, d = 2) => x.toFixed(d)

console.log(`\nДані: ${dir}${synthetic ? '  [СИНТЕТИЧНІ — результат показує поведінку за припущень моделі]' : ''}`)
console.log(`Сесій: ${T}, порад за сесію: ≤${K}; прихована «ідеальна» конфігурація; hold-out користувачі (≤${MAX_USERS} на сценарій)\n`)

const report = []
for (const scn of SCENARIOS) {
  const users = testUsers.filter(scn.filter).slice(0, MAX_USERS)
  const S = [], D = []
  for (const user of users) {
    const r = mulberry32(hash(user.userId) ^ 0x9e3779b9)
    const u = { manual: [], pick: [], acc: [] }
    for (let t = 0; t <= T; t++) { u.manual.push(r()); u.pick.push(r()); u.acc.push([r(), r(), r()]) }
    S.push(simulate(user, false, scn, scn.models, u))
    D.push(simulate(user, true, scn, scn.models, u))
  }
  const diffs = D.map((d, i) => d.f1End - S[i].f1End)
  const ci = boot(diffs), dm = mean(diffs)
  const pct = xs => `${f(100 * xs.filter(x => x.reached !== null).length / xs.length, 0)}%`
  const sig = ci.lo > 0 ? '▲ значуще краще' : ci.hi < 0 ? '▼ значуще гірше' : '≈ не відрізняється'
  console.log(`${scn.id}. ${scn.name}  (n=${users.length})`)
  console.log(`   F1 старт ${f(mean(S.map(x => x.f1Start)))} → кінець: статичний ${f(mean(S.map(x => x.f1End)))} | динамічний ${f(mean(D.map(x => x.f1End)))}   Δ=${dm >= 0 ? '+' : ''}${f(dm, 3)} [${f(ci.lo, 3)}; ${f(ci.hi, 3)}] ${sig}`)
  console.log(`   потрібні, але вимкнені (unmet): ${f(mean(S.map(x => x.unmet)))} → ${f(mean(D.map(x => x.unmet)))}   зайві увімкнені (annoy): ${f(mean(S.map(x => x.annoy)))} → ${f(mean(D.map(x => x.annoy)))}`)
  console.log(`   дій користувача: ${f(mean(S.map(x => x.actions)))} → ${f(mean(D.map(x => x.actions)))}   досягли F1≥${TARGET_F1}: ${pct(S)} → ${pct(D)}   прийнято порад: ${f(100 * D.reduce((s, x) => s + x.accepted, 0) / Math.max(1, D.reduce((s, x) => s + x.shown, 0)), 0)}% з ${f(mean(D.map(x => x.shown)), 1)} показаних/користувача\n`)
  report.push({ id: scn.id, name: scn.name, n: users.length, static: S, dynamic: D.length, deltaF1: dm, ci })
}
console.log('Δ — різниця F1 після останньої сесії (динамічний − статичний), 95% bootstrap CI по парах користувачів.')
fs.writeFileSync(path.join(dir, 'simulation-adaptation.json'), JSON.stringify({ synthetic, sessions: T, scenarios: report.map(({ id, name, n, deltaF1, ci }) => ({ id, name, n, deltaF1, ci })) }, null, 2))
