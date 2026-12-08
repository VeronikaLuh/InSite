import { catalog, groupKey } from './catalog.js'

const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash'
const ENDPOINT = m => `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`
const TIMEOUT_MS = 8000

export const geminiEnabled = () => !!process.env.GEMINI_API_KEY

async function callJson(prompt) {
  const res = await fetch(ENDPOINT(MODEL), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0 },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`)
  const data = await res.json()
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text
  return JSON.parse(text)
}

const explainCache = new Map()

export async function explain(items) {
  if (!geminiEnabled() || !items.length) return {}
  const key = items.map(i => `${i.recId}:${i.share}:${i.support}`).join('|')
  if (explainCache.has(key)) return explainCache.get(key)

  const facts = items.map(i => ({
    id: i.recId,
    kind: i.kind,
    action: i.action ?? `перейти на рівень ${i.toLevel}`,
    setting: i.kind === 'checkbox' ? catalog[i.recId.split('_').slice(0, 2).join('_')]?.labels[i.checkboxId] : undefined,
    sharePercent: Math.round(i.share * 100),
    similarUsers: i.support,
  }))
  const prompt =
    'Ти допомагаєш користувачу розширення веб-доступності. Для кожного факту напиши ОДНЕ коротке (до 160 символів) ' +
    'дружнє речення українською, що пояснює, чому радимо цю зміну, без медичних припущень про користувача. ' +
    'Не вигадуй цифр — використовуй лише надані. Відповідай JSON-об\'єктом {"<id>": "<текст>"}.\n' +
    JSON.stringify(facts)
  try {
    const out = await callJson(prompt)
    const clean = {}
    for (const i of items) if (typeof out?.[i.recId] === 'string') clean[i.recId] = out[i.recId].slice(0, 240)
    explainCache.set(key, clean)
    return clean
  } catch {
    return {}
  }
}

export async function suggestFlips({ profile, level, current, touched, adoption }) {
  const group = catalog[groupKey(profile, level)]
  if (!geminiEnabled() || !group) return []
  const prompt =
    'Ти система адаптації веб-інтерфейсу. Нижче — частка користувачів цієї групи, що тримають кожне налаштування ' +
    'увімкненим (adoption), поточний стан користувача (current) та налаштування, які він сам змінив (touched). ' +
    'Поверни JSON {"flip": [id, ...]} — які налаштування варто перемкнути, щоб конфігурація відповідала ' +
    'схожим користувачам. Якщо змін не потрібно — порожній масив.\n' +
    JSON.stringify({ settings: group.ids, adoption, current, touched })
  try {
    const out = await callJson(prompt)
    return Array.isArray(out?.flip) ? out.flip.filter(id => group.ids.includes(id)) : []
  } catch {
    return []
  }
}
