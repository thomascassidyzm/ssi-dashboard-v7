#!/usr/bin/env node
/**
 * clip-facts-compare.cjs — READ-ONLY. Does services/voice-engine/clip-facts.cjs ever answer with something the live
 * database no longer says? (cs #450)
 *
 *   node tools/recording/clip-facts-compare.cjs [--clips 2000]          the memory filled from LAST NIGHT'S COPY
 *   node tools/recording/clip-facts-compare.cjs --saved <file> [...]    the memory a running Popty saved to disk
 *   node tools/recording/clip-facts-compare.cjs --stop                  end the check under way, whoever started it
 *
 * TO STOP IT: --stop at once, or Ctrl-C / kill this tool, and Popty stops within about 12 seconds.
 *
 * A memory is loaded with facts that are hours old, through its own saved-file route, and must bring itself up to date
 * from the live change log exactly as Popty does after a restart. Each sampled clip is then asked of the memory and of
 * the live row, and every difference is printed. The sample leans on what can go wrong: clips changed or deleted since
 * the facts were taken, clips made since, the newest human takes, pod lines and LEGO clips in both target voices.
 *
 * THIS TOOL NEVER TOUCHES LIVE. It reads the copy and asks Popty (/api/admin/clip-facts-check) for the live half,
 * because only Popty holds the live login and Popty's user cannot open the copy. The stops on memory, failed and slow
 * reads are Popty's: services/voice-engine/clip-facts-check.cjs.
 *
 * LIVE COST, all by index: up to 10 pages of the change log (three times), one read of ids made since, and two reads
 * per 100 clips at most (2,000 clips: about 40 small reads), one at a time.
 *
 * Exit 0 passed; 1 on any difference that a change made during the run does not explain; 2 when it stopped or never
 * started; 3 when nothing differed but the run proved little.
 */
'use strict'
const fs = require('fs')
const { KINDS } = require('../../services/voice-engine/clip-facts.cjs')
const { clipsByIds, rowsOf, valueOf } = require('../../services/voice-engine/clip-facts-check.cjs')
const { openNightlyCopy } = require('../lib/nightly-copy-client.cjs')

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback }
const LIMIT = Math.min(Number(arg('--clips', 2000)) || 2000, 5000)
const POPTY = 'http://localhost:3470/api/admin/clip-facts-check'
const GIVE_UP_MS = 15 * 60_000

async function popty(url, body) {
  const res = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined)
  const out = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`NOT PROVED: Popty answered ${res.status}: ${out.error || 'no reason given'}`)
  return out
}
/** Ask Popty every second until the check leaves `state`. */
async function after(url, state) {
  const until = Date.now() + GIVE_UP_MS
  while (Date.now() < until) {
    const got = await popty(url)
    if (got.state !== state) return got
    await new Promise((done) => setTimeout(done, 1000))
  }
  throw new Error(`NOT PROVED: Popty was still ${state} after ${GIVE_UP_MS / 60_000} minutes`)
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
  if (process.argv.includes('--stop')) {
    console.log((await popty(`${POPTY}/stop`, {})).stopped ? 'Stopped.' : 'No check was running.')
    return
  }
  const savedFile = arg('--saved')
  const saved = savedFile ? JSON.parse(fs.readFileSync(savedFile, 'utf8')) : null
  const copy = await openNightlyCopy({ app: 'clip-facts-compare' }) // refuses a copy over 36 hours old
  let alive
  try {
    const fromCopy = await sampleFromCopy(copy.db) // before the live half, so Popty is not kept waiting
    const { runId } = await popty(POPTY, { takenAt: saved ? saved.syncedTo : copy.at, copyAt: copy.at })
    const url = `${POPTY}/${runId}`
    alive = setInterval(() => popty(url).catch(() => {}), 2000) // Popty stops the check when nobody asks after it
    let got = await after(url, 'starting')
    if (got.state === 'needs-facts') {
      const all = { 'changed or deleted since': got.changed, 'made since': got.made, ...fromCopy }
      if (saved) all['remembered by Popty'] = KINDS.flatMap((k) => (saved.facts[k] || []).map(([id]) => id)).sort(() => Math.random() - 0.5)
      const share = Math.ceil(LIMIT / Object.keys(all).length)
      const taken = new Set()
      const groups = {}
      for (const [name, ids] of Object.entries(all)) {
        groups[name] = []
        for (const id of ids) {
          if (groups[name].length >= share || taken.size >= LIMIT) break
          if (id && !taken.has(id)) { taken.add(id); groups[name].push(id) }
        }
      }
      // What the memory starts with: last night's rows, or what Popty saved.
      const rows = saved ? [] : [...(await clipsByIds(copy.db, [...taken])).values()]
      const facts = Object.fromEntries(KINDS.map((k) => [k, saved
        ? (saved.facts[k] || []).filter(([id]) => taken.has(id)).map(([id, value]) => [id, value])
        : rows.map((r) => [r.id, valueOf[k](r)])]))
      await popty(url, { groups, facts })
      got = await after(url, 'comparing')
    }
    for (const line of got.log) console.log(line)
    if (copy.failures.length) console.log(`Copy reads that failed, so the sample is short: ${copy.failures.join('; ')}`)
    process.exitCode = got.exitCode ?? 2
  } finally {
    clearInterval(alive)
    await copy.close()
  }
}

main().catch((e) => { console.error(e.message); process.exitCode = 2 })
