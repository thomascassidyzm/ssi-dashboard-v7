// THE LAST LINES OF A BATCH, KEPT ON THIS DEVICE (cs #911, Aran 2026-12-04: the re-record batch
// "sits on 'getting your lines' for a while"). A batch link opened again — a reload, a phone
// coming back to the tab, Back from the home screen — draws the lines this device last read for
// that exact voice/track/batch at once, and the batch is then read again, fresh, behind them,
// exactly as a preloaded next batch is (next-batch-preload.js rule 4, the booth's reconcile):
// until he starts, the fresh answer replaces the kept one outright; once he has started, it can
// only add ticks to the same lines in the same order.
//
// Kept only for a plain batch address (?track=&batch=, nothing else), only for MAX_AGE_MS, and
// only the last MAX_ENTRIES batches, so a full device costs a slower arrival, never an old screen:
// a write that fails removes the entry instead of leaving an older one behind (as booth-home.js).
// Pure apart from the storage handed in.

export const MAX_AGE_MS = 12 * 3600 * 1000
export const MAX_ENTRIES = 8
const PREFIX = 'booth.batchLines.'
const INDEX = 'booth.batchLines.index'

export const batchLinesKey = (voiceId, track, batch) => `${PREFIX}${voiceId}|${track}|${batch}`

function readIndex(storage) {
  try {
    const arr = JSON.parse(storage.getItem(INDEX) || '[]')
    return Array.isArray(arr) ? arr.filter((k) => typeof k === 'string' && k.startsWith(PREFIX)) : []
  } catch { return [] }
}

export function loadBatchLines(voiceId, track, batch, storage = globalThis.localStorage, now = Date.now()) {
  if (!storage || !voiceId || !track || batch == null) return null
  try {
    const raw = storage.getItem(batchLinesKey(voiceId, track, batch))
    const entry = raw ? JSON.parse(raw) : null
    if (!entry || !entry.data || !Array.isArray(entry.data.lines) || !(now - entry.at < MAX_AGE_MS)) return null
    return entry.data
  } catch { return null }
}

export function saveBatchLines(voiceId, track, batch, data, storage = globalThis.localStorage, now = Date.now()) {
  if (!storage || !voiceId || !track || batch == null) return
  const key = batchLinesKey(voiceId, track, batch)
  if (!data || !Array.isArray(data.lines)) { forget(storage, key); return }
  try {
    storage.setItem(key, JSON.stringify({ at: now, data }))
    const index = [key, ...readIndex(storage).filter((k) => k !== key)]
    for (const old of index.slice(MAX_ENTRIES)) storage.removeItem(old)
    storage.setItem(INDEX, JSON.stringify(index.slice(0, MAX_ENTRIES)))
  } catch { forget(storage, key) }
}

function forget(storage, key) {
  try { storage.removeItem(key) } catch { /* private mode */ }
}
