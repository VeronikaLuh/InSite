// Prompt API доступний лише сторінкам розширення та не підтримує українську
export const AI_LANGS = ['en', 'es', 'de', 'fr', 'ja']
const MAX_ITEMS = 15
const PROMPT_TIMEOUT_MS = 8000

const SYSTEM =
  'You are a web accessibility expert. For an HTML element that has no accessible name, write a concise aria-label ' +
  'that describes its PURPOSE (what happens on activation), not its appearance. Maximum 5 words. ' +
  'Reply with the label text only. If the purpose cannot be determined from the context, reply with exactly: UNKNOWN'

const options = lang => ({
  expectedInputs: [{ type: 'text', languages: [lang] }],
  expectedOutputs: [{ type: 'text', languages: [lang] }],
})

export async function startSession(lang, onProgress) {
  const LM = globalThis.LanguageModel
  if (!LM) return { session: null, status: 'unsupported' }
  if (!AI_LANGS.includes(lang)) return { session: null, status: 'language' }
  try {
    const opts = options(lang)
    const availability = await LM.availability(opts)
    if (availability === 'unavailable') return { session: null, status: 'unavailable' }
    if (availability !== 'available' && !navigator.userActivation?.isActive) return { session: null, status: 'needs_activation' }
    const session = await LM.create({
      ...opts,
      initialPrompts: [{ role: 'system', content: SYSTEM }],
      monitor(m) { m.addEventListener('downloadprogress', e => onProgress?.(e.loaded)) },
    })
    return { session, status: 'ok' }
  } catch (err) {
    console.warn('[insite] Chrome AI:', err)
    return { session: null, status: 'error' }
  }
}

export function cleanLabel(text) {
  const line = String(text ?? '').split('\n')[0].replace(/^[\s"'«»“”`]+|[\s"'«»“”`.]+$/g, '').trim()
  if (!line || /unknown/i.test(line) || line.length > 60 || /[<>{}]/.test(line)) return null
  return line
}

export async function labelElements(session, pending) {
  const labels = {}
  for (const item of pending.slice(0, MAX_ITEMS)) {
    try {
      const out = await session.prompt(
        `Element: <${item.tag}> (${item.kind === 'link' ? 'a link' : 'a button'})\nContext: ${item.context.substring(0, 400)}`,
        { signal: AbortSignal.timeout(PROMPT_TIMEOUT_MS) },
      )
      const label = cleanLabel(out)
      if (label) labels[item.id] = label
    } catch {  }
  }
  return labels
}

export const AI_STATUS_TEXT = {
  unsupported: 'Chrome AI недоступний у цьому браузері — мітки лише зі словника.',
  language: 'Chrome AI не підтримує мову сторінки — мітки лише зі словника.',
  unavailable: 'Модель Chrome AI недоступна на цьому пристрої — мітки лише зі словника.',
  needs_activation: 'Для завантаження моделі Chrome AI натисніть «Аналізувати» ще раз.',
  error: 'Chrome AI повернув помилку — мітки лише зі словника.',
}
