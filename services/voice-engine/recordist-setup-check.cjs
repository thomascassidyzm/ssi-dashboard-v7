/**
 * recordist-setup-check.cjs — the 10-phrase SETUP CHECK every voice artist
 * submits before the full script is open to them (Tom's ruling
 * r-2026-10-07-every-voice-artist-submits-a-10; job #838).
 *
 * HOW IT RIDES THE EXISTING SURFACE. A setup check is a per-artist RECORDING
 * PACK (clone-source-pack.cjs): ten real lines of THEIR OWN script, read on the
 * ordinary booth screen at /r/pack-setup-<voiceId>, stored as raw bytes under
 * clone-source/setup-<voiceId>/ and never touching course_audio or any slot.
 * Using their own script, rather than a canned paragraph, is the point: the
 * sample is read the way the real session will be read, on the setup the real
 * session will use.
 *
 * ONE ROW PER ARTIST (recordist_setup_checks). Row present and status <>
 * 'approved' = the full script is locked for that artist (the take route
 * answers 423; the booth shows the setup card instead of Start). The row is
 * created by an admin; the artist submits; an admin approves or asks again.
 *
 *   open → submitted → approved | changes → (any new take) open → ...
 *
 * THE DEVICE comes from the existing per-take capture: the booth already sends
 * the microphone label, capture profile, constraints it got and the browser,
 * and recordPackTake hands that string to us per take.
 *
 * MEASUREMENTS are ffmpeg astats on the stored bytes — peak, loudness, the
 * quietest stretch (noise floor) and the bass and treble weight — computed at
 * review time, so they cost nothing until somebody looks.
 */

'use strict'

const { spawn } = require('child_process')
const { writeFile, unlink, mkdtemp } = require('fs/promises')
const os = require('os')
const path = require('path')
const { extForMime } = require('./clone-source-store.cjs')

const SETUP_PACK_PREFIX = 'pack-setup-'
const SETUP_PHRASE_COUNT = 10
// Tom 2026-10-07 (#848): "It should accept anything past 5 phrases." The pack is still
// TEN lines; Submit needs only this many takes. The client mirrors it (RecordistRoom.vue).
const SETUP_MIN_SUBMIT = 5
const SETUP_STATUSES = Object.freeze(['open', 'submitted', 'approved', 'changes'])

const packIdFor = (voiceId) => `setup-${voiceId}`
const packVoiceIdFor = (voiceId) => `${SETUP_PACK_PREFIX}${voiceId}`
const voiceIdFromPackVoiceId = (pv) => (typeof pv === 'string' && pv.startsWith(SETUP_PACK_PREFIX) ? pv.slice(SETUP_PACK_PREFIX.length) : null)

/** The script is locked for this artist while a check exists and is not approved. */
const locksScript = (row) => !!row && row.status !== 'approved'

/**
 * Ten lines spread across the artist's own script: sorted by length and taken at
 * even quantiles, so the sample holds a short line, a long line and everything
 * between — what a setup actually has to cope with. Lines too short or too long
 * to be a fair read are left out first. Pure.
 */
/** A setup check is TEN phrases or it is not created: 3-9 lines is not the agreed sample (job #844). */
function isFullSetupSample(phrases) { return Array.isArray(phrases) && phrases.length >= SETUP_PHRASE_COUNT }

/** How many takes a submit is still short of SETUP_MIN_SUBMIT (0 = may submit). Pure. */
function setupSubmitShortfall(takenCount) { return Math.max(0, SETUP_MIN_SUBMIT - (takenCount || 0)) }

function pickSetupPhrases(lines, count = SETUP_PHRASE_COUNT) {
  const seen = new Set()
  const usable = []
  for (const l of lines || []) {
    const text = String(l.text || '').trim()
    if (!text || seen.has(text)) continue
    seen.add(text)
    if (text.length >= 18 && text.length <= 160) usable.push({ id: null, text })
  }
  usable.sort((a, b) => a.text.length - b.text.length || a.text.localeCompare(b.text))
  if (usable.length <= count) return usable.map((p, i) => ({ id: `p${String(i + 1).padStart(2, '0')}`, text: p.text }))
  const out = []
  for (let i = 0; i < count; i += 1) {
    out.push(usable[Math.round((i * (usable.length - 1)) / (count - 1))])
  }
  return out.map((p, i) => ({ id: `p${String(i + 1).padStart(2, '0')}`, text: p.text }))
}

/** What the ARTIST may see of the automatic verdict: pass/retry and the hints, only while the check waits on us. */
function isMeasuredVerdict(v) {
  // 'unmeasured' and legacy stored passes judged on fewer than RECURS_MIN_TAKES takes are never shown: no false "sounds good".
  return !!v && v.verdict !== 'unmeasured' && v.judged >= SETUP_VERDICT.RECURS_MIN_TAKES
}

function artistVerdict(row) {
  const v = row && row.status === 'submitted' && row.metrics && row.metrics.verdict
  return isMeasuredVerdict(v) ? { verdict: v.verdict, reasons: v.reasons || [] } : null
}

/** The pack object clone-source's surface code understands. */
function packFromRow(row, { displayName, languageName } = {}) {
  const phrases = Array.isArray(row.phrases) ? row.phrases : []
  return {
    id: packIdFor(row.voice_id),
    voiceId: packVoiceIdFor(row.voice_id),
    displayName: displayName || row.voice_id,
    title: 'Setup check — 10 phrases',
    autoAdvance: true,
    language: row.language,
    languageName: languageName || row.language,
    setup: { voiceId: row.voice_id, status: row.status, note: row.review_note || null, autoVerdict: artistVerdict(row) },
    items: phrases.map((p, i) => ({
      id: p.id,
      order: i + 1,
      title: `Phrase ${i + 1} of ${phrases.length}`,
      text: p.text,
      note: 'Read it the way you will read the real script, on the setup you will really use.',
      maxSeconds: 60,
    })),
  }
}

function parseAstats(stderr) {
  // The "Overall" block is last; take the final occurrence of each key.
  const last = (re) => { const m = [...stderr.matchAll(re)]; return m.length ? parseFloat(m[m.length - 1][1]) : null }
  return {
    peak: last(/Peak level dB:\s*(-?[\d.]+|-inf)/g),
    rms: last(/RMS level dB:\s*(-?[\d.]+|-inf)/g),
    trough: last(/RMS t(?:r|hr)ough dB:\s*(-?[\d.]+|-inf)/g),
  }
}

function runFfmpeg(file, filter, exec = spawn) {
  return new Promise((resolve) => {
    const p = exec('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', filter, '-f', 'null', '-'])
    let err = ''
    p.stderr && p.stderr.on('data', (d) => { err += d })
    p.on('error', () => resolve(null))
    p.on('close', () => resolve(err))
  })
}

const round1 = (n) => (Number.isFinite(n) ? Math.round(n * 10) / 10 : null)

// ── THE AUTOMATIC VERDICT (job #435, Tom 2026-10-08) ─────────────────────────
// "work out if the general waveform shape and the signal-to-noise ratio was good,
// we could then say, 'Yep, this is fine.'" Two outcomes only: pass, or try again
// with ONE plain hint. A false fail irritates someone doing us a favour; a false
// pass is seen by the admin anyway -> every threshold below sits well clear of the
// worst ACCEPTED take, and ambiguity resolves to pass.
//
// CALIBRATED 2026-10-08 on the RAW stored bytes (webm/opus, as the booth uploads
// them -- the same bytes a setup check holds) of 63 real accepted takes:
//   Dan   (human_dan_cym_s, latest 24, iPhone, NS off / AGC off / EC on)
//   Aran  (human_aran_cym_n, 13, Blue Snowball USB, NS on / AGC on)
//   Catrin(human_catrinlliar_cym_n, 18) and Tom's 8 test takes on the Phone? settings
//   (human_tom_zzz, 2026-10-08 ~11:02Z). Tom: Aran's and Dan's are "absolutely fine".
// Observed per-take distributions (min / median / max), 20 ms RMS windows, 16 kHz mono:
//   floorDb  (10th-percentile window)      Aran -100/-83/-80  Dan -94/-92/-84  Catrin -90/-87/-83  Tom -120/-120/-120
//   speechDb (loudest 500 ms)              Aran -23/-16/-10   Dan -21/-17/-16  Catrin -16/-14/-6   Tom -20/-16/-13
//   cleanSnrDb (speech - floor)            Aran 61/67/90      Dan 67/74/76     Catrin 70/74/77    Tom 100/104/107
//   clipFrac (% of samples >= 0.99 FS)     all 0 except Catrin max 0.021, Tom max 0.011
// The hard floor of the evidence: the booth uploads opus, which gates silence, so a
// quiet-room floor reads -80 or lower and a RAW take can only reveal rooms that are
// clearly noisy. That is the intent -- the check catches the clear cases.
// NOT in the verdict (accepted takes break them, so they would false-fail): lead/trail
// silence (Dan has takes that start at 0.00 s or end at 0.00 s), digital-silence gating
// (opus gates 40-60% of windows in Dan's own accepted takes) and level pumping. They are
// measured and shown to the admin only.
const SETUP_VERDICT = Object.freeze({
  /** Floor louder than this = a noisy room. Worst accepted: -80. */
  NOISE_FLOOR_MAX_DB: -60,
  /** Speech less than this far above the floor = noisy or far. Worst accepted: 61.
   *  49 (cs #916, 2 Dec): between the two things Tom's ear has ruled on — Catrin's health-pod takes, heard
   *  without complaint (noisiest 50.8 as served; raw reads the same or higher), and Aran's 1 Dec Miliwn a
   *  Mwy takes, flagged (cleanest 45.4 served, at most ~48 raw). The room gate refuses on this line too. */
  CLEAN_SNR_MIN_DB: 49,
  /** Loudest half-second (a shorter word: its voice alone, voicedDb) quieter than this = too far from the mic. Worst accepted: -23. */
  SPEECH_MIN_DB: -32,
  /** More than this % of samples at full scale = audible clipping. Worst accepted: 0.021. */
  CLIP_FRAC_MAX_PCT: 0.1,
  /** A problem counts only if it recurs: this share of the measured takes, and at least MIN_TAKES of them. */
  RECURS_SHARE: 0.3,
  RECURS_MIN_TAKES: 2,
})
// RAW CAPTURE ON A PLUG-IN MIC (cs #907, Aran YES 4 Dec 2026). SETUP_VERDICT above was calibrated on
// takes the browser had PROCESSED (noise suppression / echo cancel on, opus gating the gaps), whose quiet
// floor reads -80 or lower. A plug-in mic opened raw (#415: got:ec0ns0agc0) shows the room and the mic's
// own hiss as they are, so the same room reads ~20 dB higher. Measured with measureTake on the RAW stored
// bytes of 90 of Aran's own accepted cym_n takes, 21-28 Oct 2026, Blue Snowball, capture:pro ec0 ns0 agc0
// (the sessions he and Tom treat as his good sound): floor -69.2 / -59.8 / -50.5, speech -28.4 worst,
// clean SNR 27.8 / 36.1 / 46.7 (min / median / max), clipping 0. His five refused 3 Dec raw takes:
// floor -64.8..-62.4, SNR 37.4..39.8 -- inside that spread. So raw takes are judged on their own lines,
// set clear of the worst accepted raw take as SETUP_VERDICT's are; clipping is unchanged (raw does not move it). A floor above -46 dBFS or SNR under 24 on a raw plug-in mic is still a noisy
// room and is still refused. Phones and built-in mics never qualify: they keep SETUP_VERDICT.
const RAW_SETUP_VERDICT = Object.freeze({
  ...SETUP_VERDICT,
  /** Worst accepted raw: -50.5. */
  NOISE_FLOOR_MAX_DB: -46,
  /** Worst accepted raw: 27.8. */
  CLEAN_SNR_MIN_DB: 24,
  /** QUIET IS MENDED BY MASTERING, DISTANCE IS NOT (cs #948, Tom 31 Dec 2026). The booth set aside 59 of Aran's
   *  single words that night, all read as 'far', quietest voice -33.9 against -31.8 for the worst accepted. Mastered
   *  as filing masters them, their background and echo tail sit with the accepted takes. So the line moves below them.
   *  It stays as the stand-in for distance: the echo measures tried did not separate near from far on short words.
   *  Unproven on a real far take until the mic-distance-test pack has been read at one metre. */
  SPEECH_MIN_DB: -35,
})
// Opened raw, but nothing in its name proves it is external: the raw noise lines, the ordinary distance line.
const RAW_UNPROVEN_VERDICT = Object.freeze({ ...RAW_SETUP_VERDICT, SPEECH_MIN_DB: SETUP_VERDICT.SPEECH_MIN_DB })

// The take's provenance string (RecordistRoom micLabel): "<mic label> · capture:<p> · got:ec#ns#agc#@#k · class:<c> · <UA>".
// A PLUG-IN MIC IS KNOWN BY WHAT IT IS, NOT BY ONE PROCESSING BIT (cs #965·AO, Aran 4 Dec 14:12 UK). The
// capture settings are Tom's side and move (cs #962 took noise suppression off, bc64d04b4 put it back on
// 4 Dec 13:55 UK); when RAW_GOT matched only ns0, Aran's Snowball takes (got:ec0ns1agc0) fell back to the
// processed lines and the 8 Oct processed seed and three of his five were held. So: a plug-in label, not a
// phone, not a built-in/wireless mic, echo cancel off and AGC off, whatever the noise-suppression bit says.
// The ns bit only picks the baseline it is judged against (plugInCaptureClass), so ns-on takes and raw
// takes never share a yardstick.
const RAW_GOT = /(^| · )got:ec0ns([01])agc0@/
const NOT_PLUG_IN_MIC = /\b(internal|built-in|builtin|macbook|imac|iphone|microphone array|airpods|bluetooth|hands-?free)\b/i
const PHONE_DEVICE = /\bclass:phone\b|\b(iPhone|iPad|iPod|Android|Mobile)\b/

/** 'plugged_in_raw' (ns off) | 'plugged_in_raw_ns' (ns on) for a plug-in mic opened with EC and AGC off, else null. Pure. */
function plugInCaptureClass(device) {
  const d = String(device || '')
  const m = RAW_GOT.exec(d)
  if (!m || PHONE_DEVICE.test(d)) return null
  const label = d.split(' · ')[0].replace(/^\s*(default|communications)\s*-\s*/i, '').trim()
  if (!label || NOT_PLUG_IN_MIC.test(label)) return null
  return m[2] === '1' ? 'plugged_in_raw_ns' : 'plugged_in_raw'
}

/** Did this take come off a plug-in mic with echo cancel and AGC off (any ns)? Pure. */
function isRawCapture(device) {
  return plugInCaptureClass(device) !== null
}

// THE -35 LINE NEEDS PROOF THE MIC IS EXTERNAL (Kai's Watson, 31 Dec 2026, cs #948). plugInCaptureClass only rules out
// names known to be built in, so "Default", "Microphone" or "Realtek Audio" pass it. Here the name itself must say USB,
// carry a USB id ("NEOM USB (0d8c:0014)") or name a maker of plug-in mics. A laptop's camera and its Realtek sound chip
// can say USB while built in, so they never count. Anything unrecognised keeps -32.
const EXTERNAL_MIC = /\bUSB\b|\([0-9a-f]{4}:[0-9a-f]{4}\)|\b(snowball|yeti|neom|r[oø]de|samson|shure|focusrite|scarlett|audio-technica|hyperx|elgato)\b/i
const BUILT_IN_USB = /camera|webcam|\buvc\b|facetime|realtek/i

/** Is this take off a mic whose own name proves it is an external plug-in one, opened raw? Pure. */
function isExternalMic(device) {
  const label = String(device || '').split(' · ')[0]
  return isRawCapture(device) && EXTERNAL_MIC.test(label) && !BUILT_IN_USB.test(label)
}

/** The verdict lines for one take, from its provenance string. Pure. */
function verdictThresholdsFor(device) {
  if (!isRawCapture(device)) return SETUP_VERDICT
  return isExternalMic(device) ? RAW_SETUP_VERDICT : RAW_UNPROVEN_VERDICT
}

// 3: clipFracPct stored unrounded (job #443); v2 takes kept the rounded value, so they must be remeasured.
const MEASURE_VERSION = 3

const SETUP_HINTS = Object.freeze({
  clipping: 'Your voice is clipping: speak a touch quieter or move back slightly.',
  noise: 'Too much room noise: move to a quieter room, get closer to the mic, and set it to cardioid (the heart symbol), not omni.',
  far: 'Quite far from the mic: get closer (about a hand\'s width) and set it to cardioid (the heart symbol), not omni.',
})

const FLOOR_WINDOW = 320 // 20 ms at 16 kHz

// A SHORT WORD IS JUDGED ON ITS VOICE, NOT ON THE SILENCE ROUND IT (cs #948, 31 Dec 2026). speechDb averages the
// loudest 500 ms; "hat" has about 250 ms of voice, so the rest of that half second is silence and the word reads up
// to 4 dB further away than a sentence at the same distance. Of Aran's single English words on 31 Dec the booth set
// aside 19 of 34 with under 0.5 s of voice and 1 of 43 with over 0.7 s, at the same mic and the same peak level.
// So 'far' alone reads voicedDb: the voice windows only (within 15 dB of the loudest window), when there are fewer
// than 25 of them. With 25 or more it IS speechDb, so longer takes are judged exactly as before. Never fewer than
// 10 windows, so a click or a knock cannot pass for a close voice. The noise rule keeps speechDb.
const VOICED_BELOW_LOUDEST_DB = 15
const VOICED_MIN_WINDOWS = 10

/**
 * Waveform health of one take from its decoded samples (mono floats, -1..1). Pure.
 * floorDb is the 10th-percentile 20 ms window; speechDb the mean power of the loudest
 * 25 windows (500 ms) -- a one-word take still has half a second of voice.
 */
function analyseSamples(x, rate = 16000) {
  const w = Math.max(1, Math.round(rate * 0.02))
  const n = Math.floor(x.length / w)
  if (n < 10) return null
  let clipped = 0
  for (let i = 0; i < x.length; i += 1) if (Math.abs(x[i]) >= 0.99) clipped += 1
  const tr = new Array(n)
  for (let k = 0; k < n; k += 1) {
    let sum = 0
    for (let i = 0; i < w; i += 1) { const v = x[k * w + i]; sum += v * v }
    tr[k] = 10 * Math.log10(sum / w + 1e-12)
  }
  const sorted = [...tr].sort((a, b) => a - b)
  const floorDb = sorted[Math.floor(0.1 * (n - 1))]
  const top = sorted.slice(-Math.min(25, n))
  const speechDb = 10 * Math.log10(top.reduce((a, v) => a + 10 ** (v / 10), 0) / top.length)
  const loudest = sorted[n - 1]
  const voiced = Math.max(VOICED_MIN_WINDOWS, top.filter((v) => v >= loudest - VOICED_BELOW_LOUDEST_DB).length)
  const voice = top.slice(-voiced)
  const voicedDb = 10 * Math.log10(voice.reduce((a, v) => a + 10 ** (v / 10), 0) / voice.length)
  const active = speechDb - 25
  const first = tr.findIndex((v) => v > active)
  let last = -1
  for (let k = n - 1; k >= 0; k -= 1) if (tr[k] > active) { last = k; break }
  return {
    floorDb: round1(floorDb),
    speechDb: round1(speechDb),
    voicedDb: round1(voicedDb),
    cleanSnrDb: round1(speechDb - floorDb),
    clipFracPct: (100 * clipped) / x.length,
    clippedSamples: clipped,
    leadSec: first < 0 ? null : Math.round(first * 2) / 100,
    trailSec: last < 0 ? null : Math.round((n - 1 - last) * 2) / 100,
    gatedShare: Math.round((100 * tr.filter((v) => v < -85).length) / n) / 100,
  }
}

function decodeMono16k(file, exec = spawn) {
  return new Promise((resolve) => {
    const p = exec('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'])
    const chunks = []
    p.stdout && p.stdout.on('data', (d) => chunks.push(d))
    p.on('error', () => resolve(null))
    p.on('close', () => {
      const buf = Buffer.concat(chunks)
      const len = Math.floor(buf.length / 4)
      if (!len) return resolve(null)
      const out = new Float32Array(len)
      for (let i = 0; i < len; i += 1) out[i] = buf.readFloatLE(i * 4)
      resolve(out)
    })
  })
}

/**
 * Judge the setup takes. Input: measures by phrase id (or an array) as measureTake
 * returns them. Output {verdict:'pass'|'retry'|'unmeasured', reasons:[plain recordist lines],
 * perTake:[{id, flags:[...]}] , judged}. Takes with no new-style numbers are not
 * judged (unmeasurable is never failed), and fewer than RECURS_MIN_TAKES judged takes
 * is 'unmeasured' (never a pass: nothing was checked). Pure.
 */
function judgeSetupCheck(measuresByPhrase, T = SETUP_VERDICT) {
  const entries = Array.isArray(measuresByPhrase)
    ? measuresByPhrase.map((m, i) => [m && m.id != null ? m.id : String(i), m])
    : Object.entries(measuresByPhrase || {})
  const perTake = []
  const counts = { clipping: 0, noise: 0, far: 0 }
  for (const [id, m] of entries) {
    if (!m || !Number.isFinite(m.speechDb) || !Number.isFinite(m.floorDb)) continue
    const flags = []
    if (Number.isFinite(m.clipFracPct) && m.clipFracPct > T.CLIP_FRAC_MAX_PCT) flags.push('clipping')
    if (m.floorDb > T.NOISE_FLOOR_MAX_DB || m.cleanSnrDb < T.CLEAN_SNR_MIN_DB) flags.push('noise')
    const voiceLevel = Number.isFinite(m.voicedDb) ? m.voicedDb : m.speechDb // measures stored before voicedDb keep the old reading
    if (voiceLevel < T.SPEECH_MIN_DB) flags.push('far')
    for (const f of flags) counts[f] += 1
    perTake.push({ id, flags })
  }
  const judged = perTake.length
  const needed = Math.max(T.RECURS_MIN_TAKES, Math.ceil(T.RECURS_SHARE * judged))
  const reasons = []
  for (const key of ['clipping', 'noise', 'far']) {
    if (judged >= T.RECURS_MIN_TAKES && counts[key] >= needed) reasons.push(SETUP_HINTS[key])
  }
  if (judged < T.RECURS_MIN_TAKES) return { verdict: 'unmeasured', reasons: [], perTake, judged }
  return { verdict: reasons.length ? 'retry' : 'pass', reasons, perTake, judged }
}

/**
 * Level, noise and tone of one take. Null fields where ffmpeg could not say —
 * an unmeasurable take is shown unmeasured, never failed.
 *   levelDb   overall RMS (speech sits around -20 to -14 dBFS when healthy)
 *   peakDb    loudest sample (above -1 means it clipped)
 *   noiseDb   RMS of the quietest 50ms stretch — the room/mic floor
 *   snrDb     levelDb - noiseDb, the headline "how clean is it"
 *   bassDb    RMS below 250 Hz relative to overall (rumble / proximity boom)
 *   trebleDb  RMS above 4 kHz relative to overall (air, or hiss)
 */
async function measureTake(buffer, mimeType, { exec = spawn } = {}) {
  let dir = null
  let file = null
  try {
    dir = await mkdtemp(path.join(os.tmpdir(), 'setup-check-'))
    file = path.join(dir, `take.${extForMime(mimeType)}`)
    await writeFile(file, buffer)
    const stat = 'astats=measure_perchannel=none:measure_overall=Peak_level+RMS_level+RMS_trough'
    const [all, low, high, pcm] = await Promise.all([
      runFfmpeg(file, stat, exec),
      runFfmpeg(file, `lowpass=f=250,${stat}`, exec),
      runFfmpeg(file, `highpass=f=4000,${stat}`, exec),
      decodeMono16k(file, exec),
    ])
    if (all === null) return null
    const a = parseAstats(all)
    const lo = low === null ? {} : parseAstats(low)
    const hi = high === null ? {} : parseAstats(high)
    const rel = (band) => (Number.isFinite(band.rms) && Number.isFinite(a.rms) ? round1(band.rms - a.rms) : null)
    const wave = pcm ? analyseSamples(pcm) : null
    return {
      v: MEASURE_VERSION,
      ...(wave || {}),
      levelDb: round1(a.rms),
      peakDb: round1(a.peak),
      noiseDb: round1(a.trough),
      snrDb: Number.isFinite(a.rms) && Number.isFinite(a.trough) ? round1(a.rms - a.trough) : null,
      bassDb: rel(lo),
      trebleDb: rel(hi),
    }
  } catch {
    return null
  } finally {
    if (file) await unlink(file).catch(() => {})
  }
}

/**
 * What a take arriving on a setup pack does to the check's status. A take that
 * lands AFTER Submit (a queued upload finishing late) is attached to the check
 * but must never silently reset it: the artist was told "Submitted" (review
 * #854). Only a check the admin sent back for changes reopens, because the
 * artist is then re-recording on purpose. Approved is untouched.
 */
function statusAfterTake(status) {
  return status === 'changes' ? 'open' : status
}

module.exports = {
  statusAfterTake,
  SETUP_PACK_PREFIX,
  SETUP_PHRASE_COUNT,
  SETUP_MIN_SUBMIT,
  setupSubmitShortfall,
  isFullSetupSample,
  SETUP_STATUSES,
  packIdFor,
  packVoiceIdFor,
  voiceIdFromPackVoiceId,
  locksScript,
  pickSetupPhrases,
  packFromRow,
  measureTake,
  analyseSamples,
  artistVerdict,
  isMeasuredVerdict,
  judgeSetupCheck,
  SETUP_VERDICT,
  RAW_SETUP_VERDICT,
  isRawCapture,
  isExternalMic,
  plugInCaptureClass,
  verdictThresholdsFor,
  SETUP_HINTS,
  MEASURE_VERSION,
}
