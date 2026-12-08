import { catalog, groupKey } from './catalog.js'

export const EVENT_TYPES = new Set([
  'profile_change', 'level_change', 'toggle', 'apply', 'reset',
  'feedback', 'rec_shown', 'rec_accept', 'rec_reject',
])
const ID_RE = /^[a-zA-Z0-9-]{8,64}$/
export const REC_SOURCES = new Set(['group', 'cluster', 'cross-rules', 'transitions'])

export function validateEvent(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'object') return null
  if (!ID_RE.test(raw.userId || '') || !EVENT_TYPES.has(raw.type)) return null

  const ts = Number.isFinite(raw.ts) ? raw.ts : now
  if (ts > now + 60_000 || ts < now - 365 * 86_400_000) return null

  const ev = { userId: raw.userId, sessionId: ID_RE.test(raw.sessionId || '') ? raw.sessionId : null, ts, type: raw.type }

  if (raw.profile != null || raw.level != null) {
    const g = catalog[groupKey(raw.profile, raw.level)]
    if (!g) return null
    ev.profile = raw.profile
    ev.level = raw.level

    if (raw.checkboxes && typeof raw.checkboxes === 'object') {
      ev.checkboxes = {}
      for (const id of g.ids) if (typeof raw.checkboxes[id] === 'boolean') ev.checkboxes[id] = raw.checkboxes[id]
    }
    if (raw.checkboxId != null) {
      if (!g.ids.includes(raw.checkboxId)) return null
      ev.checkboxId = raw.checkboxId
      if (typeof raw.value === 'boolean') ev.value = raw.value
    }
  }
  if (raw.type === 'feedback') {
    if (raw.value !== 1 && raw.value !== -1) return null
    ev.value = raw.value
  }
  if (raw.type === 'rec_accept' || raw.type === 'rec_reject' || raw.type === 'rec_shown') {
    const pairs = (Array.isArray(raw.recIds) ? raw.recIds : [])
      .map((id, i) => [id, Array.isArray(raw.sources) && REC_SOURCES.has(raw.sources[i]) ? raw.sources[i] : null])
      .filter(([id]) => typeof id === 'string' && id.length <= 64)
      .slice(0, 20)
    ev.recIds = pairs.map(p => p[0])
    if (Array.isArray(raw.sources)) ev.sources = pairs.map(p => p[1])
  }
  if (raw.type === 'apply' && !ev.checkboxes) return null
  return ev
}
