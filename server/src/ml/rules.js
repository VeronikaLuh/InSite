import { catalog, groupKey } from '../catalog.js'
import { finalSnapshots, applySnapshots, fullConfig } from './features.js'
import { mineRules } from './apriori.js'
import { MIN_SUPPORT } from './model.js'

export const literal = (id, on) => `${id}:${on ? 1 : 0}`

export function trainRules(events, { minConfidence = 0.5 } = {}) {
  const finals = finalSnapshots(applySnapshots(events))
  const groups = {}
  for (const [key, group] of Object.entries(catalog)) {
    const mine = finals.filter(s => s.profile === group.profile && s.level === group.level)
    if (mine.length < MIN_SUPPORT) continue
    const tx = mine.map(s => group.ids.map(id => literal(id, s.config[id])))
    const minCount = Math.max(3, Math.ceil(0.05 * mine.length))
    groups[key] = { n: mine.length, minCount, rules: mineRules(tx, { minCount, minConfidence }) }
  }
  return groups
}

export function recommendRules(rulesModel, { profile, level, current = {}, touched = [], rejected = [], minConfidence = 0.7, minLift = 1.1 }) {
  const group = catalog[groupKey(profile, level)]
  const gm = rulesModel?.[groupKey(profile, level)]
  if (!group || !gm) return { items: [], reason: 'cold_start' }

  const cur = fullConfig(group, current)
  const evidence = new Set(touched.filter(id => id in cur).map(id => literal(id, cur[id])))
  const applicable = gm.rules.filter(r => r.a.every(l => evidence.has(l)))
  const items = []

  for (const id of group.ids) {
    const best = applicable
      .filter(r => r.c.split(':')[0] === id)
      .sort((x, y) => y.confidence - x.confidence || y.a.length - x.a.length)[0]
    if (!best || best.confidence < minConfidence || (best.a.length && best.lift < minLift)) continue
    const wantOn = best.c.endsWith(':1')
    if (wantOn === cur[id]) continue
    const recId = `${profile}_${level}_${id}`
    if (rejected.includes(recId)) continue
    const pct = Math.round(best.confidence * 100)
    const because = best.a.length
      ? `серед тих, хто ${best.a.map(l => (l.endsWith(':1') ? 'залишив' : 'вимкнув') + ` «${group.labels[l.split(':')[0]]}»`).join(' та ')}, `
      : 'серед схожих користувачів '
    items.push({
      recId, kind: 'checkbox', checkboxId: id, action: wantOn ? 'enable' : 'disable',
      share: best.confidence, support: best.count, lift: best.lift, source: 'rules',
      message: `${because[0].toUpperCase()}${because.slice(1)}${pct}% ${wantOn ? 'залишають увімкненим' : 'вимикають'} «${group.labels[id]}». ${wantOn ? 'Увімкнути' : 'Вимкнути'}?`,
    })
  }
  items.sort((a, b) => b.share * b.lift - a.share * a.lift)
  return { items: items.slice(0, 5), reason: items.length ? 'ok' : 'no_change' }
}
