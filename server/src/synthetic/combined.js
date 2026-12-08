import { catalog, groupKey } from '../catalog.js'
import { mulberry32 } from '../ml/kmeans.js'
import {
  SETTINGS, PERSONAS, BASE_KEEP, IRRELEVANT_KEEP, PREVALENCE, CONDITION_COUNT, COMORBIDITY,
  LEVEL_WEIGHTS, SECOND_LEVEL_P, EXPLORE_P,
} from './wcag.js'

const DAY = 86_400_000

export function generateCombined({ users = 1500, seed = 7, now = Date.now() } = {}) {
  const rnd = mulberry32(seed)
  const hex = n => Array.from({ length: n }, () => Math.floor(rnd() * 16).toString(16)).join('')
  const pick = (weights) => {
    const entries = Object.entries(weights)
    const total = entries.reduce((s, [, w]) => s + w, 0)
    let r = rnd() * total
    for (const [k, w] of entries) if ((r -= w) <= 0) return k
    return entries[entries.length - 1][0]
  }
  const pickPersona = profile => {
    let r = rnd()
    for (const p of PERSONAS[profile]) if ((r -= p.weight) <= 0) return p
    return PERSONAS[profile].at(-1)
  }
  const shuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]] } return arr }
  const events = []

  for (let u = 0; u < users; u++) {
    const userId = `syn-${hex(8)}-${hex(4)}-${hex(12)}`
    const sessionId = `syn-${hex(8)}-${hex(8)}`
    let ts = now - 30 * DAY + Math.floor(rnd() * 25 * DAY)
    const push = e => { ts += 1000 + Math.floor(rnd() * 20_000); events.push({ userId, sessionId, ts, synthetic: true, ...e }) }

    let r0 = rnd(), nCond = 1
    for (const w of CONDITION_COUNT) { if ((r0 -= w) <= 0) break; nCond++ }
    nCond = Math.min(nCond, CONDITION_COUNT.length)
    const conditions = [pick(PREVALENCE)]
    while (conditions.length < nCond) {
      const prev = conditions[conditions.length - 1]
      const options = Object.fromEntries(Object.entries(COMORBIDITY[prev]).filter(([p]) => !conditions.includes(p)))
      conditions.push(pick(options))
    }
    const needs = new Set()
    const groups = []
    for (const profile of conditions) {
      pickPersona(profile).needs.forEach(n => needs.add(n))
      const level = pick(LEVEL_WEIGHTS)
      groups.push(groupKey(profile, level))
      if (rnd() < SECOND_LEVEL_P) {
        const other = pick(Object.fromEntries(Object.entries(LEVEL_WEIGHTS).filter(([l]) => l !== level)))
        groups.push(groupKey(profile, other))
      }
    }
    for (const profile of Object.keys(PREVALENCE)) {
      if (!conditions.includes(profile) && rnd() < EXPLORE_P) groups.push(groupKey(profile, 'low'))
    }

    const state = {}
    let allRelevantOn = true
    for (const gk of shuffle([...new Set(groups)])) {
      const g = catalog[gk]
      const cfg = {}
      for (const id of g.ids) {
        const s = SETTINGS[`${g.profile}.${id}`]
        const relevant = s.needs.some(n => needs.has(n))
        cfg[id] = rnd() < (relevant ? BASE_KEEP[s.level] : IRRELEVANT_KEEP)
        if (relevant && !cfg[id]) allRelevantOn = false
      }
      if (Object.values(cfg).some(Boolean)) state[gk] = cfg
    }
    const active = Object.keys(state)
    if (!active.length) continue

    for (const gk of active) {
      const g = catalog[gk]
      for (const id of g.ids) if (state[gk][id]) push({ type: 'toggle', profile: g.profile, level: g.level, checkboxId: id, value: true })
    }
    for (const gk of active) {
      const g = catalog[gk]
      push({ type: 'apply', profile: g.profile, level: g.level, checkboxes: state[gk] })
    }
    if (rnd() < 0.08) { push({ type: 'reset' }); continue }
    if (rnd() < 0.6) push({ type: 'feedback', value: rnd() < (allRelevantOn ? 0.92 : 0.6) ? 1 : -1 })
  }
  return events
}
