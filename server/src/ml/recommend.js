import { catalog, groupKey } from '../catalog.js'
import { MIN_SUPPORT } from './model.js'
import { fullConfig } from './features.js'

const ENABLE_P = 0.7
const LEVEL_SHARE = 0.3

const pct = p => Math.round(p * 100)

export function pickProfileStats(groupModel, current, touched) {
  if (!touched.length || groupModel.k < 2) {
    return { probs: groupModel.adoption, support: groupModel.n, source: 'group' }
  }
  let best = null
  for (const c of groupModel.clusters) {
    const d = touched.reduce((s, id) => s + (c.centroid[id] - (current[id] ? 1 : 0)) ** 2, 0)
    if (!best || d < best.d) best = { d, c }
  }
  return { probs: best.c.centroid, support: best.c.size, source: 'cluster' }
}

export function recommend(model, { profile, level, current = {}, touched = [], rejected = [], minConfidence = ENABLE_P }) {
  const group = catalog[groupKey(profile, level)]
  const gm = model?.groups?.[groupKey(profile, level)]
  if (!group || !gm || gm.n < MIN_SUPPORT) return { items: [], reason: 'cold_start' }

  const cur = fullConfig(group, current)
  const { probs, support, source } = pickProfileStats(gm, cur, touched.filter(id => id in cur))
  const items = []

  if (support >= MIN_SUPPORT) {
    for (const id of group.ids) {
      const p = probs[id]
      const recId = `${profile}_${level}_${id}`
      if (rejected.includes(recId)) continue
      let action = null
      if (p >= minConfidence && !cur[id]) action = 'enable'
      else if (p <= 1 - minConfidence && cur[id]) action = 'disable'
      if (!action) continue
      const share = action === 'enable' ? p : 1 - p
      items.push({
        recId, kind: 'checkbox', checkboxId: id, action, share: +share.toFixed(2), support, source,
        message: action === 'enable'
          ? `${pct(share)}% користувачів зі схожим профілем (${support}) залишають увімкненим «${group.labels[id]}». Увімкнути?`
          : `${pct(share)}% користувачів зі схожим профілем (${support}) вимикають «${group.labels[id]}». Вимкнути?`,
      })
    }
  }

  const tr = model.transitions?.[groupKey(profile, level)]
  if (tr) {
    const total = Object.values(tr).reduce((a, b) => a + b, 0)
    for (const [to, n] of Object.entries(tr)) {
      const recId = `${profile}_${level}_level_${to}`
      const target = catalog[groupKey(profile, to)]
      if (target && total >= MIN_SUPPORT && n / total >= LEVEL_SHARE && !rejected.includes(recId)) {
        items.push({
          recId, kind: 'level', toLevel: to, share: +(n / total).toFixed(2), support: total, source: 'transitions',
          message: `${pct(n / total)}% користувачів, які починали з рівня «${group.levelLabel}», переходять на «${target.levelLabel}». Перейти?`,
        })
      }
    }
  }
  items.sort((a, b) => b.share * Math.log(1 + b.support) - a.share * Math.log(1 + a.support))
  return { items: items.slice(0, 5), reason: items.length ? 'ok' : 'no_change' }
}
