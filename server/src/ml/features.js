import { catalog, groupKey } from '../catalog.js'

export const withoutSynthetic = events => events.filter(e => !e.synthetic)

export function byUser(events) {
  const m = new Map()
  for (const e of events) {
    if (!m.has(e.userId)) m.set(e.userId, [])
    m.get(e.userId).push(e)
  }
  for (const list of m.values()) list.sort((a, b) => a.ts - b.ts)
  return m
}

export function fullConfig(group, partial = {}) {
  const cfg = {}
  for (const id of group.ids) cfg[id] = partial[id] === true
  return cfg
}

export const enabled = (group, cfg) => group.ids.filter(id => cfg[id])

export const toVector = (group, cfg) => group.ids.map(id => (cfg[id] ? 1 : 0))

// Один клік «Застосувати» дає пачку apply. Оцінка: явний фідбек ±1, інакше +0.5 або -0.5 після reset
export function applyBursts(events) {
  const out = []
  for (const [userId, list] of byUser(events)) {
    let burst = []
    const close = () => {
      for (const s of burst) s.score = s.explicit ?? (s.reset ? -0.5 : 0.5)
      out.push(burst)
      burst = []
    }
    for (const e of list) {
      if (e.type === 'apply') {
        const group = catalog[groupKey(e.profile, e.level)]
        if (!group) continue
        const prev = burst[burst.length - 1]
        if (prev && prev.closed) close()
        const config = fullConfig(group, e.checkboxes)
        burst.push({ userId, ts: e.ts, profile: e.profile, level: e.level, config, enabled: enabled(group, config), explicit: null, reset: false, closed: false })
      } else if (burst.length) {
        if (e.type === 'feedback') burst.forEach(s => { s.explicit = e.value })
        else if (e.type === 'reset') burst.forEach(s => { s.reset = true })
        burst.forEach(s => { s.closed = true })
      }
    }
    if (burst.length) close()
  }
  return out.filter(b => b.length)
}

export const applySnapshots = events => applyBursts(events).flat()

export function finalSnapshots(snaps) {
  const last = new Map()
  for (const s of snaps) {
    if (s.score <= 0) continue
    const k = `${s.userId}|${groupKey(s.profile, s.level)}`
    if (!last.has(k) || last.get(k).ts < s.ts) last.set(k, s)
  }
  return [...last.values()]
}

const RANK = { low: 0, medium: 1, high: 2 }
export function levelTransitions(events) {
  const t = {}
  for (const burstList of groupBy(applyBursts(events), b => b[0].userId).values()) {
    const top = {}
    for (const burst of burstList) {
      const highest = {}
      for (const s of burst) if (!(s.profile in highest) || RANK[s.level] > RANK[highest[s.profile]]) highest[s.profile] = s.level
      for (const [profile, level] of Object.entries(highest)) {
        const prev = top[profile]
        if (prev && prev !== level) {
          const k = `${profile}_${prev}`
          t[k] ??= {}
          t[k][level] = (t[k][level] || 0) + 1
        }
        top[profile] = level
      }
    }
  }
  return t
}

function groupBy(list, fn) {
  const m = new Map()
  for (const x of list) { const k = fn(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x) }
  return m
}
