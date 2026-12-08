import test from 'node:test'
import assert from 'node:assert/strict'
import { validateEvent } from '../src/validate.js'
import { train } from '../src/ml/model.js'
import { recommend } from '../src/ml/recommend.js'
import { applySnapshots } from '../src/ml/features.js'

const uid = n => `user-${String(n).padStart(8, '0')}`
const ev = (n, type, extra = {}) => ({ userId: uid(n), type, ts: Date.now() - 1000, ...extra })

test('validateEvent відкидає невідомі профілі, чекбокси та погані id', () => {
  assert.equal(validateEvent(ev(1, 'apply', { profile: 'nope', level: 'low', checkboxes: {} })), null)
  assert.equal(validateEvent({ ...ev(1, 'toggle'), userId: 'x' }), null)
  assert.equal(validateEvent(ev(1, 'toggle', { profile: 'visual', level: 'low', checkboxId: 'fake', value: true })), null)
  assert.equal(validateEvent(ev(1, 'feedback', { value: 5 })), null)
})

test('validateEvent прибирає зайві поля (URL тощо)', () => {
  const out = validateEvent(ev(1, 'apply', { profile: 'visual', level: 'low', checkboxes: { 'font-size': false, junk: true }, url: 'https://secret' }))
  assert.deepEqual(out.checkboxes, { 'font-size': false })
  assert.equal(out.url, undefined)
})

test('reset одразу після apply дає негативну оцінку, явний фідбек має пріоритет', () => {
  const events = [
    ev(1, 'apply', { ts: 1, profile: 'visual', level: 'low', checkboxes: {} }), ev(1, 'reset', { ts: 2 }),
    ev(2, 'apply', { ts: 1, profile: 'visual', level: 'low', checkboxes: {} }), ev(2, 'reset', { ts: 2 }), ev(2, 'feedback', { ts: 3, value: 1 }),
  ]
  const s = applySnapshots(events)
  assert.equal(s.find(x => x.userId === uid(1)).score, -0.5)
  assert.equal(s.find(x => x.userId === uid(2)).score, 1)
})

test('рекомендації: більшість схожих вмикає / не вмикає налаштування -> радимо ввімкнути / вимкнути; холодний старт — нічого', () => {
  const events = []
  for (let i = 0; i < 10; i++) {
    events.push(ev(i, 'apply', { ts: i * 10, profile: 'visual', level: 'low', checkboxes: { 'font-size': true } }))
  }
  const model = train(events)
  const r = recommend(model, { profile: 'visual', level: 'low', current: {}, touched: [] })
  assert.ok(r.items.some(i => i.checkboxId === 'font-size' && i.action === 'enable'))
  const off = recommend(model, { profile: 'visual', level: 'low', current: { 'font-size': true, 'skip-link': true }, touched: [] })
  assert.ok(off.items.some(i => i.checkboxId === 'skip-link' && i.action === 'disable'))

  const cold = recommend(train(events.slice(0, 2)), { profile: 'visual', level: 'low' })
  assert.equal(cold.reason, 'cold_start')
  assert.deepEqual(cold.items, [])
})

test('відхилена порада не повторюється', () => {
  const events = Array.from({ length: 10 }, (_, i) =>
    ev(i, 'apply', { ts: i * 10, profile: 'visual', level: 'low', checkboxes: { 'font-size': true } }))
  const r = recommend(train(events), { profile: 'visual', level: 'low', rejected: ['visual_low_font-size'] })
  assert.ok(!r.items.some(i => i.checkboxId === 'font-size'))
})

import { catalog } from '../src/catalog.js'
import { SETTINGS, PERSONAS } from '../src/synthetic/wcag.js'
import { generate } from '../src/synthetic/generate.js'

test('WCAG-мапа покриває кожен чекбокс каталогу, а частки персон дають 1', () => {
  for (const g of Object.values(catalog)) {
    for (const id of g.ids) assert.ok(SETTINGS[`${g.profile}.${id}`], `немає мапінгу для ${g.profile}.${id}`)
  }
  for (const [p, list] of Object.entries(PERSONAS)) {
    assert.ok(Math.abs(list.reduce((s, x) => s + x.weight, 0) - 1) < 1e-9, `ваги ${p}`)
  }
})

test('синтетичні події проходять валідацію, позначені synthetic і відтворювані', () => {
  const a = generate({ perGroup: 3, seed: 1, now: 1_700_000_000_000 })
  const b = generate({ perGroup: 3, seed: 1, now: 1_700_000_000_000 })
  assert.deepEqual(a, b)
  assert.ok(a.every(e => e.synthetic === true))
  assert.ok(a.every(e => validateEvent(e, 1_700_000_000_000 + 40 * 86_400_000) !== null))
})

import { levelTransitions } from '../src/ml/features.js'

test('одна пачка apply з кількох профілів/рівнів: reset і feedback стосуються всієї пачки', () => {
  const events = [
    ev(1, 'apply', { ts: 1, profile: 'visual', level: 'low', checkboxes: {} }),
    ev(1, 'apply', { ts: 2, profile: 'motor', level: 'high', checkboxes: {} }),
    ev(1, 'reset', { ts: 3 }),
    ev(2, 'apply', { ts: 1, profile: 'visual', level: 'low', checkboxes: {} }),
    ev(2, 'apply', { ts: 2, profile: 'visual', level: 'high', checkboxes: {} }),
    ev(2, 'feedback', { ts: 3, value: 1 }),
  ]
  const s = applySnapshots(events)
  assert.equal(s.length, 4)
  assert.ok(s.filter(x => x.userId === uid(1)).every(x => x.score === -0.5))
  assert.ok(s.filter(x => x.userId === uid(2)).every(x => x.score === 1))
})

test('одночасне ввімкнення двох рівнів не є «переходом», а зміна між пачками — є', () => {
  const sameBurst = [
    ev(1, 'apply', { ts: 1, profile: 'visual', level: 'low', checkboxes: {} }),
    ev(1, 'apply', { ts: 2, profile: 'visual', level: 'medium', checkboxes: {} }),
  ]
  assert.deepEqual(levelTransitions(sameBurst), {})
  const twoBursts = [
    ev(1, 'apply', { ts: 1, profile: 'visual', level: 'low', checkboxes: {} }),
    ev(1, 'feedback', { ts: 2, value: 1 }),
    ev(1, 'apply', { ts: 3, profile: 'visual', level: 'medium', checkboxes: {} }),
  ]
  assert.deepEqual(levelTransitions(twoBursts), { visual_low: { medium: 1 } })
})

import { mineRules } from '../src/ml/apriori.js'

test('Apriori: support/confidence/lift збігаються з ручним розрахунком', () => {
  const tx = [
    ...Array(6).fill(['A', 'B']), ['A'], ['B'], [], [],
  ]
  const rules = mineRules(tx, { minCount: 2, minConfidence: 0 })
  const r = rules.find(x => x.a.length === 1 && x.a[0] === 'A' && x.c === 'B')
  assert.equal(r.count, 6)
  assert.equal(r.confidence, +(6 / 7).toFixed(3))
  assert.equal(r.lift, +((6 / 7) / (7 / 10)).toFixed(2))
  const prior = rules.find(x => x.a.length === 0 && x.c === 'A')
  assert.equal(prior.confidence, 0.7)
})

import { generateCombined } from '../src/synthetic/combined.js'
import { userStates, trainCross, recommendCross } from '../src/ml/cross.js'

test('комбінований генератор: є користувачі з кількома групами, події валідні та відтворювані', () => {
  const a = generateCombined({ users: 300, seed: 3, now: 1_700_000_000_000 })
  assert.deepEqual(a, generateCombined({ users: 300, seed: 3, now: 1_700_000_000_000 }))
  assert.ok(a.every(e => validateEvent(e, 1_700_000_000_000 + 40 * 86_400_000) !== null))
  const multi = userStates(a).filter(u => Object.keys(u.state).length >= 2)
  assert.ok(multi.length > 30, `очікувалось багато користувачів з ≥2 групами, є ${multi.length}`)
})

test('міжпрофільні правила: знаходить закладену залежність між групами й не радить у вже налаштованій групі', () => {
  const mk = (i, big) => [
    ev(i, 'apply', { ts: 1, profile: 'visual', level: 'low', checkboxes: { 'font-size': !big } }),
    ...(big ? [ev(i, 'apply', { ts: 2, profile: 'motor', level: 'low', checkboxes: { 'min-target': true } })] : []),
  ]
  const events = Array.from({ length: 40 }, (_, i) => mk(i, i % 2 === 0)).flat()
  const model = trainCross(userStates(events), { minConfidence: 0.05 })
  const state = { visual_low: { 'font-size': false } }
  const r = recommendCross(model, state, { method: 'rules', minConfidence: 0.5, minLift: 1.2 })
  assert.ok(r.items.some(i => i.profile === 'motor' && i.checkboxId === 'min-target' && i.action === 'enable'))
  assert.ok(r.items.every(i => i.profile !== 'visual'), 'у вже налаштованій групі міжпрофільні поради не потрібні')
})

import { frequentItemsets } from '../src/ml/apriori.js'
import { fpGrowth } from '../src/ml/fpgrowth.js'
import { mineRules as mineRulesBy } from '../src/ml/apriori.js'
import { mulberry32 as rng } from '../src/ml/kmeans.js'

const sameSupport = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v)

test('FP-Growth дає ті самі часті набори й правила, що й Apriori (випадкові дані, різні пороги й довжини)', () => {
  const r = rng(11)
  const items = Array.from({ length: 14 }, (_, i) => `i${i}`)
  const tx = Array.from({ length: 300 }, () => items.filter((_, j) => r() < 0.15 + 0.04 * (j % 5)))
  for (const minCount of [5, 15, 40]) {
    for (const maxLen of [2, 3, 4]) {
      const a = frequentItemsets(tx, { minCount, maxLen }), f = fpGrowth(tx, { minCount, maxLen })
      assert.ok(sameSupport(a.support, f.support), `розбіжність minCount=${minCount} maxLen=${maxLen}`)
    }
  }
  const ra = mineRulesBy(tx, { minCount: 8, minConfidence: 0.2 })
  const rf = mineRulesBy(tx, { minCount: 8, minConfidence: 0.2, algorithm: 'fpgrowth' })
  assert.deepEqual(rf.map(x => `${x.a.join('|')}>${x.c}:${x.count}`).sort(), ra.map(x => `${x.a.join('|')}>${x.c}:${x.count}`).sort())
})

test('FP-Growth: дублікати в транзакції не завищують підтримку', () => {
  const { support } = fpGrowth([['a', 'a', 'b'], ['a'], ['b']], { minCount: 1, maxLen: 2 })
  assert.equal(support.get('a'), 2)
  assert.equal(support.get('a|b'), 1)
})

import { kmeans as km, bestKmeans, inertia } from '../src/ml/kmeans.js'

test('k-means: рестарти не погіршують розв\'язок, а без структури лишається один кластер', () => {
  const r = rng(5)
  const typed = Array.from({ length: 60 }, (_, i) => (i % 2 ? [1, 1, 1, 0, 0, 0] : [0, 0, 0, 1, 1, 1]).map(v => (r() < 0.05 ? 1 - v : v)))
  const one = km(typed, 2, { seed: 3, restarts: 1 }), many = km(typed, 2, { seed: 3, restarts: 10 })
  assert.ok(many.inertia <= one.inertia + 1e-9)
  assert.equal(many.inertia, inertia(typed, many.centroids, many.assign))
  const found = bestKmeans(typed)
  assert.equal(found.k, 2)
  assert.ok(found.silhouette >= 0.25)
  const noise = Array.from({ length: 200 }, () => Array.from({ length: 6 }, () => (r() < 0.5 ? 1 : 0)))
  const none = bestKmeans(noise)
  assert.equal(none.k, 1)
  assert.ok(none.bestSilhouette < 0.25)
})

test('validateEvent: джерела порад паралельні recIds, невідомі джерела стають null', () => {
  const out = validateEvent(ev(1, 'rec_shown', { profile: 'visual', level: 'low', recIds: ['a', 5, 'b'], sources: ['cluster', 'group', 'hacked'] }))
  assert.deepEqual(out.recIds, ['a', 'b'])
  assert.deepEqual(out.sources, ['cluster', null])
  assert.equal(validateEvent(ev(1, 'rec_accept', { recIds: ['a'] })).sources, undefined)
})

import { trainKnnGroup, recommendKnnGroup } from '../src/ml/knnGroup.js'

test('kNN у групі: радить те, що вмикають найсхожіші, і нічого без схожих сусідів', () => {
  const events = []
  for (let i = 0; i < 10; i++) events.push(ev(i, 'apply', { ts: i, profile: 'visual', level: 'low', checkboxes: { 'font-size': true, 'line-height': true } }))
  for (let i = 10; i < 20; i++) events.push(ev(i, 'apply', { ts: i, profile: 'visual', level: 'low', checkboxes: { 'alt-tag': true } }))
  const m = trainKnnGroup(events)
  const r = recommendKnnGroup(m, { profile: 'visual', level: 'low', current: { 'font-size': true } })
  assert.ok(r.items.some(i => i.checkboxId === 'line-height' && i.action === 'enable'))
  assert.ok(!r.items.some(i => i.checkboxId === 'alt-tag'))
  assert.equal(recommendKnnGroup(m, { profile: 'visual', level: 'low', current: {} }).reason, 'no_neighbors')
})

test('право на видалення: deleteUser стирає лише події цього користувача', async () => {
  const os = await import('node:os')
  const fs = await import('node:fs')
  const path = await import('node:path')
  const { createFileStore } = await import('../src/store.js')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'insite-del-'))
  try {
    const store = createFileStore(dir)
    await store.append([ev(1, 'reset'), ev(2, 'reset'), ev(1, 'feedback', { value: 1 })])
    assert.equal(await store.deleteUser(uid(1)), 2)
    assert.deepEqual(await store.readUser(uid(1)), [])
    assert.equal((await store.readAll()).length, 1)
    assert.equal(await store.deleteUser(uid(1)), 0)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
