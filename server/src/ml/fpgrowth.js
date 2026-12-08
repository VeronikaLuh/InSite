function countItems(paths) {
  const freq = new Map()
  for (const { items, count } of paths) for (const i of items) freq.set(i, (freq.get(i) || 0) + count)
  return freq
}

function buildTree(paths, minCount) {
  const freq = countItems(paths)
  const order = new Map(
    [...freq].filter(([, c]) => c >= minCount)
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      .map(([item], idx) => [item, idx]))
  const root = { children: new Map() }
  const header = new Map()

  for (const { items, count } of paths) {
    const sorted = items.filter(i => order.has(i)).sort((a, b) => order.get(a) - order.get(b))
    let node = root
    for (const item of sorted) {
      let child = node.children.get(item)
      if (!child) {
        child = { item, count: 0, parent: node, children: new Map() }
        node.children.set(item, child)
        if (!header.has(item)) header.set(item, [])
        header.get(item).push(child)
      }
      child.count += count
      node = child
    }
  }
  return { header, order }
}

export function fpGrowth(transactions, { minCount, maxLen = 3 }) {
  const support = new Map()
  const paths = transactions.map(t => ({ items: [...new Set(t)], count: 1 }))

  function mine(paths, suffix) {
    const { header, order } = buildTree(paths, minCount)
    for (const item of [...header.keys()].sort((a, b) => order.get(b) - order.get(a))) {
      const nodes = header.get(item)
      const pattern = [item, ...suffix]
      support.set([...pattern].sort().join('|'), nodes.reduce((s, n) => s + n.count, 0))
      if (pattern.length >= maxLen) continue

      const conditional = []
      for (const node of nodes) {
        const items = []
        for (let p = node.parent; p.item !== undefined; p = p.parent) items.push(p.item)
        if (items.length) conditional.push({ items, count: node.count })
      }
      if (conditional.length) mine(conditional, pattern)
    }
  }

  mine(paths, [])
  return { support, n: transactions.length }
}
