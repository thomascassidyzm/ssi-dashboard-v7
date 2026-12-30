/**
 * clip-facts.cjs — WHICH VOICE (words, origin) EACH KNOWN CLIP HAS, remembered between booth list builds.
 *
 * WHY (cs #450, 30 Dec 2026). A booth's list asks the voice of every clip its slots hold, 100 ids a read, each time it
 * is built, so the same unchanged facts were read again and again: the largest single recording look-up on the live
 * database (28-29 Dec logs).
 *
 * NOTHING HERE RUNS ON A CLOCK, AND NO FACT EXPIRES (Tom, 30 Dec 2026: "Even daily is way too much"). A fact is held
 * until the change log names its clip; the log is looked at only while a list is being built.
 *
 * FOR BUILDING LISTS ONLY. Anything that attaches, replaces or pays for a clip reads the live row itself
 * (recordist-queue.cjs keeps the plain audioVoicesById / clipVoicesById on its linking paths).
 *
 * HOW IT STAYS TRUE.
 *   - Every UPDATE that overwrites a value, and every DELETE, on course_audio writes content_audit_log in the same
 *     transaction (trigger course_audio_audit), whoever made it: Popty, a tool, or direct SQL. Before answering, the
 *     log is read for rows newer than the last look (at most every SYNC_MS) and each clip named there is forgotten.
 *     voice_id, text and origin are NOT NULL, so no change to them can miss that log.
 *   - lookAgain() makes the next answer wait for a new look, however recent the last one. Every booth list build calls
 *     it as it starts, and so does every write that drops a language's lines, so no list is made from facts older than
 *     its own start or the take just saved. (The phrase plan and the held booth copies still reuse earlier builds, as
 *     they did before this file.)
 *   - changed_at is the START of the writing transaction, so a change can appear in the log later than its own time.
 *     Every look therefore goes back OVERLAP_MS; only a transaction held open longer than that could be missed.
 *     Where a take reads clips live anyway, throughTake() compares them with what is remembered: a difference corrects
 *     the memory at once, and one the next look at the log cannot account for is logged. No read is added for it, so a
 *     missed change to a clip no take happens to read is not reported.
 *   - A clip the database did not return is never remembered: "not found" is always asked live.
 *   - THE ONE GAP: a clip changed by hand with triggers off writes no log row, so lists show its old voice until the
 *     memory is emptied: whoever does that deletes the saved file and restarts Popty. Takes are unaffected: they read
 *     the live row before replacing a clip.
 *   - A log read that fails, more changes than MAX_PAGES holds, or a last look further back than the log is kept
 *     (LOG_REACH_MS): nothing remembered is used, the read is live.
 *
 * Off until enable(getDb) is called, and then only for that one client. The Popty server's call is one line of its own
 * in recordist-router.cjs, added once tools/recording/booth-list-compare.cjs has passed from main; until it is there
 * every list reads live. Taking that line out, or POPTY_CLIP_FACTS=off and a restart, goes back to reading live.
 */
'use strict'
const fs = require('fs')
const path = require('path')

const SYNC_MS = 15_000
const OVERLAP_MS = 20 * 60_000
const KEEP_MS = 3 * OVERLAP_MS
const RETRY_MS = 60_000
// tools/archive-audit-log.cjs may delete log rows older than 14 days, so an older last look proves nothing.
const LOG_REACH_MS = 7 * 24 * 3600_000
const PAGE = 1000
const MAX_PAGES = 5
const SAVE_EVERY_MS = 5 * 60_000
const LOG_EVERY_MS = 60 * 60_000
const KINDS = ['voice', 'voiceText', 'origin']

function createClipFacts({ now = () => Date.now(), logger = console, file = null, maxPages = MAX_PAGES, off = () => process.env.POPTY_CLIP_FACTS === 'off' } = {}) {
  let store = fresh()
  let liveDb = null // () => the one live client; a tool's or the nightly copy's client is never answered from here
  let syncedTo = 0 // every change that began before this is accounted for
  let failedAt = -Infinity
  let syncing = null // { want, done } while a look is running
  let looksAsked = 0 // moves at each lookAgain()
  let lookedFor = 0 // the newest lookAgain() a finished look has answered
  let seen = new Map() // audit row id -> when seen
  const suspects = new Map() // clip id -> what differed, until a look finds the change in the log or reports it missing
  let seq = 0 // moves at each forgetting; a read that began before it must not store what it forgot
  let clearedSeq = 0
  const forgotten = new Map() // clip id -> { seq, at }
  let dirty = false
  let savedAt = 0
  let loggedAt = now()
  const n = { asked: 0, live: 0, forgotten: 0, looks: 0, failed: 0, cleared: 0 }

  function fresh() { return Object.fromEntries(KINDS.map((k) => [k, new Map()])) }
  function clear() { store = fresh(); suspects.clear(); clearedSeq = ++seq; n.cleared += 1; dirty = true }
  function forget(ids) {
    if (!ids.length) return
    seq += 1
    for (const id of ids) {
      forgotten.set(id, { seq, at: now() })
      for (const k of KINDS) if (store[k].delete(id)) { n.forgotten += 1; dirty = true }
    }
  }

  async function readChanges(db, since) {
    const rows = []
    for (let page = 0; page < maxPages; page += 1) {
      const { data, error } = await db.from('content_audit_log').select('id, primary_key')
        .eq('table_name', 'course_audio').gte('changed_at', new Date(since).toISOString())
        .order('changed_at', { ascending: true }).order('id', { ascending: true })
        .range(page * PAGE, page * PAGE + PAGE - 1)
      if (error) throw new Error(error.message)
      rows.push(...(data || []))
      if (!data || data.length < PAGE) return rows
    }
    return null // more than we will page through
  }

  async function look(db) {
    const at = now()
    n.looks += 1
    // Nothing remembered yet, or the log no longer reaches back to the last look: start empty.
    if (syncedTo < at - LOG_REACH_MS) { clear(); syncedTo = at; return }
    const differed = [...suspects.keys()] // seen live before this read of the log began, so their changes should be in it
    const rows = await readChanges(db, syncedTo - OVERLAP_MS)
    if (rows === null) { clear(); seen = new Map() } else {
      const news = rows.filter((r) => !seen.has(r.id))
      for (const r of news) seen.set(r.id, at)
      forget(news.map((r) => String(r.primary_key)))
      for (const r of news) suspects.delete(String(r.primary_key))
      const never = differed.filter((id) => suspects.has(id))
      if (never.length) logger.warn(`[ClipFacts] ${never.length} clip(s) changed but the change log never showed it (held open over ${OVERLAP_MS / 60_000} minutes, or made with triggers off): ${never.slice(0, 10).map((id) => `${id} ${suspects.get(id)}`).join('; ')}`)
      for (const id of never) suspects.delete(id)
    }
    syncedTo = at
    for (const [id, t] of seen) if (t < at - KEEP_MS) seen.delete(id)
    for (const [id, f] of forgotten) if (f.at < at - KEEP_MS) forgotten.delete(id)
  }

  /** True when what is remembered may be used now. */
  async function current(db) {
    const need = looksAsked
    for (;;) {
      if (lookedFor >= need && now() - syncedTo < SYNC_MS) return true
      if (now() - failedAt < RETRY_MS) return false
      if (syncing && syncing.want < need) { await syncing.done; continue } // it began before the write we must see
      if (!syncing) {
        const mine = { want: looksAsked }
        mine.done = look(db).then(() => { lookedFor = mine.want; return true }, (err) => {
          failedAt = now(); n.failed += 1
          logger.warn(`[ClipFacts] change log unread, reading clips live for a minute: ${err.message}`)
          return false
        }).finally(() => { syncing = null })
        syncing = mine
      }
      return syncing.done
    }
  }

  /**
   * `readLive(db, ids)` answers a Map(id -> value); the same Map comes back, with only the ids not
   * remembered asked of the database. Whatever readLive throws is the caller's, as before.
   */
  async function byId(kind, db, ids, readLive) {
    if (!liveDb || off() || db !== liveDb()) return readLive(db, ids)
    const wanted = [...new Set((ids || []).filter(Boolean))]
    if (!wanted.length) return new Map()
    if (!(await current(db))) return readLive(db, ids)
    const began = seq
    const held = store[kind]
    const out = new Map()
    const missing = []
    for (const id of wanted) {
      if (held.has(id)) out.set(id, held.get(id))
      else missing.push(id)
    }
    if (missing.length) {
      const got = await readLive(db, missing)
      for (const [id, value] of got) {
        out.set(id, value)
        const f = forgotten.get(id)
        if (clearedSeq > began || (f && f.seq > began)) continue
        store[kind].set(id, value)
        dirty = true
      }
    }
    n.asked += wanted.length
    n.live += missing.length
    report()
    save()
    return out
  }

  /**
   * A TAKE'S OWN LIVE READ, PASSED THROUGH UNCHANGED (cs #450, Kai's Watson's condition). The caller always gets
   * exactly what readLive gave; nothing extra is read. If the live voice is not the remembered one, the clip is
   * forgotten, and the next look at the log says whether the log ever showed that change (look()).
   */
  async function throughTake(db, ids, readLive) {
    const began = seq
    const got = await readLive(db, ids)
    if (!liveDb || off() || db !== liveDb()) return got
    const differs = []
    for (const id of new Set((ids || []).filter(Boolean))) {
      const f = forgotten.get(id)
      if (clearedSeq > began || (f && f.seq > began)) continue // the change was found while this was being read
      const held = store.voice.has(id) ? store.voice.get(id) : (store.voiceText.get(id) || {}).voice
      if (held === undefined || held === got.get(id)) continue
      suspects.set(id, `(remembered ${held}, live ${got.has(id) ? got.get(id) : 'gone'})`)
      differs.push(id)
    }
    forget(differs)
    return got
  }

  function report() {
    if (now() - loggedAt < LOG_EVERY_MS) return
    loggedAt = now()
    logger.info(`[ClipFacts] last hour: ${n.asked} clips asked, ${n.live} read live, ${n.forgotten} forgotten as changed, ${n.looks} looks at the change log, ${n.failed} failed, ${n.cleared} full clears; holding ${KINDS.map((k) => `${k}=${store[k].size}`).join(' ')}`)
    for (const k of Object.keys(n)) n[k] = 0
  }

  function save() {
    if (!file || !dirty || now() - savedAt < SAVE_EVERY_MS) return
    savedAt = now(); dirty = false
    // syncedTo goes with the facts: a restart reads the change log from there, so nothing changed while down is missed.
    const body = JSON.stringify({ v: 1, syncedTo, facts: Object.fromEntries(KINDS.map((k) => [k, [...store[k]]])) })
    const tmp = `${file}.${process.pid}.tmp`
    fs.promises.mkdir(path.dirname(file), { recursive: true })
      .then(() => fs.promises.writeFile(tmp, body)).then(() => fs.promises.rename(tmp, file))
      .catch((err) => { dirty = true; logger.warn(`[ClipFacts] not saved: ${err.message}`) })
  }

  function load() {
    if (!file) return
    let saved
    try { saved = JSON.parse(fs.readFileSync(file, 'utf8')) } catch (err) {
      if (err.code !== 'ENOENT') logger.warn(`[ClipFacts] saved copy unreadable, starting empty: ${err.message}`)
      return
    }
    if (saved.v !== 1 || !(saved.syncedTo <= now())) return
    for (const k of KINDS) for (const [id, value] of (saved.facts && saved.facts[k]) || []) store[k].set(id, value)
    syncedTo = saved.syncedTo
    logger.info(`[ClipFacts] ${KINDS.map((k) => `${k}=${store[k].size}`).join(' ')} loaded, last checked ${new Date(syncedTo).toISOString()}`)
  }

  return { byId, throughTake, lookAgain() { looksAsked += 1 }, enable(getDb) { if (!liveDb) { liveDb = getDb; load() } } }
}

const shared = createClipFacts({
  // Beside the saved booth queues, one file per server.
  file: path.join(process.env.POPTY_WORK_STAMP_DIR || '/home/tomcassidy/.local/state/popty-work',
    `clip-facts-${process.env.PRODUCTION_API_PORT || process.env.PORT || 'default'}.json`),
})

module.exports = { KINDS, createClipFacts, clipFactsById: shared.byId, clipFactsThroughTake: shared.throughTake, enableClipFacts: shared.enable, clipFactsLookAgain: shared.lookAgain }
