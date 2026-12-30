/**
 * booth-queue-saved.cjs — EACH BOOTH'S LAST BUILT QUEUE, SAVED TO DISK, so the first read after a
 * Popty restart is answered at once from the last copy instead of a cold build.
 *
 * cs #455·AO (Aran, 2026-12-03): after #409·AO his re-record link answered in ~0.3 s from the
 * in-memory copy, but the first open in the ~40 s after each restart (main auto-deploys) still sat
 * on "Getting your lines…" for 20-24 s: the copy was memory-only and the boot warm starts ~20 s in.
 *
 * What is saved is exactly what booth-queue-cache holds for a voice — {recordist, queue, setupRow}
 * — plus what lives beside it in memory and would otherwise be rebuilt from the database: the
 * queue's two non-enumerable phrase readers (allPhraseLines; openPhraseBatch, saved as the answer
 * for every batch in queue.phraseBatches) and the re-record list (its Maps saved as entries).
 * A loaded copy is only ever served STALE (fresh:false), so the booth reads it again with
 * ?fresh=1 behind it, exactly as #409·AO's stale-while-revalidate does; it never decides a write.
 *
 * Files: <dir>/<voice>.json.gz, written tmp + rename (a reader never sees half a file), at most
 * one write per voice per SAVE_EVERY_MS (the last value wins). A missing, corrupt or wrong-version
 * file is skipped: the booth then behaves as before this file existed.
 */
'use strict'
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')
const { promisify } = require('util')
const gzip = promisify(zlib.gzip)
const gunzip = promisify(zlib.gunzip)

const VERSION = 1
const SAVE_EVERY_MS = 10_000
const KEEP_MS = 12 * 60 * 60_000 // same window as booth-recent-voices: older copies are not loaded

function defaultDir() {
  const dir = process.env.POPTY_WORK_STAMP_DIR || '/home/tomcassidy/.local/state/popty-work'
  const port = process.env.PRODUCTION_API_PORT || process.env.PORT || 'default'
  return path.join(dir, `booth-queue-saved-${port}`)
}

const fileOf = (dir, key) => path.join(dir, `${encodeURIComponent(key)}.json.gz`)

/** Pure: the cached value (and its re-record list, if built) as plain JSON. */
function toSaved(key, value, at, list, from = at) {
  const q = value.queue || {}
  const phraseOpen = []
  if (typeof q.openPhraseBatch === 'function' && Array.isArray(q.phraseBatches)) {
    for (const b of q.phraseBatches) {
      const want = { pass: b.pass, batch: b.batch, courseCode: b.courseCode }
      try { phraseOpen.push([want, q.openPhraseBatch(want)]) } catch { /* that batch is simply not saved */ }
    }
  }
  return {
    v: VERSION, key, at, from,
    recordist: value.recordist, setupRow: value.setupRow || null, queue: q,
    allPhraseLines: typeof q.allPhraseLines === 'function' ? q.allPhraseLines() : null,
    phraseOpen,
    rerecord: list ? { items: list.items, pool: [...list.pool], firstIndex: [...list.firstIndex] } : null,
  }
}

/** Pure: back to {key, at, from, value, list}; null when it is not a copy this code wrote. */
function fromSaved(s) {
  if (!s || s.v !== VERSION || typeof s.key !== 'string' || !Number.isFinite(s.at) || !s.recordist || !s.queue) return null
  const queue = s.queue
  if (Array.isArray(s.allPhraseLines)) {
    const lines = s.allPhraseLines
    Object.defineProperty(queue, 'allPhraseLines', { enumerable: false, configurable: true, value: () => lines })
  }
  if (Array.isArray(s.phraseOpen) && s.phraseOpen.length) {
    const byKey = new Map(s.phraseOpen.map(([w, got]) => [`${w.pass}|${w.batch}|${w.courseCode}`, got]))
    Object.defineProperty(queue, 'openPhraseBatch', {
      enumerable: false, configurable: true,
      value: (want) => byKey.get(`${want.pass}|${want.batch}|${want.courseCode}`) || null,
    })
  }
  const list = s.rerecord ? { items: s.rerecord.items, pool: new Map(s.rerecord.pool), firstIndex: new Map(s.rerecord.firstIndex) } : null
  // A copy saved before `from` was kept (cs #450) has only the time its build ended.
  return { key: s.key, at: s.at, from: Number.isFinite(s.from) ? s.from : s.at, value: { recordist: s.recordist, queue, setupRow: s.setupRow }, list }
}

function createSavedQueues({ dir = defaultDir(), logger = console, now = () => Date.now(), saveEveryMs = SAVE_EVERY_MS } = {}) {
  const pending = new Map() // key -> { value, at, from, list: () => Promise|null }
  const timers = new Map()

  async function write(key) {
    timers.delete(key)
    const p = pending.get(key)
    pending.delete(key)
    if (!p) return
    try {
      const list = p.list ? await p.list().catch(() => null) : null
      const body = await gzip(Buffer.from(JSON.stringify(toSaved(key, p.value, p.at, list, p.from))))
      await fs.promises.mkdir(dir, { recursive: true })
      const file = fileOf(dir, key)
      const tmp = `${file}.${process.pid}.tmp`
      await fs.promises.writeFile(tmp, body)
      await fs.promises.rename(tmp, file)
    } catch (e) {
      logger.warn(`[Recordist] booth queue copy for ${key} not saved: ${e.message}`)
    }
  }

  /** Save this build (debounced per voice). `from` is when it started, `at` when it ended. `list` is a thunk for its re-record list promise. */
  function save(key, value, at, list = null, from = at) {
    if (!value || !value.queue || !value.recordist) return
    pending.set(key, { value, at, from, list })
    if (timers.has(key)) return
    const t = setTimeout(() => { write(key) }, saveEveryMs)
    if (typeof t.unref === 'function') t.unref()
    timers.set(key, t)
  }

  /**
   * WRITE EVERY PENDING COPY NOW (cs #459·AO): called on SIGTERM, so a restart inside the 10 s debounce
   * does not lose the newest copy. Bounded by `withinMs`: a re-record list still building is waited for
   * only that long, and a copy not written by then is simply the older one on disk.
   */
  async function flush({ withinMs = 3000 } = {}) {
    for (const t of timers.values()) clearTimeout(t)
    const keys = [...pending.keys()]
    if (!keys.length) return 0
    let timer
    await Promise.race([
      Promise.all(keys.map((k) => write(k))),
      new Promise((r) => { timer = setTimeout(r, withinMs) }),
    ])
    clearTimeout(timer)
    return keys.length
  }

  /** Every saved copy younger than KEEP_MS, revived. Never throws. */
  async function loadAll() {
    let names = []
    try { names = (await fs.promises.readdir(dir)).filter((n) => n.endsWith('.json.gz')) } catch { return [] }
    const out = []
    for (const name of names) {
      try {
        const got = fromSaved(JSON.parse((await gunzip(await fs.promises.readFile(path.join(dir, name)))).toString('utf8')))
        if (got && now() - got.at < KEEP_MS) out.push(got)
        else await fs.promises.unlink(path.join(dir, name)).catch(() => {}) // too old to serve: the folder never grows
      } catch (e) {
        logger.warn(`[Recordist] booth queue copy ${name} not loaded: ${e.message}`)
      }
    }
    return out
  }

  /** Is there a copy on disk for this voice? (cs #956·AO: such a reader waits for the load, never builds cold.) */
  function has(key) {
    try { return fs.existsSync(fileOf(dir, key)) } catch { return false }
  }

  return { save, loadAll, flush, has }
}

module.exports = { createSavedQueues, toSaved, fromSaved, KEEP_MS }
