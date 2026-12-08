// Порівняння міжпрофільних методів: node scripts/evaluate-cross.js [dataDir] [--real-only]
import path from 'node:path'
import fs from 'node:fs'
import { performance } from 'node:perf_hooks'
import { openStore } from '../src/store.js'
import { withoutSynthetic } from '../src/ml/features.js'
import { userStates, trainBaseCross, trainRulesCross, trainKmeansCross, recommendCross } from '../src/ml/cross.js'
import { mulberry32 } from '../src/ml/kmeans.js'
import { catalog } from '../src/catalog.js'

const dir = path.resolve(process.argv.slice(2).find(a => !a.startsWith('--')) || 'data-combined')
const KS = [1, 3, 5]
const MAIN_K = 3
const ARMS = [
  { name: 'random' },
  { name: 'popularity', method: 'popularity' },
  { name: 'knn', method: 'knn' },
  { name: 'kmeans', method: 'kmeans' },
  { name: 'rules', method: 'rules' },
]

const all = await (await openStore(dir)).readAll()
const events = process.argv.includes('--real-only') ? withoutSynthetic(all) : all
const synthetic = events.length > 0 && events.every(e => e.synthetic)

const hash = s => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7)
const isTest = userId => Math.abs(hash(userId)) % 10 < 3

const users = userStates(events)
const train = users.filter(u => !isTest(u.userId))
const test = users.filter(u => isTest(u.userId) && Object.keys(u.state).length >= 2)

const timed = fn => { const t = performance.now(); const r = fn(); return [r, performance.now() - t] }
const [base, tBase] = timed(() => trainBaseCross(train))
const [rulesPart, tRules] = timed(() => trainRulesCross(train, { minConfidence: 0.05 }))
const [km, tKm] = timed(() => trainKmeansCross(train))
const model = { ...base, ...rulesPart, kmeans: km }
const trainMs = { random: 0, popularity: tBase, knn: tBase, kmeans: tKm, rules: tRules }

const rnd = mulberry32(99)
const on = (gk, cfg) => catalog[gk].ids.filter(id => cfg[id]).map(id => `${gk}/${id}`)
const allSettings = Object.entries(catalog).flatMap(([gk, g]) => g.ids.map(id => `${gk}/${id}`))
const rank = (arm, start, primary) => {
  if (arm.name === 'random') {
    const pool = allSettings.filter(k => !k.startsWith(`${primary}/`))
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]] }
    return pool
  }
  return recommendCross(model, start, { method: arm.method, minConfidence: 0, minLift: 0, limit: 50 })
    .items.map(i => `${i.profile}_${i.level}/${i.checkboxId}`)
}

const acc = {}
const hits = {}
const evalUsers = []
for (const u of test) {
  const start = { [u.primary]: u.state[u.primary] }
  const truth = new Set(Object.entries(u.state).filter(([gk]) => gk !== u.primary).flatMap(([gk, cfg]) => on(gk, cfg)))
  if (!truth.size) continue
  evalUsers.push({ start, primary: u.primary })
  for (const arm of ARMS) {
    const ranked = rank(arm, start, u.primary)
    for (const K of KS) {
      const top = ranked.slice(0, K)
      const h = top.filter(k => truth.has(k)).length
      const A = (acc[`${arm.name}@${K}`] ??= { arm: arm.name, K, n: 0, p: 0, r: 0, hit: 0 })
      A.n++; A.p += top.length ? h / top.length : 0; A.r += h / truth.size; A.hit += h > 0 ? 1 : 0
      if (K === MAIN_K) (hits[arm.name] ??= []).push(h > 0 ? 1 : 0)
    }
  }
}

const REPS = 5
const inferMs = {}
for (const arm of ARMS.filter(a => a.method)) {
  evalUsers.forEach(u => recommendCross(model, u.start, { method: arm.method, minConfidence: 0, minLift: 0, limit: 5 }))
  const reps = []
  for (let r = 0; r < REPS; r++) {
    const t = performance.now()
    evalUsers.forEach(u => recommendCross(model, u.start, { method: arm.method, minConfidence: 0, minLift: 0, limit: 5 }))
    reps.push((performance.now() - t) / evalUsers.length)
  }
  inferMs[arm.name] = reps.sort((a, b) => a - b)[Math.floor(REPS / 2)]
}

const boot = (a, b, B = 2000) => {
  const n = a.length, d = []
  const r2 = mulberry32(5)
  for (let i = 0; i < B; i++) {
    let s = 0
    for (let j = 0; j < n; j++) { const k = Math.floor(r2() * n); s += a[k] - b[k] }
    d.push(s / n)
  }
  d.sort((x, y) => x - y)
  return { mean: a.reduce((s, v, i) => s + v - b[i], 0) / n, lo: d[Math.floor(B * 0.025)], hi: d[Math.floor(B * 0.975)] }
}

const f = (x, d = 3) => (Number.isFinite(x) ? x.toFixed(d) : '—')
console.log(`\nДані: ${dir}${synthetic ? '  [СИНТЕТИЧНІ — результат показує поведінку методів за припущень моделі]' : ''}`)
console.log(`Користувачів: train ${train.length}, test ${evalUsers.length}; правил Apriori: ${model.rules.length}; k-means: k=${km?.k ?? '—'} (silhouette ${km?.silhouette ?? '—'})\n`)

console.log('ТОЧНІСТЬ')
console.log('Метод            K   precision@K  recall@K  hit-rate@K')
for (const K of KS) {
  for (const arm of ARMS) {
    const a = acc[`${arm.name}@${K}`]
    console.log(`${arm.name.padEnd(16)} ${K}   ${f(a.p / a.n).padEnd(12)} ${f(a.r / a.n).padEnd(9)} ${f(a.hit / a.n)}`)
  }
  console.log('')
}

console.log(`РІЗНИЦЯ hit-rate@${MAIN_K} (95% bootstrap CI; різниця значима, якщо інтервал не містить 0)`)
for (const [x, y] of [['rules', 'kmeans'], ['rules', 'knn'], ['rules', 'popularity']]) {
  const r = boot(hits[x], hits[y])
  console.log(`  ${x.padEnd(13)} − ${y.padEnd(10)} ${r.mean >= 0 ? '+' : ''}${f(r.mean)}  [${f(r.lo)}; ${f(r.hi)}]  ${r.lo > 0 ? '▲ значуще краще' : r.hi < 0 ? '▼ значуще гірше' : '≈ не відрізняються'}`)
}

console.log('\nШВИДКІСТЬ (мс)')
console.log('Метод            навчання   відповідь/запит')
for (const arm of ARMS.filter(a => a.method)) {
  console.log(`${arm.name.padEnd(16)} ${f(trainMs[arm.name], 1).padEnd(10)} ${f(inferMs[arm.name], 3)}`)
}
console.log('(відповідь міряється в одному процесі Node, абсолютні числа залежать від машини)')

fs.writeFileSync(path.join(dir, 'evaluation-cross.json'), JSON.stringify({
  synthetic, nTrain: train.length, nTest: evalUsers.length, kmeans: km && { k: km.k, silhouette: km.silhouette },
  accuracy: Object.values(acc).map(a => ({ arm: a.arm, K: a.K, precision: a.p / a.n, recall: a.r / a.n, hitRate: a.hit / a.n })),
  trainMs, inferMs,
}, null, 2))
