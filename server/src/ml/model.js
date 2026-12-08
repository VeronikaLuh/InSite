import { catalog } from '../catalog.js'
import { applySnapshots, finalSnapshots, levelTransitions, toVector } from './features.js'
import { bestKmeans } from './kmeans.js'

export const MIN_SUPPORT = 5

export function train(events, { seed = 1 } = {}) {
  const finals = finalSnapshots(applySnapshots(events))
  const groups = {}

  for (const [key, group] of Object.entries(catalog)) {
    const mine = finals.filter(s => s.profile === group.profile && s.level === group.level)
    if (!mine.length) continue
    const X = mine.map(s => toVector(group, s.config))
    const w = mine.map(s => (s.explicit === 1 ? 1.5 : 1))
    const wsum = w.reduce((a, b) => a + b, 0)
    const adoption = Object.fromEntries(
      group.ids.map((id, j) => [id, +(X.reduce((s, x, i) => s + x[j] * w[i], 0) / wsum).toFixed(3)]),
    )

    const { k, centroids, assign, silhouette, bestSilhouette } = bestKmeans(X, { seed })
    groups[key] = {
      n: mine.length,
      adoption,
      k,
      silhouette: +silhouette.toFixed(3),
      bestSilhouette: bestSilhouette == null ? null : +bestSilhouette.toFixed(3),
      clusters: centroids.map((c, ci) => ({
        size: assign.filter(a => a === ci).length,
        centroid: Object.fromEntries(group.ids.map((id, j) => [id, +c[j].toFixed(3)])),
      })),
    }
  }

  return {
    version: 1,
    trainedAt: Date.now(),
    nEvents: events.length,
    nUsers: new Set(events.map(e => e.userId)).size,
    nSnapshots: finals.length,
    groups,
    transitions: levelTransitions(events),
  }
}
