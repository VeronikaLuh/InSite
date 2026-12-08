import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { openStore } from './store.js'
import { validateEvent } from './validate.js'
import { train } from './ml/model.js'
import { recommend } from './ml/recommend.js'
import { explain } from './gemini.js'
import { withoutSynthetic } from './ml/features.js'
import { filterTrusted } from './ml/trust.js'
import { userStates, trainBaseCross, trainRulesCross, recommendCross } from './ml/cross.js'
import { catalog } from './catalog.js'

const PORT = +process.env.PORT || 8787
const DATA_DIR = process.env.DATA_DIR || path.resolve('data')
const API_KEY = process.env.INSITE_API_KEY || ''
const ADMIN_KEY = process.env.ADMIN_KEY || ''
const MAX_BODY = 256 * 1024
const RETRAIN_AFTER = 50
const RETRAIN_MIN_INTERVAL = 60_000
// Пороги низькі, бо налаштування з інших груп вмикає невелика частка людей
const CROSS_MIN_CONFIDENCE = +process.env.CROSS_MIN_CONFIDENCE || 0.2
const CROSS_MIN_LIFT = +process.env.CROSS_MIN_LIFT || 1.5
const CROSS_LIMIT = 2
const MAX_ITEMS = 6
const MAX_USERS_PER_IP = +process.env.MAX_USERS_PER_IP || 20
const MAX_EVENTS_PER_USER_MIN = 300

const store = await openStore(DATA_DIR)
const modelFile = path.join(DATA_DIR, 'model.json')
const useModelFile = store.kind === 'file'
let model = null
let crossModel = null
let trustReport = null
let eventsSinceTrain = 0
let lastTrain = 0

async function retrain() {
  const all = await store.readAll()
  const source = process.env.EXCLUDE_SYNTHETIC === '1' ? withoutSynthetic(all) : all
  const { events, report } = filterTrusted(source)
  trustReport = report
  if (report.excluded) console.log(`[insite-server] виключено з навчання ${report.excluded} із ${report.users} користувачів:`, report.reasons)
  model = train(events)
  const users = userStates(events)
  crossModel = { ...trainBaseCross(users), ...trainRulesCross(users, { minConfidence: CROSS_MIN_CONFIDENCE, algorithm: 'fpgrowth' }) }
  delete crossModel.neighbors
  if (useModelFile) fs.writeFileSync(modelFile, JSON.stringify(model))
  eventsSinceTrain = 0
  lastTrain = Date.now()
  return model
}
await retrain()

function cleanState(raw) {
  const state = {}
  if (!raw || typeof raw !== 'object') return state
  for (const [gk, g] of Object.entries(catalog)) {
    const cfg = raw[gk]
    if (!cfg || typeof cfg !== 'object') continue
    const clean = Object.fromEntries(g.ids.map(id => [id, cfg[id] === true]))
    if (Object.values(clean).some(Boolean)) state[gk] = clean
  }
  return state
}

const ipUsers = new Map()
function knownUser(ip, userId) {
  if (!ipUsers.has(ip)) ipUsers.set(ip, new Set())
  const set = ipUsers.get(ip)
  if (set.has(userId)) return true
  if (set.size >= MAX_USERS_PER_IP) return false
  set.add(userId)
  return true
}
setInterval(() => ipUsers.clear(), 86_400_000).unref()

const userEvents = new Map()
function underUserLimit(userId) {
  const n = (userEvents.get(userId) || 0) + 1
  userEvents.set(userId, n)
  return n <= MAX_EVENTS_PER_USER_MIN
}
setInterval(() => userEvents.clear(), 60_000).unref()

const hits = new Map()
function limited(ip) {
  const now = Date.now()
  const h = (hits.get(ip) || []).filter(t => now - t < 60_000)
  h.push(now)
  hits.set(ip, h)
  return h.length > 120
}
setInterval(() => { const now = Date.now(); for (const [ip, h] of hits) if (!h.some(t => now - t < 60_000)) hits.delete(ip) }, 60_000).unref()

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', c => {
      size += c.length
      if (size > MAX_BODY) { reject(Object.assign(new Error('too large'), { status: 413 })); req.destroy(); return }
      chunks.push(c)
    })
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString() || '{}')) }
      catch { reject(Object.assign(new Error('bad json'), { status: 400 })) }
    })
    req.on('error', reject)
  })
}

function send(res, status, body) {
  res.writeHead(status, {
    'content-type': 'application/json',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type,x-api-key,x-admin-key',
    'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS',
  })
  res.end(JSON.stringify(body))
}

const USER_ID_RE = /^[a-zA-Z0-9-]{8,64}$/

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') return send(res, 204, {})
    const url = new URL(req.url, 'http://x')
    if (url.pathname === '/v1/health') return send(res, 200, { ok: true, trainedAt: model?.trainedAt ?? null, trust: trustReport })
    if (limited(req.socket.remoteAddress)) return send(res, 429, { error: 'rate limit' })
    if (API_KEY && req.headers['x-api-key'] !== API_KEY) return send(res, 401, { error: 'unauthorized' })

    if (req.method === 'POST' && url.pathname === '/v1/events') {
      const body = await readJson(req)
      const list = Array.isArray(body.events) ? body.events.slice(0, 100) : []
      const ip = req.socket.remoteAddress
      const valid = list.map(e => validateEvent(e)).filter(e => e && knownUser(ip, e.userId) && underUserLimit(e.userId))
      await store.append(valid)
      eventsSinceTrain += valid.length
      if (eventsSinceTrain >= RETRAIN_AFTER && Date.now() - lastTrain > RETRAIN_MIN_INTERVAL) await retrain()
      return send(res, 200, { accepted: valid.length, rejected: list.length - valid.length })
    }

    if (req.method === 'POST' && url.pathname === '/v1/recommendations') {
      const b = await readJson(req)
      if (!USER_ID_RE.test(b.userId || '')) return send(res, 400, { error: 'bad userId' })
      const since = Date.now() - 14 * 86_400_000
      const rejected = (await store.readUser(b.userId))
        .filter(e => e.type === 'rec_reject' && e.ts > since)
        .flatMap(e => e.recIds || [])
      const focus = catalog[`${b.profile}_${b.level}`]
      const current = focus ? Object.fromEntries(focus.ids.map(id => [id, b.current?.[id] === true])) : {}
      const result = recommend(model, {
        profile: b.profile, level: b.level, current,
        touched: Array.isArray(b.touched) ? b.touched : [], rejected,
      })
      for (const it of result.items) { it.profile = b.profile; it.level = b.level }
      const state = cleanState(b.state)
      if (crossModel && Object.keys(state).length) {
        const seen = new Set(result.items.map(i => i.recId))
        const cross = recommendCross(crossModel, state, {
          method: 'rules', minConfidence: CROSS_MIN_CONFIDENCE, minLift: CROSS_MIN_LIFT, rejected, limit: CROSS_LIMIT,
        }).items.filter(i => !seen.has(i.recId))
        for (const it of cross) {
          const label = catalog[`${it.profile}_${it.level}`].labels[it.checkboxId]
          it.message = `${Math.round(it.share * 100)}% людей із таким самим вибором, як у вас, вмикають ще й «${label}» — у ${it.lift.toFixed(1)} раза частіше, ніж загалом. Увімкнути?`
        }
        result.items = [...result.items, ...cross].slice(0, MAX_ITEMS)
        if (result.items.length) result.reason = 'ok'
      }
      const texts = await explain(result.items)
      for (const it of result.items) if (texts[it.recId]) it.explanation = texts[it.recId]
      return send(res, 200, result)
    }

    if (req.method === 'POST' && url.pathname === '/v1/train') {
      if (!ADMIN_KEY || req.headers['x-admin-key'] !== ADMIN_KEY) return send(res, 401, { error: 'unauthorized' })
      const m = await retrain()
      return send(res, 200, { nUsers: m.nUsers, nSnapshots: m.nSnapshots })
    }

    const del = url.pathname.match(/^\/v1\/users\/([a-zA-Z0-9-]{8,64})$/)
    if (req.method === 'DELETE' && del) {
      const deleted = await store.deleteUser(del[1])
      userEvents.delete(del[1])
      if (deleted > 0) await retrain()
      return send(res, 200, { deleted })
    }

    send(res, 404, { error: 'not found' })
  } catch (err) {
    send(res, err.status || 500, { error: err.status ? err.message : 'internal error' })
  }
})

server.listen(PORT, () => console.log(`[insite-server] http://localhost:${PORT}  storage: ${store.kind === 'file' ? DATA_DIR : 'Firestore'}`))
