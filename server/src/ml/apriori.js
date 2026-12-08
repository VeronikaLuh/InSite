import { fpGrowth } from './fpgrowth.js'

const key = items => items.join('|')

export function frequentItemsets(transactions, { minCount, maxLen = 3 }) {
  const sets = transactions.map(t => new Set(t))
  const support = new Map()

  const count = candidates => {
    const out = []
    for (const items of candidates) {
      let c = 0
      for (const t of sets) if (items.every(i => t.has(i))) c++
      if (c >= minCount) { support.set(key(items), c); out.push(items) }
    }
    return out
  }

  const singles = [...new Set(transactions.flat())].sort().map(i => [i])
  let level = count(singles)
  for (let k = 2; k <= maxLen && level.length; k++) {
    const known = new Set(level.map(key))
    const candidates = []
    for (let i = 0; i < level.length; i++) {
      for (let j = i + 1; j < level.length; j++) {
        const a = level[i], b = level[j]
        if (a.slice(0, -1).join('|') !== b.slice(0, -1).join('|')) continue
        const cand = [...a, b[b.length - 1]].sort()
        const ok = cand.every((_, drop) => known.has(key(cand.filter((__, idx) => idx !== drop))))
        if (ok) candidates.push(cand)
      }
    }
    level = count(candidates)
  }
  return { support, n: transactions.length }
}

// Правила з одним елементом у висновку; algorithm: 'apriori' або 'fpgrowth' (результат однаковий)
export function mineRules(transactions, { minCount, minConfidence = 0.5, maxLen = 3, consequent = () => true, algorithm = 'apriori' }) {
  const mineSets = algorithm === 'fpgrowth' ? fpGrowth : frequentItemsets
  const { support, n } = mineSets(transactions, { minCount, maxLen })
  const rules = []
  for (const [k, count] of support) {
    const items = k.split('|')
    for (const c of items) {
      if (!consequent(c)) continue
      const a = items.filter(i => i !== c)
      const supA = a.length ? support.get(key(a)) : n
      const supC = support.get(c)
      if (!supA || !supC) continue
      const confidence = count / supA
      if (confidence < minConfidence) continue
      rules.push({ a, c, support: +(count / n).toFixed(3), count, confidence: +confidence.toFixed(3), lift: +(confidence / (supC / n)).toFixed(2) })
    }
  }
  return rules.sort((x, y) => y.confidence - x.confidence || y.lift - x.lift)
}
