#!/usr/bin/env node
/**
 * booth-list-compare.cjs — READ-ONLY. Does a booth list built with the clip memory (services/voice-engine/
 * clip-facts.cjs) say exactly what the same list says built by reading live? (cs #450, asked for by Kai's Watson)
 *
 *   node tools/recording/booth-list-compare.cjs --voice human_eleri_cym_s [--lines SC07-S003,SC07-S008] [--copy-only]
 *
 * --copy-only reads last night's copy and never live: it compares nothing, and only says which awkward cases this
 * voice's list had last night, so the voices for the live runs can be chosen to cover every case.
 *
 * One voice's whole list is built three times by the booth's own rules (recordist-queue buildQueue), each in its own
 * process so nothing is shared between them:
 *   1. from LAST NIGHT'S COPY, which also fills the memory with last night's facts;
 *   2. from live WITH that memory, which must bring itself up to date from the change log, as after a Popty restart;
 *   3. from live WITHOUT it, as Popty does today.
 * 2 and 3 must agree on every line: recorded or not, card, words, order, and the counts. The fault it looks for first
 * is a line offered again that is already recorded. The awkward cases are counted and compared by name: lines put back
 * to be recorded again, 'Record these first', one recording filling several lines, lines whose state changed since last
 * night (a new take, a relinked clip), clips whose voice name changed, and any --lines asked for. A case that voice
 * does not have today is printed as NONE, never as passed. Relinked slots are counted from the rows the list itself
 * reads, for any voice's clip in them, so a relinked slot need not be one of this voice's own lines.
 *
 * LIVE COST: two full booth builds, one read at a time, up to about 1,000 reads each where the phrase plan is read.
 * That is what Popty itself reads after a restart. One voice a run, on cs #528's word, with nobody recording.
 *
 * Phrase lines are compared one by one in every batch, not only the one being served. A phrase put back to be recorded
 * again carries no mark of its own on the list, so name it with --lines (S1063L02U05).
 * The stops are services/voice-engine/clip-facts-check.cjs's own (free memory, first failed read, a slow read).
 * NOT RUNNABLE AGAINST LIVE YET: builds 2 and 3 need the live login, which only Popty holds. --copy-only works.
 * Exit 0 the lists agree and the memory was really used; 1 they differ; 2 stopped or never started; 3 proved little.
 */
'use strict'
require('dotenv').config({ quiet: true })
const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawnSync } = require('child_process')
const { KINDS } = require('../../services/voice-engine/clip-facts.cjs')
const { roomToStart, guardedLive, clipsByIds, changesSince, valueOf, same } = require('../../services/voice-engine/clip-facts-check.cjs')

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback }
const FACTS_FILE = 'clip-facts-compare.json' // clip-facts names its file by the port, set to 'compare' below
const WRITES = ['insert', 'update', 'upsert', 'delete']

/** The client with writes refused, noting which clips are asked for by id, what came back, and which clip every slot
 *  read (any *_audio_id column) holds. */
function watched(db, ids, rows, slots) {
  const wrap = (q, table) => new Proxy(q, {
    get(t, k) {
      if (WRITES.includes(k)) throw new Error(`booth-list-compare is read-only: ${k} on ${table} refused`)
      if (k === 'then') {
        return (ok, bad) => t.then((r) => {
          for (const row of [].concat((r && r.data) || [])) {
            if (!row.id) continue
            if (table === 'course_audio') rows.set(row.id, { ...rows.get(row.id), ...row })
            for (const col of Object.keys(row)) if (col.endsWith('_audio_id')) slots.set(`${table} ${row.id} ${col}`, row[col])
          }
          return r
        }).then(ok, bad)
      }
      const v = t[k]
      if (typeof v !== 'function') return v
      return (...a) => {
        if (k === 'in' && table === 'course_audio' && a[0] === 'id') for (const id of a[1]) ids.add(id)
        return wrap(v.apply(t, a), table)
      }
    },
  })
  return { from: (table) => wrap(db.from(table), table) }
}

/** One build in its own process: which = copy | memory | live. */
async function build(which, voiceId, dir) {
  const startedAt = Date.now()
  const { buildQueue, resolveRecordist } = require('../../services/voice-engine/recordist-queue.cjs')
  const { asBackgroundWarm } = require('../../services/voice-engine/recordist-queue-cache.cjs')
  const { enableClipFacts } = require('../../services/voice-engine/clip-facts.cjs')
  const copy = which === 'copy' ? await require('../lib/nightly-copy-client.cjs').openNightlyCopy({ app: 'booth-list-compare' }) : null
  const live = copy ? null : guardedLive(require('../../services/supabase-client.cjs').getClient())
  const ids = new Set()
  const rows = new Map()
  const slots = new Map()
  const db = watched(copy ? copy.db : live, ids, rows, slots)
  if (which === 'memory') enableClipFacts(() => db)
  const recordist = await resolveRecordist(db, voiceId)
  if (!recordist) throw new Error(`no booth for voice ${voiceId}`)
  // Unmasked, so a line put back to be recorded again can be told from one never read. The mask only hides that mark.
  // As a background build, so it is not taken for a booth in use (recordist-router's own warm does the same).
  const queue = await asBackgroundWarm(() => buildQueue(db, recordist, { includeRecorded: true, maskRejectedHistory: false }))
  // Some booth code carries on after a failed read, so a list is only used when no read failed.
  if (live && live.state.stopped) throw new Error(live.state.stopped)
  if (copy && copy.failures.length) throw new Error(`the copy could not answer: ${copy.failures.join('; ')}`)
  if (queue.encouragementsUnavailable || (queue.phrases && queue.phrases.unavailable)) throw new Error('the list came back with a part missing')
  // Every phrase line of this reader, whichever batch it is in: the queue itself holds only the batch being served.
  const phraseLines = typeof queue.allPhraseLines === 'function' ? queue.allPhraseLines() : []
  const out = { queue, phraseLines, ids: [...ids], rows: [...rows.values()], slots: [...slots], startedAt }
  if (copy) {
    const seed = [...(await clipsByIds(copy.db, [...ids])).values()]
    out.rows = seed
    out.at = copy.at
    fs.writeFileSync(path.join(dir, FACTS_FILE), JSON.stringify({ v: 1, syncedTo: copy.at, facts: Object.fromEntries(KINDS.map((k) => [k, seed.map((r) => [r.id, valueOf[k](r), copy.at])])) }))
  }
  if (which === 'live') {
    const since = JSON.parse(fs.readFileSync(path.join(dir, 'memory.json'), 'utf8')).startedAt
    out.changedDuring = (await changesSince(live, since)).length
  }
  if (live) out.reads = { count: live.state.reads, slowestMs: live.state.slowestMs }
  fs.writeFileSync(path.join(dir, `${which}.json`), JSON.stringify(out))
}

/** Every line under its id, with the phrase lines outside the served batch after them; two lines alike are kept apart
 *  by their place. */
function byKey({ queue, phraseLines }) {
  const out = new Map()
  for (const l of queue.lines) {
    let key = l.id
    for (let i = 2; out.has(key); i += 1) key = `${l.id} #${i}`
    out.set(key, l)
  }
  for (const l of phraseLines) if (!out.has(l.id)) out.set(l.id, l)
  return out
}
const brief = (l) => (l ? `${l.kind}, ${l.recorded ? 'recorded' : 'to record'}${l.rerecordWanted ? ', wanted again' : ''}, "${l.text}"` : 'not on the list')

/** The awkward cases a list of lines (byKey) holds, as { name: keys }. */
function casesIn(lines, keys, named) {
  const where = (f) => keys.filter((k) => lines.get(k) && f(lines.get(k)))
  return {
    'every line': keys,
    'put back to be recorded again': where((l) => l.rerecordWanted && !l.recorded),
    'Record these first': where((l) => l.kind === 'pinned'),
    'one recording fills several lines': where((l) => l.alsoFills > 0),
    ...Object.fromEntries(named.map((n) => [`asked for: ${n}`, keys.filter((k) => k.includes(n))])),
  }
}

async function main() {
  const voiceId = arg('--voice')
  if (!voiceId) throw new Error('name one voice: --voice <voice id>')
  const named = String(arg('--lines', '')).split(',').filter(Boolean)
  const copyOnly = process.argv.includes('--copy-only')
  if (!copyOnly) await roomToStart()
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'booth-list-'))
  try {
    const got = {}
    for (const which of copyOnly ? ['copy'] : ['copy', 'memory', 'live']) {
      const run = spawnSync(process.execPath, [__filename, '--build', which, voiceId, dir], {
        stdio: 'inherit', env: { ...process.env, POPTY_WORK_STAMP_DIR: dir, PRODUCTION_API_PORT: 'compare', POPTY_CLIP_FACTS: 'on' },
      })
      if (run.status !== 0) throw new Error(`NOT COMPARED: the ${which} build did not finish`)
      got[which] = JSON.parse(fs.readFileSync(path.join(dir, `${which}.json`), 'utf8'))
      if (which === 'copy' && Date.now() - got.copy.at > 36 * 3600_000) throw new Error('NOT RUN: the nightly copy is over 36 hours old, so last night\'s is missing')
    }
    if (copyOnly) {
      const lines = byKey(got.copy)
      console.log(`${voiceId} in the copy of ${new Date(got.copy.at).toISOString()}. NOTHING COMPARED, live not read.`)
      for (const [name, list] of Object.entries(casesIn(lines, [...lines.keys()], named))) {
        console.log(`  ${name}: ${list.length || 'NONE'}`)
        if (name.startsWith('asked for')) for (const k of list) console.log(`    ${k}: ${brief(lines.get(k))}`)
      }
      return
    }
    const [was, mem, now] = ['copy', 'memory', 'live'].map((w) => byKey(got[w]))
    const keys = [...new Set([...now.keys(), ...mem.keys()])]
    const differs = (k) => !same(mem.get(k), now.get(k))
    const cases = {
      ...casesIn(now, keys, named),
      'state changed since last night': keys.filter((k) => !same(was.get(k), now.get(k))),
    }
    console.log(`${voiceId}: ${now.size} lines read live, ${mem.size} with the memory.`)
    for (const [name, list] of Object.entries(cases)) {
      console.log(`  ${name}: ${list.length ? `${list.length} lines, ${list.filter(differs).length} different` : 'NONE on this voice today, so not tested'}`)
      if (name.startsWith('asked for')) for (const k of list) console.log(`    ${k}: live ${brief(now.get(k))} | memory ${brief(mem.get(k))}`)
    }
    const bad = keys.filter(differs)
    for (const k of bad) console.log(`DIFFERENT ${k}: live ${brief(now.get(k))} | memory ${brief(mem.get(k))}`)
    const again = bad.filter((k) => now.get(k) && now.get(k).recorded && mem.get(k) && !mem.get(k).recorded)
    if (again.length) console.log(`${again.length} of these would be OFFERED AGAIN although already recorded.`)
    // Everything else the list says: counts, order, tally, phrase batches.
    const rest = Object.keys({ ...got.live.queue, ...got.memory.queue }).filter((f) => f !== 'lines' && !same(got.memory.queue[f], got.live.queue[f]))
    for (const f of rest) console.log(`DIFFERENT ${f}: live ${JSON.stringify(got.live.queue[f]).slice(0, 300)} | memory ${JSON.stringify(got.memory.queue[f]).slice(0, 300)}`)
    const order = !same([...mem.keys()], [...now.keys()])
    if (order) console.log('DIFFERENT order of lines.')

    // Was the memory used, and had anything it held gone out of date?
    const seed = new Map(got.copy.rows.map((r) => [r.id, r]))
    const stale = got.live.rows.filter((r) => seed.has(r.id) && ['voice_id', 'text', 'origin'].some((c) => c in r && !same(r[c], seed.get(r.id)[c])))
    const renamed = stale.filter((r) => 'voice_id' in r && r.voice_id !== seed.get(r.id).voice_id)
    console.log(`Clips asked for by id: ${got.live.ids.length} without the memory, ${got.memory.ids.length} with it. Of last night's facts, ${stale.length} had gone out of date${stale.length ? '' : ' (so forgetting was not tested here)'}; clips whose voice name changed: ${renamed.length || 'NONE, so not tested'}.`)
    // A slot that held one clip last night and holds another now. An empty slot newly filled, or one emptied, is not one.
    const held = new Map(got.copy.slots)
    const relinked = got.live.slots.filter(([slot, clip]) => clip && held.get(slot) && held.get(slot) !== clip)
    console.log(`Slots relinked from one clip to another since last night: ${relinked.length || 'NONE, so not tested'} (of ${got.live.slots.length} slots this list read live).`)
    for (const [slot, clip] of relinked.slice(0, 20)) console.log(`    ${slot}: ${held.get(slot)} -> ${clip}`)
    console.log(`Live reads: ${got.memory.reads.count} with the memory, ${got.live.reads.count} without; slowest ${Math.max(got.memory.reads.slowestMs, got.live.reads.slowestMs)} ms. Clips changed by anyone while this ran: ${got.live.changedDuring}.`)
    if (bad.length || rest.length || order) {
      console.log('NOT THE SAME. If somebody was recording in between, run it again when nobody is; it is not a pass.')
      process.exitCode = 1
    } else if (!now.size || got.memory.ids.length > got.live.ids.length / 2) {
      console.log('PROVES LITTLE: the memory was barely used. Not a pass.')
      process.exitCode = 3
    } else console.log('THE SAME: every line, count and order.')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

const child = process.argv[2] === '--build'
;(child ? build(...process.argv.slice(3, 6)) : main())
  // A child leaves at once: the booth code keeps timers and the copy keeps a connection.
  .then(() => { if (child) process.exit(0) }, (e) => { console.error(e.message); process.exit(2) })
