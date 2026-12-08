import { PROFILES } from '../../src/config/profilesData.js'

export const groupKey = (profile, level) => `${profile}_${level}`

export const catalog = {}
for (const p of Object.values(PROFILES)) {
  for (const lv of p.levels) {
    const ids = lv.checkboxes.map(c => c.id)
    catalog[groupKey(p.id, lv.id)] = {
      profile: p.id,
      level: lv.id,
      levelLabel: lv.label,
      ids,
      labels: Object.fromEntries(lv.checkboxes.map(c => [c.id, c.label])),
    }
  }
}
