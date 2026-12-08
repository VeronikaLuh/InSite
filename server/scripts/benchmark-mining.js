// Час і пам'ять Apriori та FP-Growth: node scripts/benchmark-mining.js [dataDir]
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { spawnSync } from 'node:child_process'
import { performance } from 'node:perf_hooks'
import { fileURLToPath } from 'node:url'

const self = fileURLToPath(import.meta.url)
const arg = name => process.argv.find(a => a.startsWith(`--${name}=`))?.split('=')[1]

if (process.argv.includes('--child')) {
  const { frequentItemsets } = await import('../src/ml/apriori.js')
  const { fpGrowth } = await import('../src/ml/fpgrowth.js')
  const tx = JSON.parse(fs.readFileSync(arg('tx'), 'utf8'))
  const opts = { minCount: Math.max(5, Math.ceil(+arg('support') * tx.length)), maxLen: +arg('maxLen') }
  const run = arg('algo') === 'fpgrowth' ? fpGrowth : frequentItemsets

  global.gc(); global.gc()
  const rssBefore = process.memoryUsage().rss
  const heapBefore = process.memoryUsage().heapUsed
  let result = run(tx, opts)
  const times = []
  for (let i = 0; i < 3; i++) { const t = performance.now(); result = run(tx, opts); times.push(performance.now() - t) }
  const peakMB = Math.max(0, process.resourceUsage().maxRSS * 1024 - rssBefore) / 1048576
  global.gc(); global.gc()
  const retainedMB = Math.max(0, process.memoryUsage().heapUsed - heapBefore) / 1048576
  console.log(JSON.stringify({ n: tx.length, itemsets: result.support.size, ms: times.sort((a, b) => a - b)[1], peakMB, retainedMB }))
  process.exit(0)
}

const dir = process.argv.slice(2).find(a => !a.startsWith('--')) || 'data-combined'
const { createFileStore } = await import('../src/store.js')
const { userStates, stateLiterals } = await import('../src/ml/cross.js')
const hash = s => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7)
const events = await createFileStore(path.resolve(dir)).readAll()
const users = userStates(events).filter(u => Math.abs(hash(u.userId)) % 10 >= 3)

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'insite-mining-'))
const FRACS = [0.25, 0.5, 1]
const txFile = {}
for (const frac of FRACS) {
  txFile[frac] = path.join(tmp, `tx-${frac}.json`)
  fs.writeFileSync(txFile[frac], JSON.stringify(users.slice(0, Math.floor(users.length * frac)).map(u => stateLiterals(u.state))))
}

console.log(`Дані: ${dir}, користувачів у train: ${users.length}\n`)
console.log('дані  supp.  довж.  n     наборів   | час, мс: Apr   FP   прискор. | пік пам\'яті, МБ: Apr   FP | результат у пам\'яті, МБ: Apr   FP | збіг')
const rows = []
for (const frac of FRACS) for (const support of [0.05, 0.02]) for (const maxLen of [3, 4]) {
  const out = {}
  for (const algo of ['apriori', 'fpgrowth']) {
    const r = spawnSync(process.execPath, ['--expose-gc', self, '--child', `--algo=${algo}`, `--tx=${txFile[frac]}`, `--support=${support}`, `--maxLen=${maxLen}`], { encoding: 'utf8', timeout: 300_000 })
    try { out[algo] = JSON.parse(r.stdout.trim().split('\n').pop()) } catch { out[algo] = null }
  }
  const a = out.apriori, f = out.fpgrowth
  if (!a || !f) { console.log(`${frac} ${support} ${maxLen} — помилка або тайм-аут`); continue }
  rows.push({ frac, support, maxLen, a, f })
  const c = (v, w) => String(v).padEnd(w)
  console.log(`${c(frac, 5)} ${c(support, 6)} ${c(maxLen, 6)} ${c(a.n, 5)} ${c(a.itemsets, 9)} | ${c(a.ms.toFixed(0), 14)} ${c(f.ms.toFixed(0), 4)} ${c((a.ms / f.ms).toFixed(1) + '×', 8)} | ${c(a.peakMB.toFixed(1), 22)} ${c(f.peakMB.toFixed(1), 3)} | ${c(a.retainedMB.toFixed(2), 31)} ${c(f.retainedMB.toFixed(2), 4)} | ${a.itemsets === f.itemsets ? 'так' : 'НІ'}`)
}

const med = xs => xs.sort((x, y) => x - y)[Math.floor(xs.length / 2)]
console.log(`\nМедіани по всіх конфігураціях: прискорення ${med(rows.map(r => r.a.ms / r.f.ms)).toFixed(1)}×, ` +
  `пік пам'яті Apriori ${med(rows.map(r => r.a.peakMB)).toFixed(1)} МБ vs FP-Growth ${med(rows.map(r => r.f.peakMB)).toFixed(1)} МБ`)
console.log('Пік RSS грубий (V8 не повертає пам\'ять ОС одразу, гранулярність — сторінки); дивіться на медіани й тенденцію, а не на окремі рядки.')
fs.writeFileSync(path.join(path.resolve(dir), 'benchmark-mining.json'), JSON.stringify(rows, null, 2))
fs.rmSync(tmp, { recursive: true, force: true })
