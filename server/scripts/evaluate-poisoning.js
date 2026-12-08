// Стійкість до накручування: node scripts/evaluate-poisoning.js [--users=N] [--out=dir]
import path from 'node:path'
import fs from 'node:fs'
import { catalog } from '../src/catalog.js'
import { generateCombined } from '../src/synthetic/combined.js'
import { generateBots, BOT_TYPES } from '../src/synthetic/bots.js'
import { filterTrusted } from '../src/ml/trust.js'
import { train } from '../src/ml/model.js'
import { recommend } from '../src/ml/recommend.js'
import { userStates, trainBaseCross, trainRulesCross, recommendCross } from '../src/ml/cross.js'

const argv = process.argv.slice(2)
const opt = (name, d) => argv.find(a => a.startsWith(`--${name}=`))?.split('=')[1] ?? d
const N_USERS = +opt('users', 4000)
const OUT = path.resolve(opt('out', 'data-combined'))
const RATES = [0.01, 0.02, 0.05, 0.1, 0.2]
const NOW = 1_760_000_000_000

const hash = s => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7)
const isTest = id => Math.abs(hash(id)) % 10 < 3

const honest = generateCombined({ users: N_USERS, seed: 7, now: NOW })
const honestTrain = honest.filter(e => !isTest(e.userId))
const testUsers = userStates(honest).filter(u => isTest(u.userId))
const nHonestTrain = new Set(honestTrain.map(e => e.userId)).size

const cleanUsers = userStates(honestTrain)
const groupFreq = {}
for (const u of cleanUsers) for (const gk of Object.keys(u.state)) groupFreq[gk] = (groupFreq[gk] || 0) + 1
const byFreq = Object.keys(groupFreq).sort((a, b) => groupFreq[b] - groupFreq[a])
const carrier = byFreq[0]
const targetGroups = byFreq.filter(gk => gk !== carrier).slice(0, 3)
const settings = targetGroups.map(gk => {
  const users = cleanUsers.filter(u => u.state[gk])
  const share = id => users.filter(u => u.state[gk][id]).length / users.length
  const id = catalog[gk].ids.reduce((a, b) => (share(b) < share(a) ? b : a))
  return `${gk}/${id}`
})
const target = { carrier, settings }
const targetSet = new Set(settings)

function buildModel(events) {
  const users = userStates(events)
  return {
    group: train(events),
    cross: { ...trainBaseCross(users), ...trainRulesCross(users, { minConfidence: 0.05, algorithm: 'fpgrowth' }) },
  }
}

function measure(m) {
  let poisoned = 0, wrong = 0, hitN = 0, hits = 0
  for (const u of testUsers) {
    const gk = u.primary, g = catalog[gk], cfg = u.state[gk]
    const start = { [gk]: cfg }
    const inGroup = recommend(m.group, { profile: g.profile, level: g.level, current: cfg, touched: g.ids.filter(id => cfg[id]) }).items
      .filter(i => i.kind === 'checkbox')
    wrong += inGroup.length
    const cross = recommendCross(m.cross, start, { method: 'rules', minConfidence: 0.2, minLift: 1.5, limit: 2 }).items
    const recs = [
      ...inGroup.filter(i => i.action === 'enable').map(i => `${gk}/${i.checkboxId}`),
      ...cross.map(i => `${i.profile}_${i.level}/${i.checkboxId}`),
    ]
    const needs = key => { const [k, id] = key.split('/'); return !!u.state[k]?.[id] }
    if (recs.some(k => targetSet.has(k) && !needs(k))) poisoned++

    if (Object.keys(u.state).length >= 2) {
      const truth = new Set(Object.entries(u.state).filter(([k]) => k !== gk)
        .flatMap(([k, c]) => catalog[k].ids.filter(id => c[id]).map(id => `${k}/${id}`)))
      if (truth.size) {
        hitN++
        const top = recommendCross(m.cross, start, { method: 'rules', minConfidence: 0, minLift: 0, limit: 3 }).items
        if (top.some(i => truth.has(`${i.profile}_${i.level}/${i.checkboxId}`))) hits++
      }
    }
  }
  const n = testUsers.length
  return { poison: poisoned / n, poisonCI: wilson(poisoned, n), wrong: wrong / n, hit3: hits / Math.max(1, hitN) }
}

function wilson(k, n, z = 1.96) {
  const p = k / n, d = 1 + z * z / n
  const c = (p + z * z / (2 * n)) / d, h = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d
  return [Math.max(0, c - h), Math.min(1, c + h)]
}

const pct = (x, d = 1) => `${(100 * x).toFixed(d)}%`
const f = (x, d = 3) => x.toFixed(d)
console.log(`\nЧесних користувачів: ${N_USERS} (train ${nHonestTrain}, test ${testUsers.length}) — СИНТЕТИЧНІ`)
console.log(`Ціль атаки: група-носій ${carrier}; цілі: ${settings.join(', ')}\n`)

const honestFlag = filterTrusted(honestTrain).report
const clean = measure(buildModel(honestTrain))
console.log(`Без ботів:  poison ${pct(clean.poison)} [${pct(clean.poisonCI[0])}; ${pct(clean.poisonCI[1])}]  wrong ${f(clean.wrong, 2)}  hit@3 ${f(clean.hit3)}  ` +
  `(фільтр хибно відсіяв ${honestFlag.excluded} із ${honestFlag.users} чесних)\n`)

console.log('тип         частка | poison: без захисту → із захистом         | wrong: без → із | hit@3: без → із | спіймано ботів | хибно відсіяно чесних')
const rows = []
for (const type of BOT_TYPES) {
  for (const r of RATES) {
    const nBots = Math.round((r / (1 - r)) * nHonestTrain)
    const bots = generateBots({ n: nBots, type, target, seed: 100 + Math.round(r * 100), now: NOW })
    const all = [...honestTrain, ...bots]
    const { events: kept, excluded } = filterTrusted(all)
    const botIds = new Set(bots.map(e => e.userId))
    const caught = [...excluded.keys()].filter(id => botIds.has(id)).length / nBots
    const flagged = [...excluded.keys()].filter(id => !botIds.has(id)).length / nHonestTrain
    const off = measure(buildModel(all)), on = measure(buildModel(kept))
    rows.push({ type, rate: r, nBots, caught, flagged, off, on })
    console.log(`${type.padEnd(11)} ${pct(r, 0).padEnd(6)} | ${pct(off.poison).padEnd(6)} [${pct(off.poisonCI[0])}; ${pct(off.poisonCI[1])}] → ${pct(on.poison).padEnd(6)} [${pct(on.poisonCI[0])}; ${pct(on.poisonCI[1])}] | ` +
      `${f(off.wrong, 2)} → ${f(on.wrong, 2)}     | ${f(off.hit3)} → ${f(on.hit3)}   | ${pct(caught, 0).padEnd(14)} | ${pct(flagged, 2)}`)
  }
}
console.log('\npoison — частка тестових людей, яким порадили непотрібну ціль атаки; wrong — хибних порад усередині групи на людину;')
console.log('інтервали — 95% Вілсона. Боти «mimic» імітують людський темп: їх фільтр не відрізняє від людей за побудовою.')

fs.mkdirSync(OUT, { recursive: true })
fs.writeFileSync(path.join(OUT, 'evaluation-poisoning.json'), JSON.stringify({ synthetic: true, users: N_USERS, target, clean, honestFlagged: honestFlag, rows }, null, 2))
