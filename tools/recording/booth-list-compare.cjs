#!/usr/bin/env node
/**
 * booth-list-compare.cjs — READ-ONLY. Does a booth list built with the clip memory (services/voice-engine/
 * clip-facts.cjs) say exactly what the same list says built by reading live? (cs #450, asked for by Kai's Watson)
 *
 *   node tools/recording/booth-list-compare.cjs --voice human_eleri_cym_s [--lines SC07-S003,SC07-S008] [--copy-only]
 *   node tools/recording/booth-list-compare.cjs --stop        end the check under way, whoever started it
 *
 * --copy-only reads last night's copy and never live: it compares nothing, and only says which awkward cases this
 * voice's list had last night, so the voices for the live runs can be chosen to cover every case.
 *
 * TO STOP IT: --stop at once if anyone starts recording, or Ctrl-C / kill this tool, and Popty stops within about 12
 * seconds. Popty also stops it by itself when anyone saves a take, and will not start within 10 minutes of one.
 *
 * One voice's whole list is built three times by the booth's own rules (recordist-queue buildQueue), each in its own
 * process so nothing is shared between them, nor with Popty's own lists (services/voice-engine/booth-list-check.cjs):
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
 * THIS TOOL NEVER TOUCHES LIVE. It builds 1 from the copy and asks Popty (/api/admin/booth-list-check) for 2 and 3,
 * because only Popty holds the live login and Popty's user cannot open the copy. Run it from the code Popty is serving.
 * Exit 0 the lists agree and the memory was really used; 1 they differ; 2 stopped or never started; 3 proved little.
 */
'use strict'
require('dotenv').config({ quiet: true })
const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawnSync } = require('child_process')
const { same } = require('../../services/voice-engine/clip-facts-check.cjs')
const { FACTS_FILE, buildEnv } = require('../../services/voice-engine/booth-list-check.cjs')

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback }
const BUILDER = path.join(__dirname, '../../services/voice-engine/booth-list-check.cjs')
const POPTY = 'http://localhost:3470/api/admin/booth-list-check'
const GIVE_UP_MS = 20 * 60_000

async function popty(url, init) {
  const res = await fetch(url, init)
  const out = await res.json().catch(() => null)
  if (!res.ok || !out) throw new Error(`NOT COMPARED: Popty answered ${res.status}: ${(out && out.error) || 'no reason given'}`)
  return out
}

/** The two live lists, built by Popty with last night's facts from `dir`. */
async function fromPopty(voiceId, dir) {
  const { runId } = await popty(`${POPTY}?voice=${encodeURIComponent(voiceId)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: fs.readFileSync(path.join(dir, FACTS_FILE)),
  })
  const until = Date.now() + GIVE_UP_MS
  let state = ''
  while (state !== 'done') {
    const got = await popty(`${POPTY}/${runId}`)
    if (got.state !== state) console.log(`Popty: ${got.state}`)
    state = got.state
    if (state === 'done' && !got.ok) throw new Error(`NOT COMPARED: ${got.log.join(' ')}`)
    if (Date.now() > until) throw new Error(`NOT COMPARED: Popty was still ${state} after ${GIVE_UP_MS / 60_000} minutes`)
    if (state !== 'done') await new Promise((next) => setTimeout(next, 1000)) // Popty stops when nobody asks after it
  }
  const plain = { headers: { 'Accept-Encoding': 'identity' } } // spares Popty the work of compressing them
  return { memory: await popty(`${POPTY}/${runId}/memory`, plain), live: await popty(`${POPTY}/${runId}/live`, plain) }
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
  if (process.argv.includes('--stop')) {
    console.log((await popty(`${POPTY}/stop`, { method: 'POST' })).stopped ? 'Stopped.' : 'No check was running.')
    return
  }
  const voiceId = arg('--voice')
  if (!voiceId) throw new Error('name one voice: --voice <voice id>')
  const named = String(arg('--lines', '')).split(',').filter(Boolean)
  const copyOnly = process.argv.includes('--copy-only')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'booth-list-'))
  try {
    const run = spawnSync(process.execPath, [BUILDER, '--build', 'copy', voiceId, dir], { stdio: 'inherit', env: buildEnv(dir) })
    if (run.status !== 0) throw new Error('NOT COMPARED: the copy build did not finish')
    const got = { copy: JSON.parse(fs.readFileSync(path.join(dir, 'copy.json'), 'utf8')) }
    if (Date.now() - got.copy.at > 36 * 3600_000) throw new Error('NOT RUN: the nightly copy is over 36 hours old, so last night\'s is missing')
    if (copyOnly) {
      const lines = byKey(got.copy)
      console.log(`${voiceId} in the copy of ${new Date(got.copy.at).toISOString()}. NOTHING COMPARED, live not read.`)
      console.log(`  This build: ${got.copy.asked} reads, ${Math.round(got.copy.ms / 1000)} s, ${got.copy.peakMB} MB at most, ${got.copy.ids.length} clips asked for by id; facts to send Popty ${(fs.statSync(path.join(dir, FACTS_FILE)).size / 1e6).toFixed(1)} MB.`)
      for (const [name, list] of Object.entries(casesIn(lines, [...lines.keys()], named))) {
        console.log(`  ${name}: ${list.length || 'NONE'}`)
        if (name.startsWith('asked for')) for (const k of list) console.log(`    ${k}: ${brief(lines.get(k))}`)
      }
      return
    }
    Object.assign(got, await fromPopty(voiceId, dir))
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
    console.log(`Time: ${Math.round(got.memory.ms / 1000)} s with the memory, ${Math.round(got.live.ms / 1000)} s without; most memory held by a build ${Math.max(got.memory.peakMB, got.live.peakMB)} MB, none of it in Popty's own process.`)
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

main().catch((e) => { console.error(e.message); process.exitCode = 2 })
