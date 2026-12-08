import fs from 'node:fs'
import path from 'node:path'

export function createFileStore(dir) {
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, 'events.jsonl')
  const read = () => {
    if (!fs.existsSync(file)) return []
    return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).flatMap(line => {
      try { return [JSON.parse(line)] } catch { return [] }
    })
  }
  const removeWhere = pred => {
    const all = read()
    const kept = all.filter(e => !pred(e))
    fs.writeFileSync(file, kept.map(e => JSON.stringify(e)).join('\n') + (kept.length ? '\n' : ''))
    return all.length - kept.length
  }
  return {
    kind: 'file',
    dir,
    async append(events) {
      if (events.length) fs.appendFileSync(file, events.map(e => JSON.stringify(e)).join('\n') + '\n')
    },
    async readAll() { return read() },
    async readUser(userId) { return read().filter(e => e.userId === userId) },
    async deleteUser(userId) { return removeWhere(e => e.userId === userId) },
    async deleteSynthetic() { return removeWhere(e => e.synthetic === true) },
  }
}

export async function createFirestoreStore() {
  const { initializeApp, applicationDefault, getApps } = await import('firebase-admin/app')
  const { getFirestore } = await import('firebase-admin/firestore')
  if (!getApps().length) {
    initializeApp({
      credential: applicationDefault(),
      projectId: process.env.FIREBASE_PROJECT_ID || undefined,
    })
  }
  const col = getFirestore().collection(process.env.FIRESTORE_COLLECTION || 'events')
  const BATCH = 400

  const toEvents = snap => snap.docs.map(d => d.data())
  async function deleteWhere(field, value) {
    let deleted = 0
    for (;;) {
      const snap = await col.where(field, '==', value).limit(BATCH).get()
      if (snap.empty) return deleted
      const batch = col.firestore.batch()
      snap.docs.forEach(d => batch.delete(d.ref))
      await batch.commit()
      deleted += snap.size
    }
  }

  return {
    kind: 'firestore',
    dir: null,
    async append(events) {
      for (let i = 0; i < events.length; i += BATCH) {
        const batch = col.firestore.batch()
        for (const e of events.slice(i, i + BATCH)) batch.set(col.doc(), e)
        await batch.commit()
      }
    },
    async readAll() { return toEvents(await col.get()) },
    async readUser(userId) { return toEvents(await col.where('userId', '==', userId).get()) },
    async deleteUser(userId) { return deleteWhere('userId', userId) },
    async deleteSynthetic() { return deleteWhere('synthetic', true) },
  }
}

export async function openStore(dir) {
  return process.env.STORE === 'firestore' ? createFirestoreStore() : createFileStore(dir)
}
