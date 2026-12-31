#!/usr/bin/env node
/**
 * clip-facts-replay.cjs — READ-ONLY, NIGHTLY COPY ONLY, never live. Shows two cases the live comparison meets only if
 * one happened since last night (cs #450): a clip whose VOICE NAME changed, and a slot RELINKED to another clip.
 *
 *   node tools/recording/clip-facts-replay.cjs [--cases 20]
 *
 * It finds real ones in the copy's change log, newest first, and starts services/voice-engine/clip-facts.cjs as it
 * stood just before the earliest of them: holding each renamed clip under its OLD voice, and each relinked slot's OLD
 * clip. The memory must catch up from the change log and answer what the clip's own row says now.
 *   Renamed: the old voice it was given is wrong, so a pass means the change was noticed.
 *   Relinked: which clip a slot holds is never remembered (list builds read it live), so this asks for the clip the
 *   slot holds now and checks that the replaced clip's voice does not come back in its place.
 *
 * Exit 0 both kinds found and right; 1 a wrong answer; 2 could not run; 3 one kind not found, so not shown.
 */
'use strict'
const fs = require('fs')
const os = require('os')
const path = require('path')
const { createClipFacts, KINDS } = require('../../services/voice-engine/clip-facts.cjs')
const { openNightlyCopy } = require('../lib/nightly-copy-client.cjs')
const { clipsByIds, valueOf, same } = require('../../services/voice-engine/clip-facts-check.cjs')

const i = process.argv.indexOf('--cases')
const CASES = Math.min(Number(i > 0 && process.argv[i + 1]) || 20, 200)
const SEARCH_PAGES = 100
const SLOTS = {
  listening_pod_sentences: ['target_audio_id', 'known_audio_id'],
  course_legos: ['known_audio_id', 'target1_audio_id', 'target2_audio_id', 'presentation_audio_id'],
  course_practice_phrases: ['known_audio_id', 'target1_audio_id', 'target2_audio_id'],
}

async function rowsOf(read, what) {
  const { data, error } = await read
  if (error) throw new Error(`${what}: ${error.message}`)
  return data || []
}

/** The newest logged updates to a table, a page at a time, handed to `take` until it answers true. */
async function newestUpdates(db, table, take) {
  for (let page = 0; page < SEARCH_PAGES; page += 1) {
    const rows = await rowsOf(db.from('content_audit_log').select('id, primary_key, changed_at, old_row')
      .eq('table_name', table).eq('change_type', 'UPDATE')
      .order('changed_at', { ascending: false }).order('id', { ascending: false }).range(page * 1000, page * 1000 + 999), `${table} changes`)
    if (await take(rows) || rows.length < 1000) return
  }
}

async function renamedClips(db) {
  const found = new Map()
  await newestUpdates(db, 'course_audio', async (rows) => {
    const now = await clipsByIds(db, [...new Set(rows.map((r) => String(r.primary_key)))])
    for (const r of rows) {
      const id = String(r.primary_key)
      const clip = now.get(id)
      if (!clip || found.has(id) || found.size >= CASES || r.old_row.voice_id === clip.voice_id) continue
      found.set(id, { kind: 'renamed', at: r.changed_at, ask: id, hold: r.old_row, holdId: id, was: r.old_row.voice_id })
    }
    return found.size >= CASES
  })
  return [...found.values()]
}

async function relinkedSlots(db, table) {
  const cols = SLOTS[table]
  const found = new Map()
  await newestUpdates(db, table, async (rows) => {
    const ids = [...new Set(rows.map((r) => String(r.primary_key)))]
    const now = new Map()
    for (let n = 0; n < ids.length; n += 100) {
      for (const s of await rowsOf(db.from(table).select(['id', ...cols].join(', ')).in('id', ids.slice(n, n + 100)), table)) now.set(String(s.id), s)
    }
    for (const r of rows) {
      const slot = now.get(String(r.primary_key))
      for (const col of slot ? cols : []) {
        const key = `${slot.id} ${col}`
        const was = r.old_row[col]
        if (!was || !slot[col] || was === slot[col] || found.has(key) || found.size >= CASES) continue
        found.set(key, { kind: 'relinked', at: r.changed_at, ask: slot[col], holdId: was, slot: `${table} ${key}` })
      }
    }
    return found.size >= CASES
  })
  const cases = [...found.values()]
  const old = await clipsByIds(db, [...new Set(cases.map((c) => c.holdId))])
  for (const c of cases) { c.hold = old.get(c.holdId) || null; c.was = c.hold && c.hold.voice_id }
  return cases
}

async function main() {
  const copy = await openNightlyCopy({ app: 'clip-facts-replay' })
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clip-facts-replay-'))
  try {
    const cases = await renamedClips(copy.db)
    for (const table of Object.keys(SLOTS)) cases.push(...await relinkedSlots(copy.db, table))
    if (!cases.length) { console.log('NOT SHOWN: no renamed clip or relinked slot in the part of the change log searched.'); process.exitCode = 3; return }

    const since = Math.min(...cases.map((c) => new Date(c.at).getTime())) - 1000
    const clock = since + 60_000
    const file = path.join(dir, 'facts.json')
    const hold = new Map()
    for (const c of cases) if (c.hold && c.kind === 'relinked') hold.set(c.holdId, c.hold)
    for (const c of cases) if (c.kind === 'renamed') hold.set(c.holdId, c.hold) // the old voice wins: that is the case
    fs.writeFileSync(file, JSON.stringify({ v: 1, syncedTo: since, facts: Object.fromEntries(KINDS.map((k) => [k, [...hold].map(([id, r]) => [id, valueOf[k](r), since])])) }))

    const warnings = []
    const facts = createClipFacts({ now: () => clock, file, maxPages: 1000, off: () => false, logger: { info() {}, warn: (m) => warnings.push(m) } })
    facts.enable(() => copy.db)
    const ids = [...new Set(cases.map((c) => c.ask))]
    const answers = {}
    for (const k of KINDS) {
      answers[k] = await facts.byId(k, copy.db, ids, async (db, missing) => new Map([...await clipsByIds(db, missing)].map(([id, r]) => [id, valueOf[k](r)])))
    }
    // A log the memory could not read sends it to the row itself, which is right in Popty but shows nothing here.
    if (warnings.length || copy.failures.length) throw new Error(`COULD NOT RUN: ${[...warnings, ...copy.failures].join('; ')}`)

    const truth = await clipsByIds(copy.db, ids)
    const tally = { renamed: { cases: 0, right: 0, wrong: 0 }, relinked: { cases: 0, right: 0, wrong: 0 } }
    for (const c of cases) {
      const row = truth.get(c.ask)
      const bad = KINDS.filter((k) => !same(answers[k].get(c.ask), row ? valueOf[k](row) : undefined))
      tally[c.kind].cases += 1
      tally[c.kind][bad.length ? 'wrong' : 'right'] += 1
      console.log(`${bad.length ? `WRONG (${bad.join(', ')})` : 'right'} ${c.kind} ${c.slot || c.ask} at ${c.at}: voice was ${c.was}, row says ${row ? row.voice_id : 'no such clip'}, memory says ${answers.voice.get(c.ask)}`)
    }
    console.log(`Copy taken ${new Date(copy.at).toISOString()}; memory started as at ${new Date(since).toISOString()}.`)
    console.table(tally)
    const missing = Object.keys(tally).filter((k) => !tally[k].cases)
    if (missing.length) console.log(`NOT SHOWN: no ${missing.join(' or ')} case found. Not a pass for that case.`)
    process.exitCode = cases.length && (tally.renamed.wrong || tally.relinked.wrong) ? 1 : missing.length ? 3 : 0
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
    await copy.close()
  }
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exitCode = 2 })
