import { catalog } from '../catalog.js'
import { mulberry32 } from '../ml/kmeans.js'

// fast — скрипт, everything — вмикає все підряд, mimic — імітує людський темп
export const BOT_TYPES = ['fast', 'everything', 'mimic']

export function attackState(target) {
  const state = { [target.carrier]: Object.fromEntries(catalog[target.carrier].ids.map(id => [id, true])) }
  for (const key of target.settings) {
    const [gk, id] = key.split('/')
    state[gk] ??= Object.fromEntries(catalog[gk].ids.map(i => [i, false]))
    state[gk][id] = true
  }
  return state
}

export function generateBots({ n, type, target, seed = 1, now = Date.now() }) {
  const rnd = mulberry32(seed)
  const hex = k => Array.from({ length: k }, () => Math.floor(rnd() * 16).toString(16)).join('')
  const between = (a, b) => a + Math.floor(rnd() * (b - a))
  const events = []
  const base = attackState(target)
  const all = Object.fromEntries(Object.entries(catalog).map(([gk, g]) => [gk, Object.fromEntries(g.ids.map(id => [id, true]))]))

  for (let u = 0; u < n; u++) {
    const userId = `bot-${hex(8)}-${hex(4)}-${hex(12)}`
    const sessionId = `bot-${hex(8)}-${hex(8)}`
    let ts = now - 30 * 86_400_000 + Math.floor(rnd() * 25 * 86_400_000)
    const push = (gap, e) => { ts += gap; events.push({ userId, sessionId, ts, bot: type, ...e }) }
    const state = type === 'everything' ? all : base
    const groups = Object.keys(state)
    const pace = type === 'fast' ? () => between(60, 150) : () => between(1500, 20_000)
    const cycles = type === 'fast' ? 3 : 1

    for (let c = 0; c < cycles; c++) {
      for (const gk of groups) {
        const g = catalog[gk]
        for (const id of g.ids) if (state[gk][id]) push(pace(), { type: 'toggle', profile: g.profile, level: g.level, checkboxId: id, value: true })
      }
      const t0 = pace()
      groups.forEach((gk, i) => push(i ? 1 : t0, { type: 'apply', profile: catalog[gk].profile, level: catalog[gk].level, checkboxes: state[gk] }))
    }
    if (rnd() < 0.6) push(pace(), { type: 'feedback', value: 1 })
  }
  return events
}
