#!/usr/bin/env node
/**
 * take-signal-check.cjs — WHICH OF A READER'S TAKES ARE WORTH A LISTEN, from the signal alone
 * (cs #445, Kai 1 Dec 2026: Auke's 7,623 fry_for_eng takes, recorded at pace, never played back).
 *
 * NO TRANSCRIPTION, NO SPEECH RECOGNITION (Tom, r-2026-11-07-whisper-is-never-used-to-check).
 * Everything here is durations and levels measured off the SERVED (mastered) mp3 — the bytes a
 * learner hears. A wrong word is invisible to it; the reader's ear on the review page
 * (/r/<voice>/review, services/voice-engine/take-review.cjs) is the only check for that.
 *
 * No database: the take list comes from Popty's own route (GET /api/recording/take-review/:voice,
 * signed with tools/agent-admin/call.cjs), and findings go back the same way
 * (POST …/suspects → audio_clip_flags, detector take-signal-v1: annotations, never audio changes).
 *
 *   node tools/recording/take-signal-check.cjs --voice human_info_fry --course fry_for_eng \
 *        --work <dir for mp3s + results> [--agent kai-445-take-signal] [--calibrate] [--raise]
 *
 * THE CHECKS, each against the reader's OWN distribution (robust: median and MAD, so the bad takes
 * cannot drag the yardstick), plus a few absolute floors:
 *   duration   speech time per syllable (vowel-cluster count, the player's own estimate) far from
 *              his median rate: too short = cut off or skipped words; too long = restart, hesitation,
 *              or two reads.
 *   cut start / cut end   speech-level energy in the first / last 15 ms: the take starts or stops
 *              mid-sound.
 *   lead / trail silence   dead air before or after the speech, far past his usual padding.
 *   clipping   samples at full scale (>= CLIP_LEVEL), in a run.
 *   level      speech loudness far below or above his median (too quiet / hot).
 *   noise      the floor in the quiet frames far above his median floor.
 */
'use strict'

const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')
const { decodeToPcm } = require('../../services/audio-envelope.cjs')

const SR = 16000
const FRAME = 160 // 10 ms
const CLIP_LEVEL = 0.995
const DETECTOR = 'take-signal-v1'

// Thresholds, set by --calibrate on Auke's takes + synthetic faults (see the report for the run).
const T = {
  durZ: 4.0,          // robust z of log(speech ms / syllable)
  durZBad: 7.0,
  edgeDb: -12,        // first/last 15 ms within this many dB of the speech median = cut mid-sound
  leadMs: 700,        // dead air before speech
  trailMs: 900,       // dead air after speech
  clipRun: 3,         // samples at full scale in a row
  levelZ: 4.5,        // robust z of speech level
  noiseZ: 4.5,        // robust z of the noise floor
  noiseAbsDb: 12,     // ...and at least this many dB above his median floor
  gapMs: 900,         // a quiet stretch inside the speech this long: hesitation, restart, two reads
}

function arg(name, dflt = null) {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : dflt
}
const has = (name) => process.argv.includes(`--${name}`)

function callPopty(agent, method, urlPath, bodyFile, key) {
  const args = [path.join(__dirname, '../agent-admin/call.cjs'), '--agent', agent, ...(key ? ['--key', key] : []), method, urlPath]
  if (bodyFile) args.push('--body-file', bodyFile)
  // To a FILE, not a pipe: call.cjs exits straight after console.log, and a pipe drops what it had
  // not flushed (the 7,804-take list came back cut at 146 kB, cs #445). A file write is synchronous.
  const outFile = path.join(require('os').tmpdir(), `take-signal-${process.pid}-${Date.now()}.json`)
  const fd = fs.openSync(outFile, 'w')
  try { execFileSync('node', args, { stdio: ['ignore', fd, 'inherit'] }) } finally { fs.closeSync(fd) }
  const text = fs.readFileSync(outFile, 'utf8')
  fs.unlinkSync(outFile)
  return JSON.parse(text)
}

function syllables(text) {
  const t = String(text || '').toLowerCase().replace(/<[^>]+>/g, '')
  const v = t.match(/[aeiouyáéíóúàèìòùâêîôûäëïöüæøå]+/g)
  return v ? v.length : 1
}

const db = (x) => 20 * Math.log10(Math.max(x, 1e-9))

/** One clip's measurements. Pure over the PCM. */
function measure(samples) {
  const n = samples.length
  const frames = Math.floor(n / FRAME)
  const fdb = new Float64Array(frames)
  for (let f = 0; f < frames; f++) {
    let s = 0
    for (let i = f * FRAME; i < (f + 1) * FRAME; i++) s += samples[i] * samples[i]
    fdb[f] = db(Math.sqrt(s / FRAME))
  }
  const sorted = Array.from(fdb).sort((a, b) => a - b)
  const pct = (p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : -180
  const loud = pct(0.95)
  // Speech frames: within 30 dB of the loud end, clear of THIS take's own floor (its quietest tenth
  // + 10 dB — without it a noisy take read as speech from end to end, cs #445 first run), and above
  // an absolute floor.
  const thr = Math.max(loud - 30, Math.min(pct(0.1) + 10, loud - 6), -60)
  let first = -1, last = -1, speechFrames = 0
  for (let f = 0; f < frames; f++) if (fdb[f] > thr) { if (first < 0) first = f; last = f; speechFrames++ }
  // The longest stretch of quiet INSIDE the speech: a hesitation, a restart, a gap between two reads.
  let gap = 0, maxGap = 0
  for (let f = Math.max(first, 0); f <= last; f++) { if (fdb[f] > thr) gap = 0; else { gap++; if (gap > maxGap) maxGap = gap } }
  const speechDb = (() => {
    const v = []
    for (let f = 0; f < frames; f++) if (fdb[f] > thr) v.push(fdb[f])
    v.sort((a, b) => a - b)
    return v.length ? v[Math.floor(v.length / 2)] : -180
  })()
  const quiet = []
  for (let f = 0; f < frames; f++) if (fdb[f] <= thr) quiet.push(fdb[f])
  quiet.sort((a, b) => a - b)
  const noiseDb = quiet.length >= 5 ? quiet[Math.floor(quiet.length * 0.5)] : pct(0.05)
  const edge = (from, to) => {
    let s = 0, c = 0
    for (let i = Math.max(0, from); i < Math.min(n, to); i++) { s += samples[i] * samples[i]; c++ }
    return c ? db(Math.sqrt(s / c)) : -180
  }
  const edgeN = Math.round(0.015 * SR)
  let peak = 0, run = 0, maxRun = 0, clipped = 0
  for (let i = 0; i < n; i++) {
    const a = Math.abs(samples[i])
    if (a > peak) peak = a
    if (a >= CLIP_LEVEL) { run++; clipped++; if (run > maxRun) maxRun = run } else run = 0
  }
  return {
    durMs: Math.round((n / SR) * 1000),
    speechMs: first < 0 ? 0 : (last - first + 1) * 10,
    voicedMs: speechFrames * 10,
    maxGapMs: maxGap * 10,
    leadMs: first < 0 ? Math.round((n / SR) * 1000) : first * 10,
    trailMs: first < 0 ? 0 : (frames - 1 - last) * 10,
    startDb: +edge(0, edgeN).toFixed(1),
    endDb: +edge(n - edgeN, n).toFixed(1),
    speechDb: +speechDb.toFixed(1),
    noiseDb: +noiseDb.toFixed(1),
    peakDb: +db(peak).toFixed(2),
    clipRun: maxRun,
    clipped,
  }
}

function robust(values) {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b)
  const med = v[Math.floor(v.length / 2)]
  const dev = v.map((x) => Math.abs(x - med)).sort((a, b) => a - b)
  const mad = dev[Math.floor(dev.length / 2)] * 1.4826 || 1e-6
  return { med, mad, z: (x) => (x - med) / mad }
}

/** The verdict on every measured take, against this reader's own yardsticks. */
function judge(rows, t = T) {
  const ok = rows.filter((r) => r.m && r.m.speechMs > 0)
  const rate = robust(ok.map((r) => Math.log(r.m.speechMs / r.syl)))
  const level = robust(ok.map((r) => r.m.speechDb))
  const noise = robust(ok.map((r) => r.m.noiseDb))
  const yard = { msPerSyllable: Math.round(Math.exp(rate.med)), rateMadLog: +rate.mad.toFixed(3), speechDb: level.med, noiseDb: noise.med }
  for (const r of rows) {
    const reasons = []
    let score = 0, bad = false
    const m = r.m
    if (!m) { r.reasons = [{ code: 'undecodable', text: 'the served file would not decode' }]; r.score = 10; r.bad = true; continue }
    if (m.speechMs === 0) { reasons.push({ code: 'silent', text: 'no speech found in the take' }); score += 10; bad = true }
    else {
      const z = rate.z(Math.log(m.speechMs / r.syl))
      const expected = Math.round(Math.exp(rate.med) * r.syl)
      if (z <= -t.durZ) { reasons.push({ code: 'short', text: `short for its words: ${(m.speechMs / 1000).toFixed(1)} s of speech where about ${(expected / 1000).toFixed(1)} s is usual — cut off or words skipped?`, value: m.speechMs, expected, z: +z.toFixed(1) }); score += Math.abs(z); if (z <= -t.durZBad) bad = true }
      if (z >= t.durZ) { reasons.push({ code: 'long', text: `long for its words: ${(m.speechMs / 1000).toFixed(1)} s of speech where about ${(expected / 1000).toFixed(1)} s is usual — a restart, a pause or two reads?`, value: m.speechMs, expected, z: +z.toFixed(1) }); score += z; if (z >= t.durZBad) bad = true }
      if (m.startDb > m.speechDb + t.edgeDb) { reasons.push({ code: 'cut_start', text: 'starts mid-sound (the first word may be clipped)', value: m.startDb }); score += 4 }
      if (m.endDb > m.speechDb + t.edgeDb) { reasons.push({ code: 'cut_end', text: 'stops mid-sound (the last word may be clipped)', value: m.endDb }); score += 4 }
      if (m.leadMs > t.leadMs) { reasons.push({ code: 'lead_silence', text: `${(m.leadMs / 1000).toFixed(1)} s of silence before speaking`, value: m.leadMs }); score += m.leadMs / 500 }
      if (m.trailMs > t.trailMs) { reasons.push({ code: 'trail_silence', text: `${(m.trailMs / 1000).toFixed(1)} s of silence after speaking`, value: m.trailMs }); score += m.trailMs / 500 }
      if (m.maxGapMs >= t.gapMs) { reasons.push({ code: 'pause', text: `a ${(m.maxGapMs / 1000).toFixed(1)} s pause in the middle — a hesitation, a restart or two reads?`, value: m.maxGapMs }); score += 3 + m.maxGapMs / 500 }
      if (m.clipRun >= t.clipRun) { reasons.push({ code: 'clipping', text: `distorted: ${m.clipped} samples at full scale`, value: m.clipped }); score += 5; bad = true }
      const lz = level.z(m.speechDb)
      if (lz <= -t.levelZ) { reasons.push({ code: 'quiet', text: `much quieter than your other takes (${(m.speechDb - level.med).toFixed(0)} dB)`, value: m.speechDb }); score += Math.abs(lz) }
      if (lz >= t.levelZ) { reasons.push({ code: 'loud', text: `much louder than your other takes (+${(m.speechDb - level.med).toFixed(0)} dB)`, value: m.speechDb }); score += lz }
      const nz = noise.z(m.noiseDb)
      if (nz >= t.noiseZ && m.noiseDb - noise.med >= t.noiseAbsDb) { reasons.push({ code: 'noise', text: `noisy background (+${(m.noiseDb - noise.med).toFixed(0)} dB over your usual)`, value: m.noiseDb }); score += 1 }  // ranked last: a whole session's room, not one take's fault
    }
    r.reasons = reasons
    r.score = +score.toFixed(2)
    r.bad = bad
  }
  return yard
}

/** Synthetic faults made from takes, for calibration. Each returns new samples. */
const FAULTS = {
  cut_start: (s) => s.slice(Math.round(0.18 * SR) + firstSpeech(s)),
  cut_end: (s) => s.slice(0, Math.max(SR / 10, lastSpeech(s) - Math.round(0.18 * SR))),
  half: (s) => s.slice(0, Math.floor(s.length * 0.5)),
  two_reads: (s) => { const o = new Float32Array(s.length * 2 + SR / 2); o.set(s, 0); o.set(s, s.length + SR / 2); return o },
  hesitation: (s) => { const mid = Math.floor(s.length / 2); const o = new Float32Array(s.length + Math.round(1.5 * SR)); o.set(s.subarray(0, mid), 0); o.set(s.subarray(mid), mid + Math.round(1.5 * SR)); return o },
  clipping: (s) => s.map((x) => Math.max(-1, Math.min(1, x * 6))),
  noise: (s) => s.map((x) => x + (Math.random() * 2 - 1) * 0.03),
  quiet: (s) => s.map((x) => x * 0.08),
  dead_air: (s) => { const o = new Float32Array(s.length + Math.round(1.5 * SR)); o.set(s, Math.round(1.5 * SR)); return o },
}
function firstSpeech(s) { const m = measure(s); return Math.round((m.leadMs / 1000) * SR) }
function lastSpeech(s) { const m = measure(s); return s.length - Math.round((m.trailMs / 1000) * SR) }
const FAULT_CODES = { cut_start: ['cut_start', 'short'], cut_end: ['cut_end', 'short'], half: ['short', 'cut_end'], two_reads: ['long', 'pause'], hesitation: ['long', 'pause'], clipping: ['clipping', 'loud'], noise: ['noise'], quiet: ['quiet'], dead_air: ['lead_silence'] }

async function pool(items, n, fn) {
  let i = 0
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k) } }))
}

async function main() {
  const voice = arg('voice'), course = arg('course'), work = arg('work')
  const agent = arg('agent', 'kai-445-take-signal')
  if (!voice || !course || !work) { console.error('usage: --voice V --course C --work DIR [--calibrate] [--raise]'); process.exit(64) }
  const mp3Dir = path.join(work, 'mp3')
  fs.mkdirSync(mp3Dir, { recursive: true })
  const listFile = path.join(work, 'list.json')
  let list
  if (fs.existsSync(listFile) && has('cached-list')) list = JSON.parse(fs.readFileSync(listFile, 'utf8'))
  else {
    list = callPopty(agent, 'GET', `/api/recording/take-review/${encodeURIComponent(voice)}?course=${encodeURIComponent(course)}&urls=1`, null, 'kai')
    fs.writeFileSync(listFile, JSON.stringify(list))
  }
  const items = list.items
  console.error(`[take-signal] ${items.length} takes of ${voice} in ${course}`)
  let got = 0
  await pool(items, 4, async (it) => {
    const f = path.join(mp3Dir, `${it.audioId}.mp3`)
    if (fs.existsSync(f) && fs.statSync(f).size > 0) return
    if (!it.url) return
    const r = await fetch(it.url)
    if (!r.ok) { it.fetchError = r.status; return }
    fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()))
    if (++got % 500 === 0) console.error(`[take-signal] downloaded ${got}`)
  })
  const rows = items.map((it) => ({ audioId: it.audioId, revision: it.revision, text: it.text, role: it.role, serves: it.serves, servesCount: it.servesCount, seed: it.seed, recordedAt: it.recordedAt, syl: syllables(it.text) }))
  const pcm = new Map()
  const keepPcm = has('calibrate')
  let done = 0
  await pool(rows, 4, async (r) => {
    const f = path.join(mp3Dir, `${r.audioId}.mp3`)
    if (!fs.existsSync(f)) { r.m = null; return }
    try {
      const { samples } = await decodeToPcm(f, SR)
      r.m = measure(samples)
      if (keepPcm && pcm.size < 400 && Math.random() < 0.1) pcm.set(r.audioId, samples)
    } catch { r.m = null }
    if (++done % 1000 === 0) console.error(`[take-signal] measured ${done}`)
  })
  const yard = judge(rows)
  const out = { voice, course, detector: DETECTOR, thresholds: T, yardstick: yard, measuredAt: new Date().toISOString(), total: rows.length }

  if (has('calibrate')) {
    // KNOWN-GOOD: sampled takes the full run does not flag on any check. KNOWN-BAD: the same takes
    // with one synthetic fault each, judged against the SAME yardstick (the real population).
    const goods = rows.filter((r) => pcm.has(r.audioId) && r.reasons.length === 0).slice(0, 60)
    const cal = { goods: goods.length, faults: {} }
    for (const [fault, make] of Object.entries(FAULTS)) {
      let caught = 0, n = 0
      for (const g of goods) {
        const fake = { ...g, audioId: `${g.audioId}:${fault}`, m: measure(make(pcm.get(g.audioId))) }
        const all = [...rows.filter((r) => r.m), fake]
        // judge mutates; re-judge only the fake against the population's yardstick
        judgeOne(fake, rows)
        n++
        if (fake.reasons.some((x) => FAULT_CODES[fault].includes(x.code))) caught++
        void all
      }
      cal.faults[fault] = { caught, of: n, rate: +(caught / Math.max(n, 1)).toFixed(3) }
    }
    out.calibration = cal
  }

  const flagged = rows.filter((r) => r.reasons.length)
  const byReason = {}
  for (const r of flagged) for (const x of r.reasons) byReason[x.code] = (byReason[x.code] || 0) + 1
  out.flagged = flagged.length
  out.flaggedBad = flagged.filter((r) => r.bad).length
  out.byReason = byReason
  out.unmeasured = rows.filter((r) => !r.m).length
  fs.writeFileSync(path.join(work, 'results.json'), JSON.stringify({ ...out, rows }, null, 1))
  console.log(JSON.stringify(out, null, 1))

  if (has('raise')) {
    // --raise-skip noise: leave out takes whose ONLY reasons are these. Why, on fry (cs #445): one
    // noisy session (13 Nov, 382 takes) is a session finding, and raised take by take it buried the
    // take-level suspects at the top of the reader's review page.
    const skip = new Set(String(arg('raise-skip', '')).split(',').filter(Boolean))
    const raise = flagged.filter((r) => !r.reasons.every((x) => skip.has(x.code))).map((r) => ({
      audio_id: r.audioId,
      audio_revision: r.revision,
      severity: r.bad ? 'bad' : 'suspect',
      reason: r.reasons.map((x) => x.text).join('; '),
      metrics: { score: r.score, reasons: r.reasons, ...r.m, syllables: r.syl, detectorVersion: DETECTOR },
    }))
    const bodyFile = path.join(work, 'raise.json')
    fs.writeFileSync(bodyFile, JSON.stringify({ courseCode: course, rows: raise }))
    const res = callPopty(agent, 'POST', `/api/recording/take-review/${encodeURIComponent(voice)}/suspects?course=${encodeURIComponent(course)}`, bodyFile, 'kai')
    console.log(JSON.stringify({ raised: res.raised, alreadyOpen: res.alreadyOpen, clearedAlready: res.clearedAlready }))
  }
}

/** Judge one take against a population's yardsticks without disturbing the population's verdicts. */
function judgeOne(fake, population) {
  const pop = population.filter((r) => r.m).map((r) => ({ ...r, reasons: [], score: 0 }))
  pop.push(fake)
  judge(pop)
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1) })

module.exports = { measure, judge, syllables, T, FAULTS }
