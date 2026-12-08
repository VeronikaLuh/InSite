import path from 'node:path'
import fs from 'node:fs'
import { openStore } from '../src/store.js'
import { train } from '../src/ml/model.js'
import { catalog } from '../src/catalog.js'
import { withoutSynthetic } from '../src/ml/features.js'

const dir = path.resolve(process.argv[2] || 'data')
fs.mkdirSync(dir, { recursive: true })
const all = await (await openStore(dir)).readAll()
const model = train(process.argv.includes('--real-only') ? withoutSynthetic(all) : all)
fs.writeFileSync(path.join(dir, 'model.json'), JSON.stringify(model, null, 2))

console.log(`Користувачів: ${model.nUsers}, знімків конфігурацій: ${model.nSnapshots}\n`)
for (const [key, gm] of Object.entries(model.groups)) {
  console.log(`${key}: n=${gm.n}, k=${gm.k}, silhouette=${gm.silhouette}`)
  gm.clusters.forEach((c, i) => {
    const off = Object.entries(c.centroid).filter(([, p]) => p < 0.3).map(([id]) => catalog[key].labels[id])
    console.log(`   кластер ${i + 1} (${c.size}): ${off.length ? 'здебільшого не вмикають: ' + off.join('; ') : 'вмикають усе'}`)
  })
}
