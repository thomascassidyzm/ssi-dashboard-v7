#!/usr/bin/env node
/**
 * clip-facts-compare.cjs — READ-ONLY. Does services/voice-engine/clip-facts.cjs ever answer with something the live
 * database no longer says? (cs #450)
 *
 *   node tools/recording/clip-facts-compare.cjs [--clips 2000]          the memory filled from LAST NIGHT'S COPY
 *   node tools/recording/clip-facts-compare.cjs --saved <file> [...]    the memory a running Popty saved to disk
 *
 * The memory is loaded with facts that are hours old, through its own saved-file route, and must bring itself up to
 * date from the live change log exactly as Popty does after a restart. Each sampled clip is then asked of the memory
 * and of the live row, and every difference is printed. The sample leans on what can go wrong: clips changed or
 * deleted since the facts were taken, clips made since, the newest human takes, pod lines and LEGO clips in both
 * target voices (the same words in several voices).
 *
 * LIVE COST, all by index: up to 10 pages of the change log (twice), one read of ids made since, and two reads per 100
 * clips at most (2,000 clips: about 40 small reads), one at a time.
 *
 * STOPS ITSELF (cs #528): starts only on two readings of 1,200 MB free memory a minute apart, and stops for good under
 * 1,000 MB, when the memory log is missing or stale, at the first failed read, and at any read over 3 seconds.
 * Exit 1 on any difference that a change made during the run does not explain; 2 when it stopped or never started;
 * 3 when nothing differed but the run proved little.
 */
'use strict'
require('dotenv').config({ quiet: true })
const fs = require('fs')
const os = require('os')
const path = require('path')
const { createClipFacts, KINDS } = require('../../services/voice-engine/clip-facts.cjs')
const { dbFreeMemory, FLOOR_MB } = require('../../services/shared/db-memory-floor.cjs')
const { openNightlyCopy } = require('../lib/nightly-copy-client.cjs')

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback }
const LIMIT = Math.min(Number(arg('--clips', 2000)) || 2000, 5000)
const LOG_PAGES = 10
const COLS = 'id, voice_id, text, origin'
const valueOf = { voice: (r) => r.voice_id, voiceText: (r) => ({ voice: r.voice_id, text: r.text }), origin: (r) => r.origin || null }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const quiet = { info() {}, warn: (m) => console.warn(m) }
const START_MB = 1200
const SLOWEST_READ_MS = 3000

/** Two readings over a minute apart (the log gains a line a minute), both at START_MB or more, or no run. */
async function roomToStart() {
  for (let i = 0; i < 2; i += 1) {
    if (i) await new Promise((done) => setTimeout(done, 70_000))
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
  let last = Promise.resolve()
  const stop = (why) => {
    state.stopped ||= `STOPPED after ${state.reads} live reads: ${why}`
    throw new Error(state.stopped)
  }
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
    const result = await query.abortSignal(AbortSignal.timeout(SLOWEST_READ_MS))
    const ms = Date.now() - began
    state.slowestMs = Math.max(state.slowestMs, ms)
    if (ms >= SLOWEST_READ_MS) stop(`a read took ${ms} ms, limit ${SLOWEST_READ_MS}`)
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
  return { state, from: (table) => wrap(client.from(table)) }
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

/** Clip ids from the copy by risk; each group is capped so no one kind fills the sample. */
async function sampleFromCopy(copy) {
  const latest = (table, col, cols) => rowsOf(copy.from(table).select(cols).not(col, 'is', null).order('id', { ascending: false }).limit(1000), table)
  const pods = await latest('listening_pod_sentences', 'target_audio_id', 'target_audio_id, known_audio_id')
  const legos = await latest('course_legos', 'target1_audio_id', 'target1_audio_id, target2_audio_id, known_audio_id, presentation_audio_id')
  const human = await rowsOf(copy.from('course_audio').select('id').eq('origin', 'human').order('created_at', { ascending: false }).limit(1000), 'newest human takes')
  return {
    'newest human takes': human.map((r) => r.id),
    'pod lines': pods.flatMap((r) => [r.target_audio_id, r.known_audio_id]),
    'LEGO clips in every voice': legos.flatMap((r) => [r.target1_audio_id, r.target2_audio_id, r.known_audio_id, r.presentation_audio_id]),
  }
}

async function main() {
  await roomToStart()
  const live = guardedLive(require('../../services/supabase-client.cjs').getClient())
  const savedFile = arg('--saved')
  const copy = await openNightlyCopy({ app: 'clip-facts-compare' })
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-facts-'))
  const file = path.join(dir, 'facts.json')
  try {
    const saved = savedFile ? JSON.parse(fs.readFileSync(savedFile, 'utf8')) : null
    const takenAt = saved ? saved.syncedTo : copy.at
    if (Date.now() - new Date(takenAt).getTime() > 18 * 3600_000) { // the memory starts dropping facts at 18 hours
      console.log(`NOT RUN: the facts were taken ${new Date(takenAt).toISOString()}, over 18 hours ago, so most would be asked live.`)
      process.exitCode = 2
      return
    }
    const before = await changesSince(live, takenAt)
    const changed = [...new Set(before.map((r) => String(r.primary_key)))]
    const deleted = new Set(before.filter((r) => r.change_type === 'DELETE').map((r) => String(r.primary_key)))
    const made = await rowsOf(live.from('course_audio').select('id').gte('created_at', new Date(copy.at).toISOString()).order('created_at', { ascending: false }).limit(300), 'clips made since')

    const groups = { 'changed or deleted since': changed, 'made since': made.map((r) => r.id), ...await sampleFromCopy(copy.db) }
    if (saved) groups['remembered by Popty'] = KINDS.flatMap((k) => (saved.facts[k] || []).map(([id]) => id)).sort(() => Math.random() - 0.5)
    const share = Math.ceil(LIMIT / Object.keys(groups).length)
    const groupOf = new Map()
    for (const [name, ids] of Object.entries(groups)) {
      let taken = 0
      for (const id of ids) {
        if (taken >= share || groupOf.size >= LIMIT) break
        if (id && !groupOf.has(id)) { groupOf.set(id, name); taken += 1 }
      }
    }
    const ids = [...groupOf.keys()]

    // What the memory starts with: last night's rows, or what Popty saved.
    let start
    if (saved) {
      start = Object.fromEntries(KINDS.map((k) => [k, new Map((saved.facts[k] || []).map(([id, value]) => [id, value]))]))
      fs.copyFileSync(savedFile, file)
    } else {
      const rows = [...(await clipsByIds(copy.db, ids)).values()]
      start = Object.fromEntries(KINDS.map((k) => [k, new Map(rows.map((r) => [r.id, valueOf[k](r)]))]))
      fs.writeFileSync(file, JSON.stringify({ v: 1, syncedTo: takenAt, facts: Object.fromEntries(KINDS.map((k) => [k, [...start[k]].map(([id, v]) => [id, v, takenAt])])) }))
    }

    const facts = createClipFacts({ file, logger: quiet, maxPages: LOG_PAGES, off: () => false })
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
    const during = new Set((await changesSince(live, takenAt)).map((r) => String(r.primary_key)).filter((id) => !changed.includes(id)))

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
        console.log(`DIFFERENT ${k} ${id} (${groupOf.get(id)}): memory ${JSON.stringify(said)}, live ${JSON.stringify(is)}${during.has(id) ? ' — changed while this ran' : ''}`)
      }
    }
    console.log(`Facts taken ${new Date(takenAt).toISOString()}; ${changed.length} clips changed since, ${deleted.size} of them deleted.`)
    console.table(tally)
    console.log(`${ids.length} clips compared, ${wrong} unexplained differences.`)
    console.log(`${live.state.reads} live reads, slowest ${live.state.slowestMs} ms.`)
    if (copy.failures.length) console.log(`Copy reads that failed, so the sample is short: ${copy.failures.join('; ')}`)
    // A pass must have tested something: facts too old for the memory are asked live, and live against live always agrees.
    const outOfDate = Object.values(tally).reduce((n, t) => n + t.oldFactWasOutOfDate, 0)
    let steady = 0
    let remembered = 0
    for (const id of ids) {
      if (changed.includes(id) || during.has(id)) continue
      for (const k of KINDS) if (start[k].has(id)) { steady += 1; if (!askedLive[k].has(id)) remembered += 1 }
    }
    console.log(`${remembered} of ${steady} unchanged facts were answered from memory; ${outOfDate} clips' old facts had gone out of date and had to be forgotten.`)
    const proved = remembered > steady / 2 && outOfDate > 0
    if (!wrong && !proved) console.log('PROVES LITTLE: the memory was barely used, or nothing it held had changed. Not a pass.')
    process.exitCode = wrong ? 1 : proved ? 0 : 3
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
    await copy.close()
  }
}

module.exports = { roomToStart, guardedLive, clipsByIds, changesSince, valueOf, same }
if (require.main === module) main().catch((e) => { console.error(e.message); process.exitCode = 2 })
