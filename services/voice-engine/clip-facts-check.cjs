/**
 * clip-facts-check.cjs — THE LIVE HALF of tools/recording/clip-facts-compare.cjs (cs #450). READ-ONLY.
 *
 * WHY IN TWO HALVES. The check needs the live database, whose login only Popty holds, and last night's copy, which
 * Popty's own user cannot open (~/ssi-restore holds the backups). The noon run of 31 Dec 2026 stopped for want of the
 * login. So Popty does the live reads here and the tool brings the copy's facts.
 *
 * STOPS ITSELF (cs #528): starts only on two readings of 1,200 MB free memory over a minute apart, and stops for good
 * under 1,000 MB, when the memory log is missing or stale, at the first failed read, and at any read over 3 seconds
 * (counting any wait in Popty's own queue). halt() is the same stop from outside, and cuts off the read under way.
 */
'use strict'
const fs = require('fs')
const os = require('os')
const path = require('path')
const { createClipFacts, KINDS } = require('./clip-facts.cjs')
const { dbFreeMemory, FLOOR_MB } = require('../shared/db-memory-floor.cjs')

const LOG_PAGES = 10
const COLS = 'id, voice_id, text, origin'
const valueOf = { voice: (r) => r.voice_id, voiceText: (r) => ({ voice: r.voice_id, text: r.text }), origin: (r) => r.origin || null }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const START_MB = 1200
const SLOWEST_READ_MS = 3000

/** Two readings over a minute apart (the log gains a line a minute), both at START_MB or more, or no run. */
async function roomToStart(state = {}) {
  for (let i = 0; i < 2; i += 1) {
    for (let s = 0; i && s < 70 && !state.stopped; s += 1) await new Promise((done) => setTimeout(done, 1000))
    if (state.stopped) throw new Error(state.stopped)
    const { freeMB } = dbFreeMemory()
    if (freeMB == null || freeMB < START_MB) throw new Error(`NOT STARTED: database free memory ${freeMB ?? 'unknown'} MB, needs ${START_MB} twice`)
  }
}

/**
 * The live client with the stops on every read, clip-facts' own included. The first stop is final: clip-facts answers a
 * failed log read by reading clips live instead, and here that must not happen.
 */
function guardedLive(client) {
  const state = { reads: 0, slowestMs: 0, stopped: null }
  const cutOff = new AbortController()
  let last = Promise.resolve()
  const halt = (why) => {
    state.stopped ||= `STOPPED after ${state.reads} live reads: ${why}`
    cutOff.abort()
  }
  const stop = (why) => { halt(why); throw new Error(state.stopped) }
  /** One read at a time, however many the caller starts together. */
  function send(query) {
    const turn = last.then(() => sendNow(query))
    last = turn.catch(() => {})
    return turn
  }
  async function sendNow(query) {
    if (state.stopped) throw new Error(state.stopped)
    const { freeMB } = dbFreeMemory()
    if (freeMB == null || freeMB < FLOOR_MB) stop(`database free memory ${freeMB ?? 'unknown'} MB, floor ${FLOOR_MB}`)
    state.reads += 1
    const began = Date.now()
    let result
    try {
      result = await query.abortSignal(AbortSignal.any([cutOff.signal, AbortSignal.timeout(SLOWEST_READ_MS)]))
    } catch (err) { result = { error: err } }
    const ms = Date.now() - began
    state.slowestMs = Math.max(state.slowestMs, ms)
    if (ms >= SLOWEST_READ_MS) stop(`a read took ${ms} ms including any wait in Popty's queue, limit ${SLOWEST_READ_MS}`)
    if (result.error) stop(result.error.message)
    return result
  }
  const wrap = (query) => new Proxy(query, {
    get(t, k) {
      if (k === 'then') return (ok, bad) => send(t).then(ok, bad)
      const v = t[k]
      return typeof v === 'function' ? (...a) => wrap(v.apply(t, a)) : v
    },
  })
  return { state, halt, from: (table) => wrap(client.from(table)) }
}

async function rowsOf(read, what) {
  const { data, error } = await read
  if (error) throw new Error(`${what}: ${error.message}`)
  return data || []
}
async function clipsByIds(db, ids) {
  const out = new Map()
  for (let i = 0; i < ids.length; i += 100) {
    for (const r of await rowsOf(db.from('course_audio').select(COLS).in('id', ids.slice(i, i + 100)), 'clips by id')) out.set(r.id, r)
  }
  return out
}
async function changesSince(db, since) {
  const rows = []
  for (let page = 0; page < LOG_PAGES; page += 1) {
    const got = await rowsOf(db.from('content_audit_log').select('id, primary_key, change_type').eq('table_name', 'course_audio')
      .gte('changed_at', new Date(since).toISOString()).order('changed_at', { ascending: true }).order('id', { ascending: true })
      .range(page * 1000, page * 1000 + 999), 'change log')
    rows.push(...got)
    if (got.length < 1000) return rows
  }
  throw new Error(`more than ${LOG_PAGES * 1000} changes since the facts were taken: Popty would start its memory again, and there is nothing to compare`)
}

/** FIRST STEP: which clips changed since the facts were taken, and which are new, so the tool can bring their old facts. */
async function readChanged(live, takenAt, copyAt) {
  const before = await changesSince(live, takenAt)
  const made = await rowsOf(live.from('course_audio').select('id').gte('created_at', new Date(copyAt).toISOString()).order('created_at', { ascending: false }).limit(300), 'clips made since')
  return {
    changed: [...new Set(before.map((r) => String(r.primary_key)))],
    deleted: new Set(before.filter((r) => r.change_type === 'DELETE').map((r) => String(r.primary_key))).size,
    made: made.map((r) => r.id),
  }
}

/**
 * SECOND STEP: load a memory of its own with the old facts, let it catch up from the live log, and ask it and the live
 * rows about every clip. groups: { name: [id] }; facts: { kind: [[id, value]] }. Returns the exit code the tool gives:
 * 0 passed, 1 an unexplained difference, 3 nothing differed but little was proved.
 */
async function compare({ live, takenAt, changed, deleted, groups, facts: given, log }) {
  const groupOf = new Map(Object.entries(groups).flatMap(([name, list]) => list.map((id) => [id, name])))
  const ids = [...groupOf.keys()]
  const start = Object.fromEntries(KINDS.map((k) => [k, new Map(given[k] || [])]))
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-facts-'))
  try {
    const file = path.join(dir, 'facts.json')
    fs.writeFileSync(file, JSON.stringify({ v: 1, syncedTo: takenAt, facts: Object.fromEntries(KINDS.map((k) => [k, [...start[k]]])) }))
    const facts = createClipFacts({ file, logger: { info() {}, warn: log }, maxPages: LOG_PAGES, off: () => false })
    facts.enable(() => live)
    const askedLive = Object.fromEntries(KINDS.map((k) => [k, new Set()]))
    const answers = {}
    const cached = new Map() // one live row answers all three kinds, so a changed clip is read once
    for (const k of KINDS) {
      answers[k] = await facts.byId(k, live, ids, async (db, missing) => {
        for (const id of missing) askedLive[k].add(id)
        const need = missing.filter((id) => !cached.has(id))
        const got = await clipsByIds(db, need)
        for (const id of need) cached.set(id, got.get(id) || null)
        return new Map(missing.filter((id) => cached.get(id)).map((id) => [id, valueOf[k](cached.get(id))]))
      })
    }
    const truth = await clipsByIds(live, ids)
    const known = new Set(changed)
    const during = new Set((await changesSince(live, takenAt)).map((r) => String(r.primary_key)).filter((id) => !known.has(id)))

    let wrong = 0
    const tally = {}
    for (const id of ids) {
      const t = (tally[groupOf.get(id)] ||= { clips: 0, answeredFromMemory: 0, oldFactWasOutOfDate: 0, differences: 0 })
      t.clips += 1
      const row = truth.get(id)
      if (KINDS.every((k) => !askedLive[k].has(id))) t.answeredFromMemory += 1
      if (KINDS.some((k) => start[k].has(id) && !same(start[k].get(id), row && valueOf[k](row)))) t.oldFactWasOutOfDate += 1
      for (const k of KINDS) {
        const said = answers[k].get(id)
        const is = row ? valueOf[k](row) : undefined
        if (same(said, is)) continue
        t.differences += 1
        if (!during.has(id)) wrong += 1
        log(`DIFFERENT ${k} ${id} (${groupOf.get(id)}): memory ${JSON.stringify(said)}, live ${JSON.stringify(is)}${during.has(id) ? ' — changed while this ran' : ''}`)
      }
    }
    log(`Facts taken ${new Date(takenAt).toISOString()}; ${changed.length} clips changed since, ${deleted} of them deleted.`)
    for (const [name, t] of Object.entries(tally)) log(`${name}: ${t.clips} clips, ${t.answeredFromMemory} answered from memory, ${t.oldFactWasOutOfDate} whose old fact was out of date, ${t.differences} differences`)
    log(`${ids.length} clips compared, ${wrong} unexplained differences.`)
    // A pass must have tested something: live against live always agrees. An old fact counts as forgotten only when the
    // clip changed BEFORE the run and all three answers now match live; a change made mid-run proves nothing.
    const agrees = (id, value) => KINDS.every((k) => same(value(k), truth.get(id) && valueOf[k](truth.get(id))))
    const forgotten = ids.filter((id) => known.has(id)
      && KINDS.some((k) => start[k].has(id) && !same(start[k].get(id), truth.get(id) && valueOf[k](truth.get(id))))
      && agrees(id, (k) => answers[k].get(id))).length
    let steady = 0
    let remembered = 0
    for (const id of ids) {
      if (known.has(id) || during.has(id)) continue
      for (const k of KINDS) if (start[k].has(id)) { steady += 1; if (!askedLive[k].has(id)) remembered += 1 }
    }
    log(`${remembered} of ${steady} unchanged facts were answered from memory; ${forgotten} clips' old facts had gone out of date before the run and were correctly forgotten.`)
    const proved = remembered > steady / 2 && forgotten > 0
    if (!wrong && !proved) log('PROVES LITTLE: the memory was barely used, or nothing it held was shown to be forgotten. Not a pass.')
    return wrong ? 1 : proved ? 0 : 3
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

module.exports = { roomToStart, guardedLive, rowsOf, clipsByIds, changesSince, readChanged, compare, valueOf, same }
