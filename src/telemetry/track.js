export const track = (type, data = {}) => {
  try {
    chrome.runtime.sendMessage({ type: 'TELEMETRY', event: { type, ts: Date.now(), ...data } }, () => void chrome.runtime.lastError)
  } catch {  }
}

export const fetchRecommendations = payload =>
  new Promise(resolve => {
    chrome.runtime.sendMessage({ type: 'GET_RECOMMENDATIONS', payload }, res => {
      resolve(chrome.runtime.lastError ? null : res)
    })
  })

export const deleteMyData = ({ wipeSettings = false } = {}) =>
  new Promise(resolve => {
    chrome.runtime.sendMessage({ type: 'DELETE_MY_DATA', wipeSettings }, res =>
      resolve(chrome.runtime.lastError || !res ? { ok: false, error: true } : res))
  })
