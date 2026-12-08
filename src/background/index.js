// Телеметрія містить лише налаштування доступності, без URL і вмісту сторінок
const API = import.meta.env.VITE_INSITE_API || 'http://localhost:8787'
const API_KEY = import.meta.env.VITE_INSITE_KEY || ''
const BATCH = 10
const QUEUE_CAP = 500
const URGENT = new Set(['apply', 'reset', 'feedback', 'rec_accept', 'rec_reject'])

const headers = { 'content-type': 'application/json', ...(API_KEY && { 'x-api-key': API_KEY }) }
const get = keys => chrome.storage.local.get(keys)

async function getUserId() {
  const { userId } = await get('userId')
  if (userId) return userId
  const id = crypto.randomUUID()
  await chrome.storage.local.set({ userId: id })
  return id
}

async function getSessionId() {
  const { session } = await get('session')
  const now = Date.now()
  if (session && now - session.last < 30 * 60_000) {
    await chrome.storage.local.set({ session: { ...session, last: now } })
    return session.id
  }
  const id = crypto.randomUUID()
  await chrome.storage.local.set({ session: { id, last: now } })
  return id
}

// chrome.storage не має транзакцій, тому операції з чергою виконуються по одній
let chain = Promise.resolve()
const serial = fn => {
  const run = chain.then(fn, fn)
  chain = run.catch(() => {})
  return run
}

const enqueue = event => serial(async () => {
  const { telemetryConsent, telemetryQueue = [] } = await get(['telemetryConsent', 'telemetryQueue'])
  if (telemetryConsent !== true) return
  const queue = [...telemetryQueue, { ...event, userId: await getUserId(), sessionId: await getSessionId() }].slice(-QUEUE_CAP)
  await chrome.storage.local.set({ telemetryQueue: queue })
  if (queue.length >= BATCH || URGENT.has(event.type)) await flushNow()
})

const flush = () => serial(flushNow)

async function flushNow() {
  try {
    const { telemetryQueue = [], telemetryConsent } = await get(['telemetryQueue', 'telemetryConsent'])
    if (!telemetryQueue.length || telemetryConsent !== true) return
    const batch = telemetryQueue.slice(0, 100)
    const res = await fetch(`${API}/v1/events`, { method: 'POST', headers, body: JSON.stringify({ events: batch }) })
    if (res.ok) {
      const { telemetryQueue: fresh = [] } = await get('telemetryQueue')
      await chrome.storage.local.set({ telemetryQueue: fresh.slice(batch.length) })
    } else {
      console.warn('[insite] сервер відхилив телеметрію:', res.status, await res.text())
    }
  } catch (err) {
    console.warn('[insite] не вдалося відправити телеметрію:', err.message)
  }
}

async function recommendations(payload) {
  const { telemetryConsent } = await get('telemetryConsent')
  if (telemetryConsent !== true) return { items: [], reason: 'no_consent' }
  try {
    const res = await fetch(`${API}/v1/recommendations`, {
      method: 'POST', headers, body: JSON.stringify({ ...payload, userId: await getUserId() }),
    })
    return res.ok ? await res.json() : { items: [], reason: 'server_error' }
  } catch {
    return { items: [], reason: 'offline' }
  }
}

const LOCAL_SETTINGS = ['checkboxState', 'activeProfile', 'activeLevel', 'selectionVersion', 'isEnabled']

// Якщо сервер недоступний, id лишається в pendingDeletions і видалення повторюється за таймером
async function deleteMyData({ wipeSettings = false } = {}) {
  const ids = await serial(async () => {
    const { userId, pendingDeletions = [] } = await get(['userId', 'pendingDeletions'])
    const list = userId && !pendingDeletions.includes(userId) ? [...pendingDeletions, userId] : pendingDeletions
    await chrome.storage.local.set({ telemetryConsent: false, telemetryQueue: [], pendingDeletions: list })
    await chrome.storage.local.remove(['userId', 'session', ...(wipeSettings ? LOCAL_SETTINGS : [])])
    return list
  })
  if (!ids.length) return { ok: true, pending: false, deleted: 0 }
  return processDeletions()
}

const processDeletions = () => serial(async () => {
  const { pendingDeletions = [] } = await get('pendingDeletions')
  let deleted = 0
  const left = []
  for (const id of pendingDeletions) {
    try {
      const res = await fetch(`${API}/v1/users/${encodeURIComponent(id)}`, { method: 'DELETE', headers })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      deleted += (await res.json().catch(() => ({}))).deleted || 0
    } catch (err) {
      console.warn('[insite] видалення даних відкладено, повторимо пізніше:', err.message)
      left.push(id)
    }
  }
  await chrome.storage.local.set({ pendingDeletions: left })
  return { ok: left.length === 0, pending: left.length > 0, deleted }
})

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'TELEMETRY') {
    enqueue(msg.event).then(() => sendResponse({ ok: true }), () => sendResponse({ ok: false }))
    return true
  }
  if (msg.type === 'GET_RECOMMENDATIONS') {
    recommendations(msg.payload).then(sendResponse)
    return true
  }
  if (msg.type === 'DELETE_MY_DATA') {
    deleteMyData({ wipeSettings: msg.wipeSettings === true })
      .then(sendResponse, () => sendResponse({ ok: false, pending: true }))
    return true
  }
})

chrome.alarms.create('telemetry-flush', { periodInMinutes: 1 })
chrome.alarms.onAlarm.addListener(a => {
  if (a.name !== 'telemetry-flush') return
  flush()
  get('pendingDeletions').then(({ pendingDeletions = [] }) => { if (pendingDeletions.length) processDeletions() })
})
