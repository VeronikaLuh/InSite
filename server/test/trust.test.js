import test from 'node:test'
import assert from 'node:assert/strict'
import { assessUser, filterTrusted } from '../src/ml/trust.js'
import { generateCombined } from '../src/synthetic/combined.js'
import { generate } from '../src/synthetic/generate.js'
import { catalog } from '../src/catalog.js'

const U = 'user-00000001'
const T0 = 1_700_000_000_000
const toggle = (ts, profile, level, checkboxId, value = true) => ({ userId: U, ts, type: 'toggle', profile, level, checkboxId, value })
const apply = (ts, profile, level) => ({ userId: U, ts, type: 'apply', profile, level, checkboxes: {} })

test('звичайний користувач: кілька перемикань і одне «Застосувати» — довірений', () => {
  const a = assessUser([
    toggle(T0, 'visual', 'low', 'font-size'), toggle(T0 + 4000, 'visual', 'low', 'skip-link'),
    toggle(T0 + 9000, 'motor', 'low', 'min-target'),
    apply(T0 + 15000, 'visual', 'low'), apply(T0 + 15001, 'motor', 'low'),
  ])
  assert.deepEqual(a, { trusted: true, hard: [], soft: [] })
})

test('кнопка «Усі» (кілька toggle в одну мілісекунду) не вважається ботом', () => {
  const events = []
  for (let i = 0; i < 12; i++) {
    const g = Object.values(catalog)[i % 3]
    g.ids.forEach(id => events.push(toggle(T0 + i * 5000, g.profile, g.level, id, i % 2 === 0)))
  }
  assert.ok(!assessUser(events).hard.includes('too_fast'))
})

test('бот: десятки дій з паузою 100 мс — виключається', () => {
  const ids = catalog.visual_low.ids
  const events = Array.from({ length: 20 }, (_, i) => toggle(T0 + i * 100, 'visual', 'low', ids[i % ids.length], i % 2 === 0))
  const a = assessUser(events)
  assert.equal(a.trusted, false)
  assert.ok(a.hard.includes('too_fast'))
})

test('«натиснув усе підряд»: увімкнено майже всі профілі й рівні — виключається', () => {
  const events = []
  let ts = T0
  for (const g of Object.values(catalog)) for (const id of g.ids) events.push(toggle(ts += 2000, g.profile, g.level, id))
  ts += 3000
  for (const g of Object.values(catalog)) events.push(apply(ts, g.profile, g.level))
  const a = assessUser(events)
  assert.equal(a.trusted, false)
  assert.ok(a.hard.includes('everything_enabled'))
})

test('м\'які ознаки: одна не виключає, дві — виключають', () => {
  assert.equal(assessUser([apply(T0, 'visual', 'low')]).trusted, true)
  const events = Array.from({ length: 8 }, (_, i) => toggle(T0 + i * 3000, 'visual', 'low', 'font-size', i % 2 === 0))
  let ts = T0 + 60_000
  for (const p of ['visual', 'motor']) for (const l of ['low', 'medium', 'high']) events.push(apply(ts, p, l))
  const a = assessUser(events)
  assert.deepEqual(a.soft.sort(), ['all_levels', 'flip_flop'])
  assert.equal(a.trusted, false)
})

test('filterTrusted прибирає лише події недовірених користувачів', () => {
  const good = [toggle(T0, 'visual', 'low', 'font-size'), apply(T0 + 5000, 'visual', 'low')].map(e => ({ ...e, userId: 'user-00000002' }))
  const bad = Array.from({ length: 20 }, (_, i) => toggle(T0 + i * 50 + i, 'visual', 'low', 'font-size', i % 2 === 0))
  const { events, report } = filterTrusted([...good, ...bad])
  assert.deepEqual(events, good)
  assert.equal(report.excluded, 1)
  assert.equal(report.users, 2)
})

test('синтетичні користувачі (модель чесної поведінки) майже не відсіюються', () => {
  for (const events of [generateCombined({ users: 800, seed: 3, now: T0 }), generate({ perGroup: 30, seed: 1, now: T0 })]) {
    const { report } = filterTrusted(events)
    assert.ok(report.excluded / report.users < 0.01, `відсіяно ${report.excluded} із ${report.users}: ${JSON.stringify(report.reasons)}`)
  }
})
