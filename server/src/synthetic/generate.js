import { catalog } from '../catalog.js'
import { mulberry32 } from '../ml/kmeans.js'
import { SETTINGS, PERSONAS, BASE_KEEP, IRRELEVANT_KEEP, LEVEL_UP } from './wcag.js'

const DAY = 86_400_000

export function generate({ perGroup = 40, seed = 42, now = Date.now() } = {}) {
  const rnd = mulberry32(seed)
  const hex = n => Array.from({ length: n }, () => Math.floor(rnd() * 16).toString(16)).join('')
  const pickWeighted = list => {
    let r = rnd(), acc = 0
    for (const p of list) if ((acc += p.weight) >= r) return p
    return list[list.length - 1]
  }
  const events = []

  for (const g of Object.values(catalog)) {
    const personas = PERSONAS[g.profile]
    for (let u = 0; u < perGroup; u++) {
      const userId = `syn-${hex(8)}-${hex(4)}-${hex(12)}`
      const sessionId = `syn-${hex(8)}-${hex(8)}`
      const persona = pickWeighted(personas)
      let ts = now - 30 * DAY + Math.floor(rnd() * 25 * DAY)
      const push = e => { ts += 1000 + Math.floor(rnd() * 20_000); events.push({ userId, sessionId, ts, synthetic: true, ...e }) }

      const cfg = {}
      let allRelevantOn = true
      for (const id of g.ids) {
        const s = SETTINGS[`${g.profile}.${id}`]
        const relevant = s.needs.some(n => persona.needs.includes(n))
        cfg[id] = rnd() < (relevant ? BASE_KEEP[s.level] : IRRELEVANT_KEEP)
        if (relevant && !cfg[id]) allRelevantOn = false
      }

      if (!Object.values(cfg).some(Boolean)) continue
      for (const id of g.ids) {
        if (cfg[id]) push({ type: 'toggle', profile: g.profile, level: g.level, checkboxId: id, value: true })
      }
      push({ type: 'apply', profile: g.profile, level: g.level, checkboxes: cfg })

      if (rnd() < 0.08) { push({ type: 'reset' }); continue }
      if (rnd() < 0.6) push({ type: 'feedback', profile: g.profile, level: g.level, value: rnd() < (allRelevantOn ? 0.92 : 0.6) ? 1 : -1 })

      const next = g.level === 'low' && catalog[`${g.profile}_medium`]
      if (next && persona.progressive && rnd() < LEVEL_UP / 0.6) {
        ts += DAY
        for (const id of next.ids) push({ type: 'toggle', profile: g.profile, level: 'medium', checkboxId: id, value: true })
        push({ type: 'apply', profile: g.profile, level: 'medium', checkboxes: Object.fromEntries(next.ids.map(id => [id, true])) })
      }
    }
  }
  return events
}
