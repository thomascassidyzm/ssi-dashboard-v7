/**
 * recordist-queue-cache.cjs — the recordist queue's language-lines cache,
 * split out on its own so a writer module (pods-registration.cjs, which
 * recordist-queue.cjs itself requires for canonicalSpeakerName) can invalidate
 * it without a require cycle back through recordist-queue.cjs.
 *
 * See the header comment at its use in recordist-queue.cjs for why this cache
 * exists and what guarantee it keeps: no in-process write is ever served
 * stale, and a write from another process is caught within the TTL.
 */

'use strict'

// KEYED BY THE `db` CLIENT INSTANCE, not just language. Production holds one
// Supabase client per process (recordist-router.cjs's `db()` memoizes it), so
// this collapses to "one cache for the process" there — but a stub db built
// fresh per test case (as every test in this file's suite does) gets its own
// cache automatically, with no cross-test pollution and no test-only reset
// hook required. A WeakMap also means a discarded db client's cache entries
// are collected with it rather than held forever.
const BY_DB = new WeakMap() // db -> Map<`${language}::${quarryMaxSeed}`, { promise, expiresAt }>
const LANGUAGE_LINES_TTL_MS = 60_000

// ── THE COLD READ IS THE 502 ───────────────────────────────────────────────
//
// The TTL above made a BURST of requests share one read. It never made a
// RECORDIST'S ARRIVAL warm, and the arrival is the whole failure: nobody asks
// for this language's queue once a minute, so by the time Aran opens the booth
// the entry has been expired for hours and he pays the full 2-10s cold read —
// the exact 502 this cache was added to close (Aran, cym_n_for_eng, the health
// pod, 2026-09-17 13:26 UTC; measured 10.8s on the first call of the day
// against a 0.95s warm one, through a Vercel edge rewrite that adds its own
// 1.4-18.8s on top and gives up with a 502 rather than a slow answer).
//
// From September to December 2026 the answer was to re-read a language every 50 s for 20 minutes after each
// request. That is gone (cs #450, Tom 2026-12-30: nothing is re-read on a clock). An arrival is now answered at
// once from the booth's held copy (booth-queue-cache.cjs) while the list is built behind it, and a language is
// re-read only when somebody asks for it or, once, after a take changed it (scheduleRewarm below).
const REWARM_WINDOW_MS = 20 * 60_000 // re-read after a change only what a real request asked for this recently

// The last db a language was invalidated or read against, so a bare
// `invalidateLanguageQueueCache(language)` call — from a writer that only
// knows the language, not which db client is live — reaches the right cache
// without every writer having to thread `db` through as well.
const LAST_DB_FOR_LANGUAGE = new Map() // language -> db

// Per (db-keyed cache) key: the thunk that re-reads it after a take, and when a REAL request last wanted it.
const WARM = new Map() // `${language}::${quarryMaxSeed}` -> { db, read, lastAskedAt }

/** Forget who asked for what. Tests and shutdown; never a request path. */
function stopAllWarming() { WARM.clear() }

// Whether this call is serving a person (the booth routes, behind interactiveHumans) — the db
// load gate's own reading of its request context. Tests and tools without the gate: never.
function inHumanRequest() {
  try { return require('../shared/db-load-gate.cjs').inHumanRequest() } catch { return false }
}
function inScriptRequest() {
  try { return require('../shared/db-load-gate.cjs').inScriptRequest() } catch { return false }
}
/** A timer's read: governed as background, so a person's request does not join it while it runs. */
function backgroundEntry(promise) {
  const entry = { promise, expiresAt: Date.now() + LANGUAGE_LINES_TTL_MS, background: true, settled: false }
  promise.then(() => { entry.settled = true }, () => {})
  return entry
}

// THE AFTER-BOOT PASS IS NOT A REQUEST (cs #956·AO). recordist-router once rebuilt every cast
// voice's booth copy in the background, and each build reads its language through
// cachedLanguageLines below. Counted as a request, that would renew lastAskedAt forever and keep the
// once-a-minute language re-read above running around the clock for every language — the cost rule 1
// exists to stop. Work run inside asBackgroundWarm() reads through the cache but never renews it.
const { AsyncLocalStorage } = require('async_hooks')
const { clipFactsLookAgain } = require('./clip-facts.cjs')
const backgroundWarmCtx = new AsyncLocalStorage()
function asBackgroundWarm(fn) { return backgroundWarmCtx.run(true, fn) }

function languageLinesCacheKey(language, quarryMaxSeed) {
  return `${language}::${quarryMaxSeed == null ? 'default' : quarryMaxSeed}`
}

// Anything built ON TOP of a language's lines (the booth's per-voice queue cache, job #378)
// is dropped with them: one invalidation, every layer.
const INVALIDATE_LISTENERS = new Set()
function onLanguageQueueInvalidated(fn) { INVALIDATE_LISTENERS.add(fn); return () => INVALIDATE_LISTENERS.delete(fn) }

/**
 * Drop the cached read for one language (or, with no argument, every
 * language) on the db client it was last read against. Call this from any
 * write path that can change what a language's queue looks like.
 */
function invalidateLanguageQueueCache(language) {
  clipFactsLookAgain() // the write that called this may have changed a clip in place (cs #450)
  scheduleRewarm(language)
  for (const fn of INVALIDATE_LISTENERS) { try { fn(language) } catch { /* a listener never blocks a write */ } }
  if (!language) {
    for (const db of LAST_DB_FOR_LANGUAGE.values()) BY_DB.delete(db)
    LAST_DB_FOR_LANGUAGE.clear()
    return
  }
  const db = LAST_DB_FOR_LANGUAGE.get(language)
  if (!db) return
  const forDb = BY_DB.get(db)
  if (!forDb) return
  for (const key of forDb.keys()) {
    if (key.startsWith(`${language}::`)) forDb.delete(key)
  }
}

/**
 * `read()` (a thunk producing `buildLanguageLines`'s own promise), cached per
 * (db, language, quarryMaxSeed). The PROMISE is what is stored: two requests
 * landing in the same window join one read rather than racing two, and a read
 * that throws is evicted immediately rather than cached as a failure.
 */
function cachedLanguageLines(db, language, quarryMaxSeed, read) {
  LAST_DB_FOR_LANGUAGE.set(language, db)
  let forDb = BY_DB.get(db)
  if (!forDb) { forDb = new Map(); BY_DB.set(db, forDb) }
  const key = languageLinesCacheKey(language, quarryMaxSeed)
  const now = Date.now()
  // A REAL request: this, and only this, has the language re-read after a take. A script's read is not one (cs #857·BD):
  // marking the language asked for would keep that recorder's free pass running on the script's behalf.
  if (!backgroundWarmCtx.getStore() && !inScriptRequest()) {
    WARM.set(key, { db, read, lastAskedAt: now })
  }
  const hit = forDb.get(key)
  const human = inHumanRequest()
  // A PERSON NEVER WAITS BEHIND A HELD-BACK READ (cs #409·AO, 2026-12-03): the after-boot pass and
  // after-take re-reads run from timers, so the database governor holds them back as background
  // work (410 s of holding in one minute while Catrin recorded); a booth request that joined one
  // waited with it — Aran's re-record batch took 108 s. A request finds a background read still
  // running: it reads for itself, ungoverned, and its read replaces the entry.
  if (hit && hit.expiresAt > now && !(human && hit.background && !hit.settled)) return hit.promise
  return storeRead(forDb, key, read, now, !human)
}

function storeRead(forDb, key, read, now, background) {
  const promise = read()
  const entry = { promise, expiresAt: now + LANGUAGE_LINES_TTL_MS, background, settled: false }
  promise.then(() => { entry.settled = true }, () => {})
  forDb.set(key, entry)
  promise.catch(() => { if (forDb.get(key)?.promise === promise) forDb.delete(key) })
  return promise
}

// RE-WARM AFTER A TAKE (job #337, Aran's slow booth). Every upload invalidates
// the language read above, so the recordist's NEXT page load -- the reload after
// a take is the commonest one -- paid the whole cold read (~2-6 s). Off by
// default so a test that counts reads sees none it did not ask for; production
// switches it on (recordist-router, `warmPhrasePlan`). Debounced: a run of takes
// is one re-read, started once they stop, and only for a read someone asked for
// inside REWARM_WINDOW_MS.
const REWARM_DEBOUNCE_MS = 2_000
let rewarmEnabled = false
const REWARM_TIMERS = new Map() // language -> timer

function enableRewarmAfterInvalidate() { rewarmEnabled = true }

function scheduleRewarm(language) {
  if (!rewarmEnabled || !language) return
  clearTimeout(REWARM_TIMERS.get(language))
  const timer = setTimeout(() => {
    REWARM_TIMERS.delete(language)
    for (const [key, w] of WARM) {
      if (Date.now() - w.lastAskedAt > REWARM_WINDOW_MS) { WARM.delete(key); continue }
      if (!key.startsWith(`${language}::`)) continue
      const forDb = BY_DB.get(w.db) || new Map()
      BY_DB.set(w.db, forDb)
      const hit = forDb.get(key)
      if (hit && hit.expiresAt > Date.now()) continue // a request got there first
      let promise
      try { promise = w.read() } catch { continue }
      forDb.set(key, backgroundEntry(promise))
      promise.catch(() => { if (forDb.get(key)?.promise === promise) forDb.delete(key) })
    }
  }, REWARM_DEBOUNCE_MS)
  if (typeof timer.unref === 'function') timer.unref()
  REWARM_TIMERS.set(language, timer)
}

module.exports = { asBackgroundWarm, inHumanRequest, onLanguageQueueInvalidated, enableRewarmAfterInvalidate, invalidateLanguageQueueCache, cachedLanguageLines, stopAllWarming, LANGUAGE_LINES_TTL_MS }
