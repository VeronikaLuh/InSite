import { catalog, groupKey } from '../catalog.js'
import { finalSnapshots, applySnapshots, fullConfig, enabled } from './features.js'
import { MIN_SUPPORT } from './model.js'

// kNN за коефіцієнтом Жаккара, використовується лише для порівняння
export const KNN_K = 25
const MIN_NEIGHBORS = 5

export function trainKnnGroup(events) {
  const finals = finalSnapshots(applySnapshots(events))
  const groups = {}
  for (const [key, group] of Object.entries(catalog)) {
    const mine = finals.filter(s => s.profile === group.profile && s.level === group.level)
    if (mine.length < MIN_SUPPORT) continue
    groups[key] = { n: mine.length, neighbors: mine.map(s => new Set(enabled(group, s.config))) }
  }
  return groups
}

const jaccard = (a, b) => {
  let inter = 0
  for (const x of a) if (b.has(x)) inter++
  const union = a.size + b.size - inter
  return union ? inter / union : 0
}

export function recommendKnnGroup(knnModel, { profile, level, current = {}, rejected = [], minConfidence = 0.7, k = KNN_K }) {
  const group = catalog[groupKey(profile, level)]
  const gm = knnModel?.[groupKey(profile, level)]
  if (!group || !gm) return { items: [], reason: 'cold_start' }

  const cur = fullConfig(group, current)
  const mine = new Set(enabled(group, cur))
  const sims = gm.neighbors.map(nb => ({ nb, sim: jaccard(mine, nb) })).filter(x => x.sim > 0).sort((a, b) => b.sim - a.sim)
  if (sims.length < MIN_NEIGHBORS) return { items: [], reason: 'no_neighbors' }
  const cut = sims[Math.min(k, sims.length) - 1].sim
  const top = sims.filter(x => x.sim >= cut)

  const items = []
  for (const id of group.ids) {
    const p = top.filter(x => x.nb.has(id)).length / top.length
    let action = null
    if (p >= minConfidence && !cur[id]) action = 'enable'
    else if (p <= 1 - minConfidence && cur[id]) action = 'disable'
    if (!action) continue
    const recId = `${profile}_${level}_${id}`
    if (rejected.includes(recId)) continue
    const share = action === 'enable' ? p : 1 - p
    items.push({
      recId, kind: 'checkbox', checkboxId: id, action, share: +share.toFixed(2), support: top.length, source: 'knn',
      message: `${Math.round(share * 100)}% із ${top.length} найсхожіших користувачів ${action === 'enable' ? 'вмикають' : 'вимикають'} «${group.labels[id]}».`,
    })
  }
  return { items, reason: items.length ? 'ok' : 'no_change' }
}
