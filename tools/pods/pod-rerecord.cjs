#!/usr/bin/env node
'use strict'
/**
 * pod-rerecord.cjs — re-record a whole pod in the language's picked voices, ONE take per turn, and cut every
 * Drill clip from those same takes. The one-button Popty process Tom asked for once Italian proved it
 * (r-2026-09-30-pods-record-one-take-per-turn: "build the process so it is a one-button thing in Popty");
 * first run on German Pod 1 in Nico + Viktoria (r-2026-10-08-german-pods-drill-cuts-from-nico, job #216).
 *
 * Italian (#938) did this by hand with Whisper word timings and a dynamic-programming re-search for hard turns.
 * Since #643 the render route stores Cartesia's own word timings on every clip, so the cut needs no
 * transcription: tools/pods/drill-cuts.cjs anchors each cut on those timings (the #181 rule).
 *
 * STAGES, each writing its state into one evidence directory (out of the repo), each re-runnable:
 *   snapshot   the pod's rows + speakers cast as they stand (the switch plan's before-state)
 *   render     one take per turn through POST /api/audio/render — dry run unless --go. Library first, spend
 *              guard, one render, no retries; a refusal is recorded as the answer and never re-asked.
 *   cut        every multi-sentence take cut into its sentences (drill-cuts.cjs) + seam/edge measurement
 *   publish    each cut into S3 + a course_audio row (word timings re-based onto the piece) — dry unless --go.
 *              Library first on the dedup key: an existing clip with these words in this voice is reused.
 *   plan       the switch plan for tools/pods/switch-pod-clip-pointers.cjs (whole-turn takes, per-sentence clips,
 *              Drill fusion clips, speakers cast). Writes nothing to the pod: going live is that tool's --apply.
 *   page       a phone listen page (every turn's take, then its Drill cuts) into --out=<dir>
 *
 *   node tools/pods/pod-rerecord.cjs <course> <stage> [--pod=pod-1] [--job=#216] [--go] [--gender=Staff:f] [--out=dir]
 *
 * A language with no full stops (Thai) takes its sentences from joins.json in the evidence directory: sentence-joins.cjs.
 * `plan --clips-today=<file>` (the live pod's lines, saved) lists every line that has several sentence clips today and
 * would come out whole: a wording save empties them on the copy, so the copy alone cannot show the loss.
 *
 * What it refuses: a drafted target line (never render unread text); a speaker it cannot place as m/f; a
 * language with no pod_voice_picks entry for either gender; a cut plan whose timed words are not the turn's
 * words. Refusals are listed, never skipped silently.
 *
 * WHAT GOES LIVE AND WHAT DOES NOT. Only fields a learner's slots do not hang on: the per-row unit count
 * (sentence_audio_ids length) is preserved exactly — a split row is re-pointed onto the same number of new
 * sentence clips, an unsplit row stays unsplit — so learner progress is untouched (switch-pod-clip-pointers.cjs
 * enforces it again). The English known side is not touched. On a HELD copy only, `plan --whole-if-unmatched` may
 * empty both sides' sentence clips on a line that cannot be split alike in both languages, so it plays whole.
 */
const fs = require('fs')
const path = require('path')
const { execFile } = require('child_process')
const { promisify } = require('util')
const { randomUUID } = require('crypto')
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true })
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env.psql'), quiet: true })
const { evidencePath } = require('../lib/evidence-path.cjs')
const cuts = require('./drill-cuts.cjs')
const { loadJoins, clipCounts, wentWhole } = require('./sentence-joins.cjs')
const { startGuard, recordRun, report } = require('./held-run.cjs')
const { normalizeForAudio, normalizeForDb } = require('../../services/shared/text-normalize.cjs')
const { canonicalLanguage, canonicalVoiceId } = require('../../services/shared/clip-identity.cjs')

const execFileP = promisify(execFile)
const SPLICER = path.join(__dirname, 'splice.py')
const POPTY = process.env.POPTY_URL || 'http://localhost:3470'

const argv = process.argv.slice(2)
const flag = (name, dflt) => { const a = argv.find((x) => x === `--${name}` || x.startsWith(`--${name}=`)); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : dflt }
const [COURSE, STAGE] = argv.filter((a) => !a.startsWith('--'))
const POD_ID = `${COURSE}:${flag('pod', 'pod-1')}`
const JOB = String(flag('job', ''))
const GO = flag('go', false) === true
const HELD_ONLY = flag('held-only', false) === true // how Popty's route runs snapshot and publish: held-run.cjs
const LANG = String(COURSE || '').split('_for_')[0]
const DIR = path.dirname(evidencePath(`tools/pods/rerecord/${String(POD_ID).replace(/[:]/g, '_')}/x`))
const st = (f) => path.join(DIR, f)
const readJ = (f, d) => (fs.existsSync(st(f)) ? JSON.parse(fs.readFileSync(st(f), 'utf8')) : d)
const writeJ = (f, v) => fs.writeFileSync(st(f), JSON.stringify(v, null, 1))

const cleanSpeaker = (s) => String(s || '').replace(/\s*\([^)]*\)\s*/g, '').trim()

/** Pure: m/f for every speaker — its own gender, else the gender of whoever shares its current target voice. */
function speakerGenders (speakers) {
  const byVoice = {}
  for (const v of Object.values(speakers)) if (v.gender && v.target) byVoice[v.target.voice_id] = v.gender
  const out = {}
  for (const [name, v] of Object.entries(speakers)) out[name] = v.gender || (v.target && byVoice[v.target.voice_id]) || null
  return out
}

/**
 * Pure: --gender=Interlocutor:f,Staff:f as {Interlocutor: 'f', Staff: 'f'}. For a speaker whose SAVED cast gives the
 * wrong sex or none (Dutch and Swedish Interlocutor + Staff are heard as a woman but saved on the man's voice, cs #149).
 * It is an input to render and plan, never an edit of speakers-before.json: the switch plan's `before` must stay what
 * the database holds, or switch-pod-clip-pointers.cjs refuses it as drifted. Give snapshot, render and plan the same value.
 */
function parseGenders (arg, speakers) {
  if (arg === undefined) return {}
  const out = {}
  for (const part of String(arg).split(',')) {
    const at = part.lastIndexOf(':'); const name = part.slice(0, at).trim(); const sex = part.slice(at + 1).trim()
    if (at < 1 || !['m', 'f'].includes(sex)) throw new Error(`--gender: "${part}" is not Speaker:m or Speaker:f`)
    if (!Object.hasOwn(speakers, name)) throw new Error(`--gender: no speaker "${name}" in this pod's cast`)
    if (Object.hasOwn(out, name)) throw new Error(`--gender: "${name}" is named twice`)
    out[name] = sex
  }
  return out
}

/** Pure: the cast's genders with the named ones replaced. Applied AFTER speakerGenders, so nobody else inherits them. */
const gendersWith = (speakers, override = {}) => ({ ...speakerGenders(speakers), ...override })

/** Pure: the speakers cast after the re-record — every target voice moved to the picked voice for its gender. */
function recastSpeakers (speakers, picks, locale, override = {}) {
  const g = gendersWith(speakers, override)
  const out = JSON.parse(JSON.stringify(speakers))
  for (const [name, v] of Object.entries(out)) {
    const p = picks[g[name]]
    if (!p) throw new Error(`speaker ${name}: no gender or no pick for "${g[name]}"`)
    v.gender = g[name]
    v.target = { name: p.name, locale, provider: p.provider, voice_id: p.voice_id }
  }
  return out
}

// ── The Drill fusion groups, as the player builds them (ssi-learning-app packages/core/src/pods/fusionDrill.ts
// partitionUnits + glueLeadingInterjection). Copied, not imported: two repos share a database, not a module graph.
const SENTENCE_PUNCT = /[.!?…。！？؟]/
const fineUnits = (fine) => (Array.isArray(fine) ? fine : []).filter((u) => u && (u.kind === undefined || u.kind === 'atom' || u.kind === 'passthrough') && u.target_surface)
function partitionUnits (text, units) {
  const lower = String(text || '').toLowerCase(); const groups = [[]]; let cursor = 0
  units.forEach((u, i) => {
    const s = String(u.target_surface || '').toLowerCase(); const idx = s ? lower.indexOf(s, cursor) : -1
    if (i > 0 && idx !== -1 && SENTENCE_PUNCT.test(text.slice(cursor, idx))) groups.push([])
    groups[groups.length - 1].push(i)
    if (idx !== -1) cursor = idx + s.length
  })
  return groups.filter((g) => g.length)
}
const glueLeadingInterjection = (groups, units) => (groups.length >= 2 && groups[0].length === 1 && String(units[groups[0][0]].target_surface || '').trim().split(/\s+/).filter(Boolean).length <= 1
  ? [[...groups[0], ...groups[1]], ...groups.slice(2)] : groups)

/**
 * Pure: the new takeg_audio_ids for a row, or undefined to leave the row's alone.
 * A group covering the whole turn takes the whole-turn take; a one-sentence group takes that sentence's cut; a
 * group joining SOME of a turn's sentences gets null (the player then drills those sentences one by one, each
 * with its own English — #938's rule). An array the player ignores (length ≠ its group count) is left as it is.
 */
function newTakeg (row, sentenceCount, takeId, sentenceClip) {
  if (!Array.isArray(row.takeg_audio_ids) || !row.takeg_audio_ids.length) return undefined
  const units = fineUnits(row.atom_map_fine)
  if (!units.length) return undefined
  const glued = glueLeadingInterjection(partitionUnits(row.target_text, units), units)
  if (glued.length !== row.takeg_audio_ids.length) return undefined
  // unit → sentence index, by the same cursor walk
  const text = row.target_text; const lower = text.toLowerCase()
  const sents = cuts.sentencesOf(text); const starts = []; { let c = 0; for (const s of sents) { const i = text.indexOf(s, c); starts.push(i); c = i + s.length } }
  const sentOf = (pos) => { let k = 0; starts.forEach((s, i) => { if (pos >= s) k = i }); return k }
  const unitSent = []; { let cur = 0; for (const u of units) { const idx = lower.indexOf(u.target_surface.toLowerCase(), cur); unitSent.push(idx === -1 ? -1 : sentOf(idx)); if (idx !== -1) cur = idx + u.target_surface.length } }
  return glued.map((g) => {
    const ss = g.map((i) => unitSent[i]).filter((x) => x >= 0)
    if (!ss.length) return null
    const a = Math.min(...ss), b = Math.max(...ss)
    if (a === 0 && b === sentenceCount - 1) return takeId
    if (a === b) return sentenceClip(a)
    return null
  })
}

/**
 * Pure: one row's switch, or {left: why}. NO OLD-VOICE CLIP SURVIVES A SWITCHED ROW (cs #149, 2026-12-29): the whole
 * line moves to the new take, so an array this step cannot refill from that take is emptied, never left pointing at
 * the retired voice; the player then drills from the sentence clips or plays the whole line.
 * `attachSplits` (a HELD copy only) also gives a several-sentence row its sentence clips when it has none or another
 * number, e.g. after a wording edit emptied them. That changes the unit count learner progress is filed under, so it
 * is opt-in, and switch-pod-clip-pointers.cjs refuses it on any pod that is not held.
 * `wholeIfUnmatched` (a HELD copy only): a line whose two languages would not end with the same number of sentence
 * clips, or whose cut was refused (`sentences` null), moves to the new take and has its sentence clips emptied on BOTH
 * sides, so it plays whole; splice-sentence-clips.cjs may later cut both sides together.
 * `emptyTakeg` empties takeg_audio_ids and never refills it (cs #149: the player downloads that column, never plays it).
 */
function rowSwitch (r, sentences, takeId, sentenceClip, { attachSplits = false, wholeIfUnmatched = false, emptyTakeg = false } = {}) {
  for (const k of ['target_audio_id', 'sentence_audio_ids', 'takeg_audio_ids', 'atom_map_fine', ...(wholeIfUnmatched ? ['sentence_known_audio_ids'] : [])]) {
    if (!(k in r)) throw new Error(`rows-before.json has no ${k}: run the snapshot stage first`)
  }
  if (!sentences && !wholeIfUnmatched) return { left: 'cut refused' }
  const n = sentences ? sentences.length : 0
  const before = { target_audio_id: r.target_audio_id }; const after = { target_audio_id: takeId }
  const old = (r.sentence_audio_ids || []).filter(Boolean).length
  const known = (r.sentence_known_audio_ids || []).filter(Boolean).length
  const matched = n >= 2 && known === n && (old === n || attachSplits) && sentences.every((_, i) => sentenceClip(i))
  // One sentence by the text but several clips (Thai) stays a decision: it falls through to `left` below.
  const whole = wholeIfUnmatched && !matched && !(n === 1 && old >= 2)
  if (whole) {
    for (const k of ['sentence_audio_ids', 'sentence_known_audio_ids']) {
      if ((r[k] || []).length) { before[k] = r[k]; after[k] = null }
    }
  } else if (old >= 2 || (attachSplits && n >= 2)) {
    // Thai has no . ! ? so its lines read as ONE sentence here: flattening their clips is a decision, never a default.
    if (n < 2) return { left: `has ${old} sentence clips but the text reads as one sentence` }
    const ids = sentences.map((_, i) => sentenceClip(i))
    if (ids.some((x) => !x)) return { left: 'sentence clips incomplete' }
    if (n !== old && !attachSplits) return { left: `has ${old} sentence clips but the text has ${n} sentences` }
    before.sentence_audio_ids = r.sentence_audio_ids; after.sentence_audio_ids = ids
  } else if (old) {
    before.sentence_audio_ids = r.sentence_audio_ids; after.sentence_audio_ids = null
  }
  let tg = emptyTakeg || whole ? undefined : newTakeg(r, n, takeId, sentenceClip)
  if (tg === undefined && (r.takeg_audio_ids || []).some(Boolean)) tg = null
  if (tg !== undefined) {
    before.takeg_audio_ids = r.takeg_audio_ids; after.takeg_audio_ids = tg
    // ms spans in atom_map_fine described the OLD Take G's timebase; nothing measures them on the new take.
    if (Array.isArray(r.atom_map_fine) && r.atom_map_fine.some((u) => u && (u.target_start_ms != null || u.target_end_ms != null))) {
      before.atom_map_fine = r.atom_map_fine
      after.atom_map_fine = r.atom_map_fine.map((u) => (u && (u.target_start_ms != null || u.target_end_ms != null) ? { ...u, target_start_ms: null, target_end_ms: null } : u))
    }
  }
  return { before, after }
}

// ── IO ──────────────────────────────────────────────────────────────────────────────────────────────────────
async function pgClient () { const { Client } = require('pg'); const c = new Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); return c }

async function snapshot () {
  if (HELD_ONLY) startGuard('pod-rerecord')
  const pg = await pgClient()
  const { rows } = await pg.query('select * from listening_pod_sentences where pod_id = $1 order by global_order', [POD_ID])
  const { rows: [pod] } = await pg.query('select speakers from listening_pods where id = $1', [POD_ID])
  const { rows: [pk] } = await pg.query("select value from app_config where key = 'pod_voice_picks'")
  await pg.end()
  const picks = (pk && pk.value && pk.value[LANG]) || {}
  if (!picks.m || !picks.f) throw new Error(`no pod_voice_picks for ${LANG} m+f — Tom picks pod voices first`)
  const drafts = rows.filter((r) => r.target_text_draft)
  if (drafts.length) throw new Error(`${drafts.length} drafted target lines — never render unread text`)
  recastSpeakers(pod.speakers, picks, LANG, parseGenders(flag('gender'), pod.speakers)) // throws on an unplaceable speaker
  writeJ('rows-before.json', rows); writeJ('speakers-before.json', pod.speakers); writeJ('picks.json', picks)
  console.log(`${POD_ID}: ${rows.length} rows, ${rows.reduce((a, r) => a + r.target_text.length, 0)} target chars; picks m=${picks.m.name} f=${picks.f.name} → ${DIR}`)
}

/**
 * The render route's slot for a voice of this gender: a language's woman is cast as target1, its man as target2 (the same
 * mapping the route's own podRecast uses). Sent as target1, every man's line is refused VOICE_POLICY (Dutch Stijn, cs #149).
 */
const roleFor = (gender) => (gender === 'm' ? 'target2' : 'target1')

function castedRows () {
  const rows = readJ('rows-before.json'); const speakers = readJ('speakers-before.json'); const picks = readJ('picks.json')
  if (!rows) throw new Error('run snapshot first')
  const g = gendersWith(speakers, parseGenders(flag('gender'), speakers))
  return rows.filter((r) => String(r.target_text || '').trim()).map((r) => {
    const gender = g[cleanSpeaker(r.speaker)] || g[r.speaker]
    if (!picks[gender]) throw new Error(`row ${r.global_order}: speaker ${r.speaker} has no gender`)
    return { row: r, role: roleFor(gender), voiceId: `cartesia_${picks[gender].voice_id}`, voiceName: picks[gender].name }
  })
}

async function render () {
  const work = castedRows()
  const file = GO ? 'takes.json' : 'takes-dry.json'
  const done = readJ(file, {})
  const tally = { library: 0, rendered: 0, wouldRender: 0, wouldSpendChars: 0, charsSpent: 0, refused: 0 }
  for (const { row, role, voiceId } of work) {
    const prev = done[row.id]
    if (prev && prev.result && (prev.result.ok || prev.result.status !== 0)) continue // an answer, refusal included, is never re-asked
    const body = { courseCode: COURSE, role, text: row.target_text, voiceId, voiceBound: true, dryRun: !GO, job: JOB || undefined,
      purpose: `${POD_ID} re-record, one take per turn, row ${row.global_order} (${row.speaker})${JOB ? ` — job ${JOB}` : ''} (Tom 2026-10-08)` }
    let result
    for (let i = 0; ; i++) {
      try {
        const res = await fetch(`${POPTY}/api/audio/render`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': `pod-rerecord${JOB ? `-${JOB}` : ''}` }, body: JSON.stringify(body) })
        result = { status: res.status, ...(await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }))) }
      } catch (e) { result = { ok: false, status: 0, error: `fetch: ${e.message} ${(e.cause && e.cause.code) || ''}` } }
      // ECONNREFUSED never reached Popty (it restarts under deploys): nothing spent, safe to ask again.
      if (result.status !== 0 || !/ECONNREFUSED/.test(result.error || '') || i >= 12) break
      await new Promise((r) => setTimeout(r, 15000))
    }
    done[row.id] = { g: row.global_order, text: row.target_text, role, voiceId, result }
    writeJ(file, done)
    if (!result.ok) { tally.refused++; console.log(`✗ row ${row.global_order}: ${result.status} ${result.code || ''} ${result.error || ''}`); if (result.status === 402) break; continue }
    if (result.source === 'library') tally.library++
    else if (result.source === 'rendered') tally.rendered++
    else tally.wouldRender++
    tally.wouldSpendChars += result.wouldSpendChars || 0; tally.charsSpent += result.charsSpent || 0
  }
  console.log(`${GO ? 'RENDER' : 'DRY RUN'} ${POD_ID}: ${work.length} turns`, JSON.stringify(tally))
}

const s3Url = (key) => `https://${process.env.S3_BUCKET || 'ssi-audio-stage'}.s3.${process.env.AWS_REGION || 'eu-west-1'}.amazonaws.com/${key}`

async function takeClips () {
  const takes = readJ('takes.json'); if (!takes) throw new Error('run render --go first')
  const ids = Object.values(takes).filter((t) => t.result.ok && t.result.audioId).map((t) => t.result.audioId)
  const pg = await pgClient()
  const { rows } = await pg.query('select id::text, text, voice_id, s3_key, duration_ms, word_timings from course_audio where id = any($1::uuid[])', [ids])
  // A library-linked take may sit on a row without timings; the same bytes' timings live on whichever row has them.
  const missing = rows.filter((r) => !r.word_timings).map((r) => r.s3_key)
  if (missing.length) {
    const { rows: alt } = await pg.query('select s3_key, word_timings from course_audio where s3_key = any($1) and word_timings is not null', [missing])
    const byKey = new Map(alt.map((a) => [a.s3_key, a.word_timings]))
    for (const r of rows) if (!r.word_timings) r.word_timings = byKey.get(r.s3_key) || null
  }
  await pg.end()
  return new Map(rows.map((r) => [r.id, r]))
}

async function peakDb (file, start, dur) {
  const { stderr } = await execFileP('ffmpeg', ['-hide_banner', '-v', 'info', '-i', file, '-af', `atrim=start=${start.toFixed(4)}:end=${(start + dur).toFixed(4)},volumedetect`, '-f', 'null', '-'])
  const v = [...stderr.matchAll(/max_volume:\s*(-?[0-9.]+) dB/g)]
  return v.length ? parseFloat(v[v.length - 1][1]) : null
}
/** RMS level of every 10 ms frame of a clip, [{t, db}] (frame centre). */
async function rmsFrames (file) {
  const { stderr } = await execFileP('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'aresample=48000,asetnsamples=n=480,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level', '-f', 'null', '-'], { maxBuffer: 32 << 20 })
  const out = []; let t = null
  for (const line of stderr.split('\n')) {
    let m
    if ((m = /pts_time:([\d.]+)/.exec(line))) t = Number(m[1])
    else if ((m = /RMS_level=(-?[\d.]+|-inf)/.exec(line)) && t != null) { out.push({ t: t + 0.005, db: m[1] === '-inf' ? -120 : Number(m[1]) }); t = null }
  }
  return out
}
const probe = async (f) => parseFloat((await execFileP('ffprobe', ['-v', 'quiet', '-show_entries', 'format=duration', '-of', 'csv=p=0', f])).stdout)

async function cut () {
  // A stopped run must leave no earlier cuts for publish or plan to pick up.
  for (const f of ['cuts.json', 'cut-refusals.json', 'cut-joins.json']) fs.rmSync(st(f), { force: true })
  const takes = readJ('takes.json'); const clips = await takeClips()
  const rowsById = new Map(readJ('rows-before.json').map((r) => [r.id, r]))
  const joinsOf = loadJoins(st('joins.json'), POD_ID, [...rowsById.values()])
  fs.mkdirSync(st('takes'), { recursive: true }); fs.mkdirSync(st('pieces'), { recursive: true })
  const out = {}; const refusals = []; const joins = []
  for (const [rowId, t] of Object.entries(takes)) {
    if (!t.result.ok) continue
    const row = rowsById.get(rowId); const clip = clips.get(t.result.audioId)
    if (!clip) { refusals.push({ g: t.g, reason: 'take row missing' }); continue }
    const src = st(`takes/${t.g}.mp3`)
    if (!fs.existsSync(src)) await execFileP('curl', ['-sf', '--max-time', '60', '-o', src, s3Url(clip.s3_key)])
    const dur = await probe(src)
    const sents = joinsOf.get(rowId) || cuts.sentencesOf(row.target_text)
    const entry = { g: t.g, rowId, takeId: clip.id, dur, role: t.role || 'target1', voiceId: clip.voice_id, sentences: sents, pieces: [] }
    if (sents.length > 1) {
      if (!clip.word_timings) { refusals.push({ g: t.g, reason: 'take has no word timings' }); out[rowId] = { ...entry, refused: 'no timings' }; continue }
      const healed = JSON.parse((await execFileP('python3', [SPLICER, src, '--silences'])).stdout).healed
      const timed = joinsOf.has(rowId) ? cuts.timingsByWord(row.target_text, clip.word_timings) : { ok: true, timings: clip.word_timings }
      if (!timed.ok) { refusals.push({ g: t.g, reason: timed.reason }); out[rowId] = { ...entry, refused: timed.reason }; continue }
      const plan = cuts.planCuts(row.target_text, timed.timings, cuts.interiorGaps(healed, dur), sents)
      if (!plan.ok) { refusals.push({ g: t.g, reason: plan.reason }); out[rowId] = { ...entry, refused: plan.reason }; continue }
      if (plan.cuts.some((c) => c.source === 'word-gap')) {
        const frames = await rmsFrames(src)
        plan.cuts = plan.cuts.map((c) => cuts.settleWordGapCut(c, timed.timings, frames))
      }
      // A join with too little quiet round it would clip a consonant: the line stays whole, so no piece of it is cut or filed.
      entry.joins = cuts.joinPauses(plan.cuts, healed, timed.timings)
      const line = { g: t.g, rowId, voiceId: clip.voice_id, joins: entry.joins, whole: null }
      joins.push(line)
      const stayWhole = (reason, kinds) => { line.whole = reason; refusals.push({ g: t.g, reason, kinds }); out[rowId] = { ...entry, pieces: [], refused: reason } }
      const unclean = entry.joins.flatMap((j, i) => (j.clean ? [] : [`join ${i + 1} ${j.why} (${j.pause.toFixed(2)} s)`]))
      if (unclean.length) { stayWhole(`no clean cut: ${unclean.join(', ')}`, [...new Set(entry.joins.filter((j) => !j.clean).map((j) => j.why))]); continue }
      const windows = cuts.pieceWindows(plan.cuts.map((c) => c.at), dur, plan.cuts.map((c) => (c.source === 'word-gap' ? 0 : undefined)))
      for (let i = 0; i < plan.units.length; i++) {
        const file = st(`pieces/${t.g}_${i}.mp3`)
        await execFileP('ffmpeg', cuts.ffmpegPieceArgs(src, windows[i], file))
        const d = await probe(file)
        const peak = await peakDb(file, 0, d)
        const head = i > 0 ? await peakDb(file, 0, 0.03) : null
        const tail = i < plan.units.length - 1 ? await peakDb(file, Math.max(0, d - 0.03), 0.03) : null
        // splice-sentence-clips.cjs's seam gate: an internal seam edge is room tone — under -35 dB and 20 dB below the piece's own peak.
        const loud = [head, tail].filter((x) => x != null && (x > -35 || x > peak - 20))
        entry.pieces.push({ i, text: plan.units[i].text, file: path.basename(file), ...windows[i], dur: d, cutSource: [plan.cuts[i - 1], plan.cuts[i]].filter(Boolean).map((c) => c.source),
          cutDb: [plan.cuts[i - 1], plan.cuts[i]].filter(Boolean).map((c) => c.db ?? null), headDb: head, tailDb: tail, peakDb: peak, seamOk: loud.length === 0, timings: cuts.pieceTimings(timed.timings, plan.units[i], windows[i]) })
      }
      const loud = entry.pieces.filter((p) => !p.seamOk).map((p) => p.i + 1)
      if (loud.length) { stayWhole(`cut edge not quiet: sentence ${loud.join(', ')}`, ['loud-edge']); continue }
    }
    out[rowId] = entry
  }
  writeJ('cuts.json', out); writeJ('cut-refusals.json', refusals); writeJ('cut-joins.json', joins)
  const ps = Object.values(out).flatMap((e) => e.pieces)
  console.log(`cut ${Object.keys(out).length} takes → ${ps.length} sentence pieces; word-gap fallbacks ${ps.filter((p) => p.cutSource.includes('word-gap')).length}; seam flags ${ps.filter((p) => !p.seamOk).length}; refused ${refusals.length}`)
  for (const r of refusals) console.log(`  refused row ${r.g}: ${r.reason}`)
  console.log(`pause at every sentence join, in seconds (${joins.reduce((n, l) => n + l.joins.length, 0)} joins on ${joins.length} lines; also in cut-joins.json):`)
  for (const l of joins) console.log(`  row ${l.g}: ${l.joins.map((j) => j.pause.toFixed(2)).join(', ')}${l.whole ? `  STAYS WHOLE: ${l.whole}` : ''}`)
  // By reason, for the person who decides what happens to them. A line with two reasons is under both, counted once.
  const byKind = {}
  for (const r of refusals) for (const k of r.kinds || ['other']) (byKind[k] = byKind[k] || []).push(r.g)
  console.log(`lines not cut: ${refusals.length} (plan --whole-if-unmatched plays them whole, except a line whose take is missing)`)
  for (const [k, gs] of Object.entries(byKind)) console.log(`  ${k}: ${gs.join(', ')}`)
}

/**
 * The DB's own key (normalize_text: lower, trim, rtrim of . ? ! ¿ ¡ 。 ？ ！) with whitespace collapsed, because the
 * trigger leaves "et vous " for "Et vous ?" and PostgREST eq loses trailing spaces. INTERNAL punctuation is kept:
 * a letters-only compare made French "1,5 euros" reuse a "15 euros" clip.
 */
const dbKey = (x) => normalizeForDb(x).replace(/\s+/g, ' ').trim()
/**
 * Existing clip in this role for this voice whose text_normalized equals the DB key of tn.
 * Pages the whole (course, language, voice) set, so >1000 rows cannot truncate it.
 */
async function findExistingClip (sb, course, lang, tn, voiceId, role = 'target1') {
  return (await voiceClips(sb, course, lang, voiceId, role)).get(dbKey(tn)) || null
}
/** Every clip of one voice in one role, by dbKey (first by id wins). publish reads this once per voice and role, never per clip. */
async function voiceClips (sb, course, lang, voiceId, role = 'target1') {
  // The database rewrites both when it files a clip ('fr' to 'fra', 'en-GB-SoniaNeural' to 'azure_en-GB-SoniaNeural'),
  // so a search on the caller's spelling misses clips that are there. One it could not file throws here, before any upload.
  lang = canonicalLanguage(lang); voiceId = canonicalVoiceId(voiceId)
  const out = new Map()
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('course_audio').select('id,text_normalized,s3_key').eq('course_code', course).eq('language', lang)
      .eq('role', role).eq('voice_id', voiceId).order('id').range(from, from + 999)
    if (error) throw error
    for (const c of data || []) { const k = dbKey(c.text_normalized); if (!out.has(k)) out.set(k, c) }
    if (!data || data.length < 1000) return out
  }
}
/** Last check before an upload: a saved id that is already a filed clip must never have its sound replaced. */
async function refuseFiledId (sb, id) {
  const { data, error } = await sb.from('course_audio').select('id').eq('id', id).maybeSingle()
  if (error) throw error
  if (data) throw new Error(`clip ${id} is already filed, so its sound may not be replaced`)
}
/** cuts.json for the stages that file or use its pieces: stops on any line the pause check did not pass. */
function cleanCuts () {
  const out = readJ('cuts.json'); if (!out) throw new Error('run cut first')
  const bad = Object.values(out).flatMap((e) => { const why = cuts.uncleanCut(e); return why ? [`row ${e.g}: ${why}`] : [] })
  if (bad.length) throw new Error(`cuts.json has ${bad.length} lines not cut cleanly, run cut again: ${bad.join('; ')}`)
  return out
}
async function publish () {
  const out = cleanCuts()
  const pub = readJ('published.json', {})
  // Ids are chosen and saved before their upload: a run stopped between the upload and the row reuses the same id and
  // file name next time, so no file is left over and none is made twice.
  const pending = readJ('publish-pending.json', {})
  const between = HELD_ONLY ? startGuard('pod-rerecord') : async () => {}
  const { createClient } = require('@supabase/supabase-js')
  const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } })
  const clipIndex = require('../../services/shared/clip-index.cjs')
  const { S3Client, PutObjectCommand, HeadObjectCommand } = require('@aws-sdk/client-s3')
  const Bucket = process.env.S3_BUCKET || 'ssi-audio-stage'
  const s3 = require('../../services/shared/audio-store.cjs').wrapAudioClient(new S3Client({ region: process.env.AWS_REGION || 'eu-west-1' })) // R2 as well
  const mustBeHeld = async () => {
    if (!HELD_ONLY) return
    const { data, error } = await sb.from('listening_pods').select('visibility').eq('id', POD_ID).maybeSingle()
    if (error) throw error
    if (data?.visibility !== 'held') throw new Error(`${POD_ID} is ${data?.visibility || 'not in the database'}, not held`)
  }
  await mustBeHeld()
  const clips = new Map() // `${role}|${voiceId}` -> voiceClips
  const run = { done: [], alreadyDone: [], notDone: [], stopped: null }
  for (const e of Object.values(out)) for (const p of e.pieces) (pub[`${e.rowId}:${p.i}`] ? run.alreadyDone : run.notDone).push(`${e.rowId}:${p.i}`)
  const settled = (k) => { run.done.push(k); run.notDone = run.notDone.filter((x) => x !== k) }
  let recorded = false
  const tally = { reused: 0, inserted: 0, wouldInsert: 0, skippedSeam: 0 }
  try {
  for (const e of Object.values(out)) {
    for (const p of e.pieces) {
      const key = `${e.rowId}:${p.i}`
      const role = e.role || 'target1' // a cuts.json from before roles were recorded
      if (pub[key]) continue
      const tn = normalizeForAudio(p.text)
      // An exact eq never finds the row (trigger strips trailing ?, PostgREST eq loses trailing spaces) and the insert then
      // hits unique_course_audio_per_voice (French #229): compare in JS on the DB key (findExistingClip).
      const vk = `${role}|${e.voiceId}`
      if (!clips.has(vk)) clips.set(vk, await voiceClips(sb, COURSE, LANG, e.voiceId, role))
      const known = clips.get(vk)
      const hit = known.get(dbKey(tn))
      if (hit && String(hit.s3_key || '').startsWith('pending/')) throw new Error(`${key}: clip ${hit.id} is filed but has no audio yet`)
      if (hit) { pub[key] = { id: hit.id, reused: true }; tally.reused++; if (GO) { writeJ('published.json', pub); settled(key) } continue }
      if (!GO) { tally.wouldInsert++; known.set(dbKey(tn), { id: 'would be filed by this run' }); continue }
      if (p.file !== path.basename(p.file)) throw new Error(`${key}: ${p.file} is not a bare file name`)
      const body = fs.readFileSync(st(`pieces/${p.file}`))
      await between(1)
      await mustBeHeld()
      // This row landing proves the login may write, so nothing is uploaded that could not then be filed.
      if (HELD_ONLY && !recorded) { await recordRun(sb, { tool: 'pod-rerecord', operation: 'pod-rerecord-publish', podId: POD_ID, scope: { clips: run.notDone.length }, detail: { job: JOB } }); recorded = true }
      const pk = `${vk}|${dbKey(tn)}`
      const id = pending[pk] || randomUUID()
      if (!pending[pk]) { pending[pk] = id; writeJ('publish-pending.json', pending) }
      await refuseFiledId(sb, id)
      const s3Key = `mastered/${id.toUpperCase()}.mp3`
      await s3.send(new PutObjectCommand({ Bucket, Key: s3Key, Body: body, ContentType: 'audio/mpeg', CacheControl: 'public, max-age=31536000, immutable' }))
      await s3.send(new HeadObjectCommand({ Bucket, Key: s3Key }))
      const { error: insErr } = await sb.from('course_audio').insert({ id, course_code: COURSE, text: p.text, text_normalized: tn, language: LANG, role,
        voice_id: e.voiceId, origin: 'tts', s3_key: s3Key, duration_ms: Math.round(p.dur * 1000), file_size_bytes: body.length, word_timings: p.timings })
      if (insErr) throw new Error(`${key}: ${insErr.message}`)
      await clipIndex.writeThrough(sb, [{ id, course_code: COURSE, text: p.text, language: LANG, voice_id: e.voiceId, s3_key: s3Key, origin: 'tts' }], `pod-rerecord${JOB}`, console)
      known.set(dbKey(tn), { id, text_normalized: tn })
      pub[key] = { id, reused: false, s3Key }
      tally.inserted++
      writeJ('published.json', pub)
      settled(key)
    }
  }
  } catch (err) {
    if (!GO) throw err
    run.stopped = err.message || String(err)
    process.exitCode = 2
  }
  if (GO) report(`PUBLISH ${POD_ID}`, run)
  console.log(`${GO ? 'PUBLISH' : 'DRY RUN'} ${POD_ID}:`, JSON.stringify(tally))
}

/** Pure: why this row's take may not be used (null = fine). A fresh snapshot can hold newer words or picks than the take. */
function takeProblem (r, t, e, voiceNow) {
  if (!t) return 'no take'
  if (!t.result.ok) return 'take refused'
  if (t.text !== r.target_text) return 'the words changed since the take'
  if (t.voiceId !== voiceNow) return 'the picked voice changed since the take'
  if (!e) return 'not cut'
  if (e.takeId !== t.result.audioId) return 'cut from another take'
  return null
}

function plan () {
  const rows = readJ('rows-before.json'); const speakers = readJ('speakers-before.json'); const picks = readJ('picks.json')
  const takes = readJ('takes.json'); const out = cleanCuts(); const pub = readJ('published.json', {})
  const switchPlan = { podId: POD_ID, jobLabel: JOB, rows: [], speakers: { before: speakers, after: recastSpeakers(speakers, picks, LANG, parseGenders(flag('gender'), speakers)) } }
  const left = []
  const voiceNow = new Map(castedRows().map((c) => [c.row.id, c.voiceId]))
  const opts = { attachSplits: argv.includes('--attach-splits'), wholeIfUnmatched: argv.includes('--whole-if-unmatched'), emptyTakeg: argv.includes('--empty-takeg') }
  const joinsOf = loadJoins(st('joins.json'), POD_ID, rows)
  if (joinsOf.size && !opts.emptyTakeg) throw new Error('joins.json needs --empty-takeg: Take G is grouped by the full stops in the text') // newTakeg
  const clipsTodayFile = flag('clips-today')
  if (clipsTodayFile === true) throw new Error('--clips-today=<file>')
  const clipsToday = clipsTodayFile ? clipCounts(JSON.parse(fs.readFileSync(clipsTodayFile, 'utf8'))) : new Map()
  const uncounted = clipsTodayFile ? rows.filter((r) => !clipsToday.has(r.global_order)).map((r) => r.global_order) : []
  if (uncounted.length) throw new Error(`--clips-today has no count for lines ${uncounted.join(', ')}`)
  for (const r of rows) {
    const t = takes[r.id]; const e = out[r.id]
    const why = takeProblem(r, t, e, voiceNow.get(r.id))
    if (why) { left.push({ g: r.global_order, why }); continue }
    const now = joinsOf.get(r.id) || cuts.sentencesOf(r.target_text)
    if (JSON.stringify(e.sentences) !== JSON.stringify(now)) throw new Error(`line ${r.global_order} was cut into other sentences than joins.json or its text gives now: run cut and publish again`)
    const sentences = e.refused ? null : e.sentences
    const sentenceClip = (i) => (sentences.length === 1 ? e.takeId : (pub[`${r.id}:${i}`] || {}).id || null)
    const sw = rowSwitch(r, sentences, e.takeId, sentenceClip, opts)
    if (sw.left) { left.push({ g: r.global_order, why: sw.left }); continue }
    switchPlan.rows.push({ id: r.id, ...sw })
  }
  writeJ('switch-plan.json', switchPlan); writeJ('switch-left.json', left)
  if (left.length) console.log(`WARNING: ${left.length} rows stay WHOLLY in the old voice; settle them (switch-left.json) before learners get this pod`)
  console.log(`switch plan: ${switchPlan.rows.length}/${rows.length} rows; not switchable: ${left.length}${left.length ? ' ' + JSON.stringify(left) : ''}`)
  const lost = wentWhole(rows, switchPlan.rows, clipsToday, (r) => {
    const e = out[r.id]
    if (e.refused) return e.refused
    if (e.sentences.length < 2) return 'one sentence, by its text or by joins.json'
    return `${e.sentences.length} sentences, ${(r.sentence_known_audio_ids || []).filter(Boolean).length} English sentence clips`
  })
  writeJ('switch-went-whole.json', lost)
  if (!clipsTodayFile) console.log('WARNING: no --clips-today, so a line whose wording was saved on this copy may lose its sentence clips WITHOUT being listed below')
  console.log(`have several sentence clips today and would play WHOLE: ${lost.length}${lost.length ? ' (switch-went-whole.json) ' + lost.map((l) => `${l.g}: ${l.why}`).join('; ') : ''}`)
  const perVoice = {}; for (const r of switchPlan.rows) { const v = takes[r.id].voiceId; perVoice[v] = (perVoice[v] || 0) + 1 }
  console.log(`planned lines per voice: ${Object.entries(picks).map(([sex, p]) => `${p.name} (${sex}) ${perVoice[`cartesia_${p.voice_id}`] || 0}`).join(', ')}`)
  console.log(`dry run:  node tools/pods/switch-pod-clip-pointers.cjs ${st('switch-plan.json')}`)
}

function page () {
  const outDir = String(flag('out', '')); if (!outDir) throw new Error('--out=<dir> for the page')
  const rows = readJ('rows-before.json'); const takes = readJ('takes.json'); const out = readJ('cuts.json'); const picks = readJ('picks.json')
  fs.mkdirSync(path.join(outDir, 'a'), { recursive: true })
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  let html = '', nT = 0, nP = 0, scene = null
  const flags = []
  for (const r of rows) {
    const e = out[r.id]; const t = takes[r.id]
    if (!e || !t || !t.result.ok) continue
    if (r.scene_number !== scene) { scene = r.scene_number; html += `<h2>Scene ${scene}</h2>` }
    const tf = `t${r.global_order}.mp3`; fs.copyFileSync(st(`takes/${e.g}.mp3`), path.join(outDir, 'a', tf)); nT++
    const who = e.voiceId.includes(picks.m.voice_id) ? picks.m.name : picks.f.name
    html += `<div class=t><div class=h>${r.global_order} · ${esc(r.speaker)} · <b>${who}</b> · ${e.dur.toFixed(1)} s</div><p>${esc(r.target_text)}</p><audio controls preload=none src="a/${tf}"></audio>`
    if (e.refused) html += `<p class=w>Drill not cut: ${esc(e.refused)}</p>`
    if (e.pieces.length) {
      html += '<div class=d>Drill cuts:'
      for (const p of e.pieces) {
        const pf = `p${r.global_order}_${p.i}.mp3`; fs.copyFileSync(st(`pieces/${p.file}`), path.join(outDir, 'a', pf)); nP++
        const note = [!p.seamOk && 'seam not quiet', p.cutSource.includes('word-gap') && 'cut between words, no pause found'].filter(Boolean)
        if (note.length) flags.push(`${r.global_order}.${p.i + 1}`)
        html += `<div class=p><span>${p.i + 1}. ${esc(p.text)} <small>${p.dur.toFixed(1)} s</small>${note.length ? ` <span class=w>⚑ ${note.join('; ')}</span>` : ''}</span><audio controls preload=none src="a/${pf}"></audio></div>`
      }
      html += '</div>'
    }
    html += '</div>'
  }
  const head = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${esc(POD_ID)} — ${picks.m.name} + ${picks.f.name}</title>` +
    '<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:0 auto;padding:.8em;line-height:1.35}audio{width:100%;height:36px;margin:.2em 0}.t{border-top:1px solid #ddd;padding:.5em 0}.h{color:#555;font-size:.85em}.d{margin:.3em 0 0 .8em;padding-left:.6em;border-left:3px solid #8b8}.p{margin:.35em 0}.w{color:#a40}small{color:#777}p{margin:.2em 0}</style>' +
    `<h1>${esc(POD_ID)} in ${picks.m.name} + ${picks.f.name}</h1><p>Every turn is one take; each Drill cut below it is cut from that same take at the pause between sentences. ${nT} takes, ${nP} Drill cuts.${flags.length ? ` Flagged by measurement (worth an ear): ${flags.join(', ')}.` : ' None flagged by measurement.'} Not live yet.</p>`
  fs.writeFileSync(path.join(outDir, 'index.html'), head + html)
  console.log(`page: ${path.join(outDir, 'index.html')} (${nT} takes, ${nP} cuts, ${flags.length} flagged)`)
}

module.exports = { dbKey, findExistingClip, voiceClips, refuseFiledId, speakerGenders, parseGenders, recastSpeakers, newTakeg, rowSwitch, takeProblem, partitionUnits, glueLeadingInterjection }

if (require.main === module) {
  const stages = { snapshot, render, cut, publish, plan, page }
  if (!COURSE || !stages[STAGE]) { console.error(`usage: pod-rerecord.cjs <course> <${Object.keys(stages).join('|')}> [--pod=pod-1] [--job=#N] [--go] [--gender=Speaker:f,…] [--attach-splits] [--whole-if-unmatched] [--empty-takeg] [--clips-today=file] [--held-only] [--out=dir]`); process.exit(1) }
  Promise.resolve(stages[STAGE]()).catch((e) => { console.error('FATAL', e.message || e); process.exit(1) })
}
