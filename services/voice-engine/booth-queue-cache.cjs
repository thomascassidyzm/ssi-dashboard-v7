/**
 * booth-queue-cache.cjs — ONE VOICE'S BUILT QUEUE, held briefly, so the booth's home screen and
 * the batch a card opens do not rebuild the whole queue on every arrival.
 *
 * Aran, 2026-10-14 (job #378): "still takes a LONG time to load even if I just go to another tab
 * and then come back." A phone that comes back to a tab often RELOADS it (the app reloads itself
 * when a new build has landed, and a phone discards background tabs), and every reload rebuilt his
 * whole queue server-side — resolve, recorded keys, 2060 lines, the phrase plan — about a second
 * warm and 4-5 s cold, before the public hop added its own one to eight.
 *
 * WHAT IS CACHED: buildQueue's own result for (voice, includeRecorded=true, default ceiling),
 * plus the resolved recordist. Nothing here decides which lines are in a queue, their order or
 * whether a line is recorded — it only remembers the answer buildQueue gave.
 *
 * FRESHNESS, three rules:
 *   1. FRESH_MS: younger than this, the entry is served as it is.
 *   2. Up to STALE_MS, a caller that says `allowStale` (the home screen's counts) is served the
 *      old entry at once, marked `fresh: false`, and a rebuild starts behind it; a caller that
 *      does not (the batch a reader is about to record from) waits for a fresh one.
 *   3. ANY write this process makes for the voice — a take, a text edit, a re-record reset —
 *      marks the entry DIRTY (`invalidateVoice`), and so does any invalidation of the voice's
 *      language queue (`invalidateLanguage`, wired to recordist-queue-cache). A dirty entry is
 *      never served as fresh, so a reader never comes home to counts that claim to include
 *      what they just read; it IS still served, marked `fresh: false`, to an allowStale caller
 *      while the rebuild runs behind it (cs #409·AO: dropping it outright made every read after
 *      every take wait for a whole cold rebuild — 8-29 s for Aran's re-record batch while he
 *      recorded — and the page sat on "Getting your lines…"). A build that was already running
 *      when the write landed is still stored, but dirty, so the next allowStale read is served
 *      it at once and a fresh caller starts a new build. An allowStale caller with nothing held
 *      to be served waits for that running build too, and is told `fresh: false` (cs #450).
 * A take made through ANOTHER process (production and staging share one database) is caught by
 * rule 1's age limit, and on the home screen by the client asking again when told `fresh: false`.
 *
 * TWO TIMES ARE KEPT for each value (cs #450): `at`, when its build ENDED, decides how long it is served;
 * `from`, when that build STARTED, is returned as `sinceMs` and decides which takes it may have missed. A
 * build can run for longer than the router's margin, so a line saved early in it is only caught by `from`.
 *
 * Pure apart from the clock, which is injectable for the test.
 */
'use strict'

const FRESH_MS = 60_000
// HOW LONG A HELD COPY IS SHOWN AT ONCE to an allowStale caller (cs #956·AO). It was 15 minutes, so
// the first reader after a quiet spell of more than 15 minutes waited for a whole cold rebuild on
// "Getting your lines…" (2-28 s measured 2026-12-04; Frisian 27.9 s). Every allowStale caller reads
// again behind a stale answer (the batch with ?fresh=1 at once, the home screen and re-record card
// 4 s later), so how old the copy is decides only what shows for those seconds, never a write: it is
// now as long as a saved copy's. Nothing rebuilds a copy on a clock (cs #450): past this, the first
// reader waits for the build. recordist-router's TAKEN_KEEP_MS must stay longer than this.
const STALE_MS = 12 * 60 * 60_000
const MAX_ENTRIES = 64
// A copy loaded from disk after a restart is served stale for longer than STALE_MS (cs #455·AO):
// it is the only copy there is, the page reads again behind it, and a take newer than it has it rebuilt after boot.
const SAVED_STALE_MS = 12 * 60 * 60_000

function createBoothQueueCache({ freshMs = FRESH_MS, staleMs = STALE_MS, savedStaleMs = SAVED_STALE_MS, maxEntries = MAX_ENTRIES, now = () => Date.now(), inHuman = () => false, onStored = null } = {}) {
  const entries = new Map() // key -> { promise, value, at, from, language, voiceIds, generation }
  let generation = 0

  function start(key, build) {
    const gen = ++generation
    const entry = { promise: null, value: null, at: 0, from: 0, language: null, voiceIds: [key], generation: gen, building: true, startedAt: now(), human: inHuman() }
    const prev = entries.get(key)
    // Keep serving the previous value (if any) to allowStale callers while this one builds.
    // ...marked dirty, so a failed rebuild never turns the old value back into a fresh one.
    if (prev && prev.value) { entry.value = prev.value; entry.at = prev.at; entry.from = prev.from; entry.language = prev.language; entry.voiceIds = prev.voiceIds; entry.dirty = true; entry.saved = !!prev.saved }
    entry.promise = Promise.resolve().then(build).then((value) => {
      // An invalidation that landed mid-build replaced or removed this entry: the value is
      // handed to its own caller, never stored.
      if (entries.get(key) === entry) {
        entry.value = value
        entry.at = now()
        entry.from = entry.startedAt
        entry.building = false
        entry.dirty = !!entry.dirtyOnArrival // a write landed mid-build: stored, but never fresh
        entry.dirtyOnArrival = false
        entry.saved = false
        entry.language = (value && value.recordist && value.recordist.language) || null
        entry.voiceIds = [key, ...((value && value.recordist && value.recordist.spellings) || []), value && value.recordist && value.recordist.voiceId].filter(Boolean)
        if (value && onStored) { try { onStored(key, value, entry.at, entry.from) } catch { /* a copy not saved costs nothing now */ } }
      }
      return value
    }, (err) => {
      if (entries.get(key) === entry) {
        if (entry.value) entry.building = false // a failed refresh keeps the last good value
        else entries.delete(key)
      }
      throw err
    })
    entries.delete(key) // re-insert = most recently used last
    entries.set(key, entry)
    while (entries.size > maxEntries) entries.delete(entries.keys().next().value)
    return entry
  }

  /**
   * @returns {Promise<{value, fresh: boolean, ageMs: number, sinceMs: number}>} sinceMs: since the value's build started
   */
  async function get(key, build, { allowStale = false } = {}) {
    const hit = entries.get(key)
    const t = now()
    // `how` says which of the paths below answered (cs #956·AO, the booth lines log): fresh, stale
    // (served at once, rebuild behind it), joined (waited on a build already running) or built
    // (waited on a build this call started — the cold read a reader sees as "Getting your lines").
    if (hit && hit.value && !hit.building && !hit.dirty && t - hit.at < freshMs) return { value: hit.value, fresh: true, ageMs: t - hit.at, sinceMs: t - hit.from, how: 'fresh' }
    if (hit && hit.value && allowStale && t - hit.at < (hit.saved ? savedStaleMs : staleMs)) {
      if (!hit.building) start(key, build).promise.catch(() => {})
      return { value: hit.value, fresh: false, ageMs: t - hit.at, sinceMs: t - hit.from, saved: !!hit.saved, how: hit.saved ? 'stale-saved' : 'stale' }
    }
    // A fresh caller never joins a build that a write has overtaken (dirtyOnArrival): it would be
    // handed counts missing the take it just made. It starts its own; the old one is not stored.
    // Nor does a PERSON join a background build (the boot warm runs from a timer, so the database
    // governor holds its reads back: cs #409·AO measured 121 s for one voice's warm just after a
    // restart) — `inHuman` is the db load gate's reading of the request context.
    // An allowStale caller DOES wait for an overtaken build (cs #450): the page gives up on a slow list at 20 s and
    // asks again, and starting over each time a take landed in the language built the same list twice and could
    // outlast the page. It is told fresh:false and the age since the build STARTED, so the page reads again behind it
    // and the router's takenSinceBuild still marks every line taken while it ran.
    const overtaken = !!(hit && hit.building && hit.dirtyOnArrival)
    const joined = !!(hit && hit.building && (!overtaken || allowStale) && (hit.human || !inHuman()))
    // Why it was not served from what was held, for the log: nothing held, held but too old for
    // this caller, or a fresh-only caller.
    const missed = !hit || !hit.value ? 'none' : (allowStale ? `too-old:${t - hit.at}` : 'fresh-only')
    const entry = joined ? hit : start(key, build)
    const value = await entry.promise
    const sinceMs = now() - entry.startedAt
    if (joined && overtaken) return { value, fresh: false, ageMs: sinceMs, sinceMs, how: 'joined-overtaken', missed }
    return { value, fresh: true, ageMs: 0, sinceMs, how: joined ? 'joined' : 'built', missed }
  }

  /**
   * THE FRESH ENTRY, OR NULL — NEVER A BUILD (cs #299, the booth's background preload of the
   * next batch). A preload must cost the database nothing: it is answered from the build the
   * batch on screen was just served from, or not at all, so it can never double the load while
   * an artist records on a slow database. Same freshness rule as get() without allowStale.
   */
  function peekFresh(key) {
    const hit = entries.get(key)
    const t = now()
    if (hit && hit.value && !hit.building && !hit.dirty && t - hit.at < freshMs) return { value: hit.value, fresh: true, ageMs: t - hit.at, sinceMs: t - hit.from, how: 'fresh' }
    return null
  }

  // A DIRTY HOLDER (cs #409·AO): the last value, kept for allowStale callers, never fresh.
  // A BUILD IN FLIGHT IS KEPT, its result stored DIRTY (servable stale, never fresh): measured
  // 2026-12-03, another artist's takes in the same language (Catrin, cym_nv2, one every ~10 s)
  // invalidated the language faster than Aran's queue could rebuild under load (13-108 s), so
  // discarding the in-flight build meant his cache never refilled and each read waited cold.
  // Idle entry: replaced by a dirty holder of its value; no value to keep: the entry goes.
  function markDirty(key, e) {
    if (e.building) { e.dirtyOnArrival = true; if (e.value) e.dirty = true; return }
    if (!e.value) { entries.delete(key); return }
    entries.set(key, { promise: null, value: e.value, at: e.at, from: e.from, language: e.language, voiceIds: e.voiceIds, generation: ++generation, building: false, dirty: true, saved: !!e.saved })
  }

  /**
   * A COPY SAVED BEFORE A RESTART (cs #455·AO, booth-queue-saved.cjs): held DIRTY — served at
   * once to an allowStale caller, marked fresh:false, never as fresh — for up to savedStaleMs
   * from when it was built, so the first read after a restart is not a cold build. Never
   * replaces an entry this process already has.
   */
  function seed(key, value, at, from = at) {
    if (!value || entries.has(key) || entries.size >= maxEntries) return false
    const voiceIds = [key, ...((value.recordist && value.recordist.spellings) || []), value.recordist && value.recordist.voiceId].filter(Boolean)
    entries.set(key, { promise: null, value, at, from, language: (value.recordist && value.recordist.language) || null, voiceIds, generation: ++generation, building: false, dirty: true, saved: true })
    return true
  }

  /** Mark every entry for this voice id dirty (any spelling it was asked or resolved under). */
  function invalidateVoice(voiceId) {
    for (const [key, e] of [...entries]) if (key === voiceId || e.voiceIds.includes(voiceId)) markDirty(key, e)
  }

  /** Mark every entry of a language dirty, or everything when no language is named. */
  function invalidateLanguage(language) {
    for (const [key, e] of [...entries]) if (!language || !e.language || e.language === language) markDirty(key, e)
  }

  /** How old the held copy is (ms), how long since its build started, and whether a build is running, or null — the after-boot pass's question. */
  function ageOf(key) {
    const hit = entries.get(key)
    if (!hit || !hit.value) return hit && hit.building ? { ageMs: Infinity, sinceMs: Infinity, building: true } : null
    return { ageMs: now() - hit.at, sinceMs: now() - hit.from, building: !!hit.building, dirty: !!hit.dirty }
  }

  return { get, peekFresh, invalidateVoice, invalidateLanguage, seed, ageOf, size: () => entries.size }
}

module.exports = { createBoothQueueCache, FRESH_MS, STALE_MS, SAVED_STALE_MS }
