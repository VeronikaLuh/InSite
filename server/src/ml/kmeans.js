export function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const d2 = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return s }

export const inertia = (X, centroids, assign) => X.reduce((s, x, i) => s + d2(x, centroids[assign[i]]), 0)

export function kmeans(X, k, { seed = 1, iters = 50, restarts = 10 } = {}) {
  let best = null
  for (let r = 0; r < restarts; r++) {
    const run = kmeansOnce(X, k, { seed: seed + r * 7919, iters })
    run.inertia = inertia(X, run.centroids, run.assign)
    if (!best || run.inertia < best.inertia - 1e-9) best = run
    if (best.inertia === 0) break
  }
  return best
}

function kmeansOnce(X, k, { seed, iters }) {
  const rnd = mulberry32(seed)
  const dim = X[0].length
  const centroids = [X[Math.floor(rnd() * X.length)].slice()]
  while (centroids.length < k) {
    const dist = X.map(x => Math.min(...centroids.map(c => d2(x, c))))
    const total = dist.reduce((a, b) => a + b, 0)
    if (total === 0) break
    let r = rnd() * total, idx = 0
    while (idx < X.length - 1 && (r -= dist[idx]) > 0) idx++
    centroids.push(X[idx].slice())
  }
  let assign = new Array(X.length).fill(0)
  for (let it = 0; it < iters; it++) {
    const next = X.map(x => {
      let b = 0, bd = Infinity
      centroids.forEach((c, i) => { const d = d2(x, c); if (d < bd) { bd = d; b = i } })
      return b
    })
    const changed = next.some((v, i) => v !== assign[i])
    assign = next
    centroids.forEach((c, ci) => {
      const members = X.filter((_, i) => assign[i] === ci)
      if (!members.length) return
      for (let j = 0; j < dim; j++) c[j] = members.reduce((s, m) => s + m[j], 0) / members.length
    })
    if (!changed) break
  }
  return { centroids, assign }
}

export function silhouette(X, assign, k) {
  if (k < 2) return 0
  let total = 0
  for (let i = 0; i < X.length; i++) {
    const sums = new Array(k).fill(0), cnt = new Array(k).fill(0)
    for (let j = 0; j < X.length; j++) {
      if (j !== i) { sums[assign[j]] += Math.sqrt(d2(X[i], X[j])); cnt[assign[j]]++ }
    }
    const own = assign[i]
    if (!cnt[own]) continue
    const a = sums[own] / cnt[own]
    let b = Infinity
    for (let c = 0; c < k; c++) if (c !== own && cnt[c]) b = Math.min(b, sums[c] / cnt[c])
    if (b === Infinity) continue
    total += (b - a) / Math.max(a, b)
  }
  return total / X.length
}

// silhouette < 0.25 означає, що кластерної структури немає (Kaufman & Rousseeuw, 1990)
export function bestKmeans(X, { maxK = 4, minN = 16, seed = 1, minSilhouette = 0.25, restarts = 10 } = {}) {
  const single = bestSilhouette => {
    const { centroids, assign } = kmeans(X, 1, { seed, restarts: 1 })
    return { k: 1, centroids, assign, silhouette: 0, bestSilhouette }
  }
  if (X.length < minN) return single(null)
  let best = null
  for (let k = 2; k <= Math.min(maxK, Math.floor(X.length / 4)); k++) {
    const { centroids, assign } = kmeans(X, k, { seed, restarts })
    const s = silhouette(X, assign, centroids.length)
    if (!best || s > best.silhouette) best = { k: centroids.length, centroids, assign, silhouette: s, bestSilhouette: s }
  }
  return best && best.silhouette >= minSilhouette ? best : single(best ? best.silhouette : null)
}
