import { catalog, groupKey } from '../catalog.js'
import { byUser } from './features.js'

// Евристики проти накручування: одна жорстка або SOFT_LIMIT м'яких ознак виключають користувача з навчання
export const TRUST = {
  ACTION_GAP_MS: 50,
  FAST_MIN_ACTIONS: 10,
  FAST_MEDIAN_MS: 300,
  MAX_GROUPS: 9,
  FULL_PROFILES: 2,
  FLIP_COUNT: 6,
  FLIP_WINDOW_MS: 10 * 60_000,
  APPLY_PER_HOUR: 20,
  EVENTS_PER_DAY: 300,
  SOFT_LIMIT: 2,
}

const median = xs => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] }

function maxInWindow(ts, windowMs) {
  let best = 0
  for (let i = 0, j = 0; i < ts.length; i++) {
    while (ts[i] - ts[j] > windowMs) j++
    best = Math.max(best, i - j + 1)
  }
  return best
}

export function assessUser(list, t = TRUST) {
  const hard = [], soft = []

  const actions = []
  for (const e of list) if (!actions.length || e.ts - actions[actions.length - 1] > t.ACTION_GAP_MS) actions.push(e.ts)
  if (actions.length >= t.FAST_MIN_ACTIONS) {
    const gaps = actions.slice(1).map((x, i) => x - actions[i])
    if (median(gaps) < t.FAST_MEDIAN_MS) hard.push('too_fast')
  }

  const bursts = []
  let cur = null
  for (const e of list) {
    if (e.type === 'apply' && catalog[groupKey(e.profile, e.level)]) {
      if (!cur) bursts.push(cur = { ts: e.ts, groups: new Set() })
      cur.groups.add(groupKey(e.profile, e.level))
    } else cur = null
  }
  for (const b of bursts) {
    if (b.groups.size >= t.MAX_GROUPS) { hard.push('everything_enabled'); break }
  }
  const allLevels = b => {
    const perProfile = {}
    for (const gk of b.groups) perProfile[catalog[gk].profile] = (perProfile[catalog[gk].profile] || 0) + 1
    return Object.values(perProfile).filter(n => n >= 3).length
  }
  if (bursts.some(b => allLevels(b) >= t.FULL_PROFILES)) soft.push('all_levels')
  if (maxInWindow(bursts.map(b => b.ts), 3_600_000) > t.APPLY_PER_HOUR) soft.push('apply_spam')

  const toggles = new Map()
  for (const e of list) {
    if (e.type !== 'toggle') continue
    const k = `${e.profile}_${e.level}_${e.checkboxId}`
    if (!toggles.has(k)) toggles.set(k, [])
    toggles.get(k).push(e.ts)
  }
  for (const ts of toggles.values()) {
    if (maxInWindow(ts, t.FLIP_WINDOW_MS) >= t.FLIP_COUNT) { soft.push('flip_flop'); break }
  }

  if (maxInWindow(list.map(e => e.ts), 86_400_000) > t.EVENTS_PER_DAY) soft.push('volume')

  if (bursts.length && !toggles.size) soft.push('no_toggles')

  return { trusted: !hard.length && soft.length < t.SOFT_LIMIT, hard, soft }
}

export function filterTrusted(events, t = TRUST) {
  const excluded = new Map()
  const reasons = {}
  const users = byUser(events)
  for (const [userId, list] of users) {
    const a = assessUser(list, t)
    if (a.trusted) continue
    excluded.set(userId, a)
    for (const r of [...a.hard, ...a.soft]) reasons[r] = (reasons[r] || 0) + 1
  }
  return {
    events: excluded.size ? events.filter(e => !excluded.has(e.userId)) : events,
    excluded,
    report: { users: users.size, excluded: excluded.size, reasons },
  }
}
