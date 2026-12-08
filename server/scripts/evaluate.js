// Порівняння методів усередині групи: node scripts/evaluate.js [dataDir] [--real-only] [--gemini=N]
import path from 'node:path'
import fs from 'node:fs'
import { openStore } from '../src/store.js'
import { catalog, groupKey } from '../src/catalog.js'
import { applySnapshots, finalSnapshots, fullConfig, enabled, withoutSynthetic } from '../src/ml/features.js'
import { train } from '../src/ml/model.js'
import { recommend } from '../src/ml/recommend.js'
import { trainRules, recommendRules } from '../src/ml/rules.js'
import { trainKnnGroup, recommendKnnGroup } from '../src/ml/knnGroup.js'
import { mulberry32 } from '../src/ml/kmeans.js'
import { suggestFlips, geminiEnabled } from '../src/gemini.js'

const dir = path.resolve(process.argv.slice(2).find(a => !a.startsWith('--')) || 'data')
const geminiN = +(process.argv.find(a => a.startsWith('--gemini='))?.split('=')[1] || 0)
const THRESHOLDS = [0.7, 0.8, 0.9]
const MAIN_T = 0.7

fs.mkdirSync(dir, { recursive: true })
const allEvents = await (await openStore(dir)).readAll()
const events = process.argv.includes('--real-only') ? withoutSynthetic(allEvents) : allEvents
const synthetic = events.length > 0 && (fs.existsSync(path.join(dir, 'SYNTHETIC')) || events.every(e => e.synthetic))
const nSynthetic = events.filter(e => e.synthetic).length

const hash = s => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7)
const isTest = userId => Math.abs(hash(userId)) % 10 < 3

const trainEvents = events.filter(e => !isTest(e.userId))
const model = train(trainEvents)
const rulesModel = trainRules(trainEvents)
const knnModel = trainKnnGroup(trainEvents)
const tests = finalSnapshots(applySnapshots(events)).filter(s => isTest(s.userId))

const hamming = (g, a, b) => g.ids.filter(id => a[id] !== b[id]).length
const applyIds = (cfg, ids) => { const o = { ...cfg }; for (const id of ids) o[id] = !o[id]; return o }
const checkboxIds = rec => rec.items.filter(i => i.kind === 'checkbox').map(i => i.checkboxId)

const arms = {}
const arm = name => (arms[name] ??= { effort: 0, n: 0, tp: 0, fp: 0, fn: 0, nonEmpty: 0, per: new Map() })
let testIdx = -1
const record = (name, g, start, after, truth, manual) => {
  const flips = g.ids.filter(id => start[id] !== after[id])
  const need = g.ids.filter(id => start[id] !== truth[id])
  const A = arm(name)
  A.n++
  A.nonEmpty += flips.length ? 1 : 0
  A.effort += manual + hamming(g, after, truth)
  A.tp += flips.filter(id => need.includes(id)).length
  A.fp += flips.filter(id => !need.includes(id)).length
  A.fn += need.filter(id => !flips.includes(id)).length
  const tp = flips.filter(id => need.includes(id)).length
  A.per.set(testIdx, { effort: manual + hamming(g, after, truth), tp, fp: flips.length - tp, fn: need.length - tp })
}

let geminiLeft = geminiEnabled() ? geminiN : 0
for (const s of tests) {
  const key = groupKey(s.profile, s.level)
  const g = catalog[key]
  const truth = s.config
  const on = enabled(g, truth)
  if (!on.length) continue
  testIdx++
  const touched = on.slice(0, 1)
  const start = applyIds(fullConfig(g), touched)
  const ctx = { profile: s.profile, level: s.level, current: start, touched }

  arm('manual').n++
  arm('manual').effort += on.length
  arm('manual').per.set(testIdx, { effort: on.length, tp: 0, fp: 0, fn: 0 })
  arm('static').n++
  arm('static').effort += 1 + (g.ids.length - on.length)
  arm('static').per.set(testIdx, { effort: 1 + (g.ids.length - on.length), tp: 0, fp: 0, fn: 0 })

  const gm = model.groups[key]
  for (const T of THRESHOLDS) {
    if (gm) {
      const popModel = { ...model, groups: { [key]: { ...gm, k: 1 } } }
      record(`popularity@${T}`, g, start, applyIds(start, checkboxIds(recommend(popModel, { ...ctx, minConfidence: T }))), truth, touched.length)
    }
    record(`cluster@${T}`, g, start, applyIds(start, checkboxIds(recommend(model, { ...ctx, minConfidence: T }))), truth, touched.length)
    record(`rules@${T}`, g, start, applyIds(start, checkboxIds(recommendRules(rulesModel, { ...ctx, minConfidence: T }))), truth, touched.length)
    record(`knn@${T}`, g, start, applyIds(start, checkboxIds(recommendKnnGroup(knnModel, { ...ctx, minConfidence: T }))), truth, touched.length)
  }

  if (geminiLeft > 0 && gm) {
    geminiLeft--
    const flips = await suggestFlips({ profile: s.profile, level: s.level, current: start, touched, adoption: gm.adoption })
    record('gemini', g, start, applyIds(start, flips), truth, touched.length)
  }
}

const f = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '—')
const rows = Object.entries(arms).map(([name, { per, ...a }]) => {
  const p = a.tp / (a.tp + a.fp), r = a.tp / (a.tp + a.fn)
  return { name, n: a.n, effort: a.effort / a.n, precision: p, recall: r, f1: (2 * p * r) / (p + r), coverage: a.nonEmpty / a.n }
})
const staticEffort = rows.find(r => r.name === 'static')?.effort
const manualEffort = rows.find(r => r.name === 'manual')?.effort

console.log(`\nДані: ${dir}${synthetic ? '  [СИНТЕТИЧНІ — лише перевірка конвеєра]' : ''}${nSynthetic && !synthetic ? `  [містять ${nSynthetic} синтетичних подій; --real-only щоб виключити]` : ''}`)
console.log(`Train: ${model.nUsers} користувачів, test: ${tests.length} знімків\n`)
console.log('Гілка            N     зусилля   Δ до static   Δ до manual   precision  recall   F1     покриття')
for (const r of rows) {
  const base = r.name === 'static' || r.name === 'manual'
  const delta = base ? '' : `${f((1 - r.effort / staticEffort) * 100, 1)}%`
  const deltaM = base ? '' : `${f((1 - r.effort / manualEffort) * 100, 1)}%`
  r.deltaStatic = base ? null : 1 - r.effort / staticEffort
  r.deltaManual = base ? null : 1 - r.effort / manualEffort
  console.log(`${r.name.padEnd(16)} ${String(r.n).padEnd(5)} ${f(r.effort).padEnd(9)} ${delta.padEnd(13)} ${deltaM.padEnd(13)} ${f(r.precision).padEnd(10)} ${f(r.recall).padEnd(8)} ${f(r.f1).padEnd(6)} ${f(r.coverage)}`)
}
console.log('\nзусилля = ручні перемикання на користувача (менше — краще); Δ > 0 — економія проти статичного профілю / ручного налаштування;')
console.log('покриття = частка користувачів, яким метод взагалі дав пораду.')

const microF1 = (list, idx) => {
  let tp = 0, fp = 0, fn = 0
  for (const i of idx) { const x = list[i]; tp += x.tp; fp += x.fp; fn += x.fn }
  return tp ? (2 * tp) / (2 * tp + fp + fn) : 0
}
function pairBoot(x, y, B = 2000) {
  const keys = [...arms[x].per.keys()].filter(k => arms[y].per.has(k))
  const a = keys.map(k => arms[x].per.get(k)), b = keys.map(k => arms[y].per.get(k))
  const n = keys.length, rnd = mulberry32(5)
  const all = keys.map((_, i) => i)
  const dE = idx => idx.reduce((s, i) => s + a[i].effort - b[i].effort, 0) / idx.length
  const dF = idx => microF1(a, idx) - microF1(b, idx)
  const eff = [], f1 = []
  for (let r = 0; r < B; r++) {
    const idx = Array.from({ length: n }, () => Math.floor(rnd() * n))
    eff.push(dE(idx)); f1.push(dF(idx))
  }
  const ci = d => { d.sort((u, v) => u - v); return [d[Math.floor(B * 0.025)], d[Math.floor(B * 0.975)]] }
  return { x, y, n, effort: { mean: dE(all), ci: ci(eff) }, f1: { mean: dF(all), ci: ci(f1) } }
}
const T = MAIN_T
const pairs = [[`cluster@${T}`, `popularity@${T}`], [`cluster@${T}`, `rules@${T}`], [`cluster@${T}`, `knn@${T}`],
  [`knn@${T}`, `rules@${T}`], [`knn@${T}`, `popularity@${T}`], [`cluster@${T}`, 'static'], [`cluster@${T}`, 'manual']]
  .filter(([x, y]) => arms[x]?.per.size && arms[y]?.per.size)
const verdict = (ci, lowerIsBetter) => (ci[0] > 0 ? (lowerIsBetter ? '▼ гірше' : '▲ краще') : ci[1] < 0 ? (lowerIsBetter ? '▲ краще' : '▼ гірше') : '≈ не відрізняються')
const boots = pairs.map(([x, y]) => pairBoot(x, y))
if (boots.length) {
  console.log(`
РІЗНИЦІ на порозі ${T} (парний bootstrap, 95% CI; зусилля: менше — краще)`)
  console.log('Порівняння                     Δ зусиль  95% CI             висновок            | Δ F1     95% CI             висновок')
  for (const b of boots) {
    const noF1 = b.y === 'static' || b.y === 'manual'
    console.log(`${(b.x + ' − ' + b.y).padEnd(30)} ${(b.effort.mean >= 0 ? '+' : '') + f(b.effort.mean, 3)}`.padEnd(41) +
      `[${f(b.effort.ci[0], 3)}; ${f(b.effort.ci[1], 3)}]`.padEnd(19) + verdict(b.effort.ci, true).padEnd(20) +
      (noF1 ? '| —' : `| ${(b.f1.mean >= 0 ? '+' : '') + f(b.f1.mean, 3)}`.padEnd(11) + `[${f(b.f1.ci[0], 3)}; ${f(b.f1.ci[1], 3)}]`.padEnd(19) + verdict(b.f1.ci, false)))
  }
}

const shown = events.filter(e => e.type === 'rec_shown').length
const acc = events.filter(e => e.type === 'rec_accept').length
const rej = events.filter(e => e.type === 'rec_reject').length
if (acc + rej > 0) console.log(`\nПрийнято порад: ${acc}, відхилено: ${rej}, acceptance rate = ${f(acc / (acc + rej) * 100, 1)}% (показів: ${shown})`)
const bySource = {}
for (const e of events) {
  if (e.type !== 'rec_shown' && e.type !== 'rec_accept' && e.type !== 'rec_reject') continue
  for (const src of e.sources || []) {
    if (!src) continue
    const b = (bySource[src] ??= { shown: 0, accepted: 0, rejected: 0 })
    b[e.type === 'rec_shown' ? 'shown' : e.type === 'rec_accept' ? 'accepted' : 'rejected']++
  }
}
for (const [src, b] of Object.entries(bySource)) {
  const decided = b.accepted + b.rejected
  console.log(`  ${src.padEnd(12)} показано ${b.shown}, прийнято ${b.accepted}, відхилено ${b.rejected}, acceptance rate = ${decided ? f(b.accepted / decided * 100, 1) + '%' : '—'}`)
}
const fb = events.filter(e => e.type === 'feedback')
if (fb.length) console.log(`Явний фідбек: ${fb.length}, позитивний ${f(fb.filter(e => e.value === 1).length / fb.length * 100, 1)}%`)

fs.writeFileSync(path.join(dir, 'evaluation.json'), JSON.stringify({ synthetic, rows, significance: boots, acceptance: { accepted: acc, rejected: rej, bySource } }, null, 2))
