import { catalog, groupKey } from '../catalog.js'
import { applyBursts } from './features.js'
import { mineRules } from './apriori.js'
import { kmeans, silhouette, mulberry32 } from './kmeans.js'

const settingKey = (gk, id) => `${gk}/${id}`
export const settingLit = (gk, id, on) => `${settingKey(gk, id)}:${on ? 1 : 0}`
export const activeLit = gk => `${gk}:active`

// Транзакція = весь вибір користувача; primary — група, з якої людина почала
export function userStates(events) {
  const byUser = new Map()
  for (const e of events) { if (!byUser.has(e.userId)) byUser.set(e.userId, []); byUser.get(e.userId).push(e) }
  const bursts = new Map()
  for (const b of applyBursts(events)) {
    if (b.every(s => s.score > 0)) bursts.set(b[0].userId, b)
  }
  const out = []
  for (const [userId, burst] of bursts) {
    const state = {}
    for (const s of burst) state[groupKey(s.profile, s.level)] = s.config
    const first = byUser.get(userId)
      .sort((a, b) => a.ts - b.ts)
      .find(e => (e.type === 'toggle' || e.type === 'apply') && groupKey(e.profile, e.level) in state)
    out.push({ userId, state, primary: first ? groupKey(first.profile, first.level) : Object.keys(state)[0] })
  }
  return out
}

export function stateLiterals(state) {
  const items = []
  for (const [gk, cfg] of Object.entries(state)) {
    items.push(activeLit(gk))
    for (const id of catalog[gk].ids) items.push(settingLit(gk, id, cfg[id]))
  }
  return items
}

const onSettings = state => new Set(
  Object.entries(state).flatMap(([gk, cfg]) => catalog[gk].ids.filter(id => cfg[id]).map(id => settingKey(gk, id))))

const ALL_SETTINGS = Object.entries(catalog).flatMap(([gk, g]) => g.ids.map(id => settingKey(gk, id)))

export function trainBaseCross(users) {
  const marginal = {}
  for (const u of users) for (const k of onSettings(u.state)) marginal[k] = (marginal[k] || 0) + 1
  for (const k of Object.keys(marginal)) marginal[k] = +(marginal[k] / users.length).toFixed(4)
  return { n: users.length, marginal, neighbors: users.map(u => ({ lits: new Set(stateLiterals(u.state)), on: onSettings(u.state) })) }
}

export function trainRulesCross(users, { minSupport = 0.02, minConfidence = 0.3, algorithm = 'apriori' } = {}) {
  const tx = users.map(u => stateLiterals(u.state))
  const minCount = Math.max(5, Math.ceil(minSupport * users.length))
  return { minCount, rules: mineRules(tx, { minCount, minConfidence, maxLen: 3, algorithm, consequent: c => c.endsWith(':1') }) }
}

export function trainKmeansCross(users, { ks = [4, 8, 12], seed = 1, sample = 500 } = {}) {
  const X = users.map(u => { const on = onSettings(u.state); return ALL_SETTINGS.map(k => (on.has(k) ? 1 : 0)) })
  const candidates = ks.filter(k => X.length >= 4 * k)
  if (!candidates.length) return null
  const rnd = mulberry32(seed)
  const idx = X.map((_, i) => i).sort(() => rnd() - 0.5).slice(0, sample)
  let best = null
  for (const k of candidates) {
    const { centroids, assign } = kmeans(X, k, { seed })
    const sil = silhouette(idx.map(i => X[i]), idx.map(i => assign[i]), centroids.length)
    if (!best || sil > best.silhouette) best = { k: centroids.length, silhouette: +sil.toFixed(3), centroids, sizes: centroids.map((_, c) => assign.filter(a => a === c).length) }
  }
  return best
}

export function trainCross(users, { kmeans: withKmeans = false, kmeansOpts, ...rulesOpts } = {}) {
  const model = { ...trainBaseCross(users), ...trainRulesCross(users, rulesOpts) }
  if (withKmeans) model.kmeans = trainKmeansCross(users, kmeansOpts)
  return model
}

const parseKey = k => { const i = k.indexOf('/'); return [k.slice(0, i), k.slice(i + 1)] }

function toItems(scored, state, rejected) {
  const have = onSettings(state)
  const items = []
  for (const [k, info] of scored) {
    const [gk, id] = parseKey(k)
    if (have.has(k) || gk in state || rejected.includes(k.replace('/', '_'))) continue
    const g = catalog[gk]
    items.push({
      recId: k.replace('/', '_'), kind: 'checkbox', profile: g.profile, level: g.level, checkboxId: id, action: 'enable',
      share: +info.confidence.toFixed(3), support: info.support, lift: info.lift, source: info.source,
      message: info.message(g.labels[id]),
    })
  }
  return items.sort((a, b) => b.share - a.share || (b.lift || 1) - (a.lift || 1))
}

function clusterProbs(model, state) {
  const km = model.kmeans
  if (!km) return { probs: new Map(), size: 0 }
  const on = onSettings(state)
  const dims = ALL_SETTINGS.map((k, j) => [k, j]).filter(([k]) => parseKey(k)[0] in state)
  let best = null
  km.centroids.forEach((c, ci) => {
    const d = dims.reduce((sum, [k, j]) => sum + (c[j] - (on.has(k) ? 1 : 0)) ** 2, 0)
    if (!best || d < best.d) best = { d, ci }
  })
  const probs = new Map(ALL_SETTINGS.map((k, j) => [k, km.centroids[best.ci][j]]).filter(([, p]) => p > 0))
  return { probs, size: km.sizes[best.ci] }
}

export function recommendCross(model, state, { method = 'rules', minConfidence = 0.5, minLift = 1.2, k = 25, rejected = [], limit = 8 } = {}) {
  const scored = new Map()
  if (method === 'popularity') {
    for (const [key, p] of Object.entries(model.marginal)) {
      if (p >= minConfidence) scored.set(key, { confidence: p, lift: 1, support: Math.round(p * model.n), source: 'popularity', message: l => `${Math.round(p * 100)}% користувачів вмикають «${l}». Увімкнути?` })
    }
  } else if (method === 'knn') {
    const evidence = new Set(stateLiterals(state))
    const evidenceGroups = Object.keys(state)
    const sims = []
    for (const nb of model.neighbors) {
      const restricted = [...nb.lits].filter(l => evidenceGroups.some(gk => l.startsWith(`${gk}/`) || l === activeLit(gk)))
      let inter = 0
      for (const l of restricted) if (evidence.has(l)) inter++
      const union = evidence.size + restricted.length - inter
      if (inter > 0) sims.push({ nb, sim: inter / union })
    }
    sims.sort((a, b) => b.sim - a.sim)
    const top = sims.slice(0, k)
    if (top.length >= 5) {
      const counts = {}
      for (const { nb } of top) for (const key of nb.on) counts[key] = (counts[key] || 0) + 1
      for (const [key, c] of Object.entries(counts)) {
        const p = c / top.length
        if (p >= minConfidence) scored.set(key, { confidence: p, lift: p / Math.max(model.marginal[key] || 0.0001, 0.0001), support: c, source: 'knn', message: l => `${Math.round(p * 100)}% із ${top.length} найсхожіших користувачів вмикають «${l}». Увімкнути?` })
      }
    }
  } else if (method === 'kmeans') {
    const { probs, size } = clusterProbs(model, state)
    for (const [key, p] of probs) {
      if (p >= minConfidence) scored.set(key, { confidence: p, lift: p / Math.max(model.marginal[key] || 0, 1e-4), support: size, source: 'cross-kmeans', message: l => `${Math.round(p * 100)}% користувачів зі схожим вибором (${size}) вмикають «${l}». Увімкнути?` })
    }
  } else {
    const evidence = new Set(stateLiterals(state))
    for (const r of model.rules) {
      if (r.confidence < minConfidence || r.lift < minLift || !r.a.every(l => evidence.has(l))) continue
      const key = r.c.slice(0, -2)
      const prev = scored.get(key)
      if (!prev || r.confidence > prev.confidence) {
        scored.set(key, {
          confidence: r.confidence, lift: r.lift, support: r.count, source: 'cross-rules',
          message: l => `Користувачі з таким самим вибором (${r.count}) у ${Math.round(r.confidence * 100)}% випадків вмикають «${l}» (lift ${r.lift}). Увімкнути?`,
        })
      }
    }
  }
  return { items: toItems(scored, state, rejected).slice(0, limit) }
}
