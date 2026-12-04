/**
 * A TAKE THAT SOUNDS WORSE THAN THIS SPEAKER'S USUAL, SAID AT ONCE (cs #13·AO, 2 Dec 2026).
 *
 * Tom: "It's a real shame we didn't spot the poor quality of Catrin's recordings. Was there not a
 * warning sent?" There was not. Catrin's 1,754 takes of 24 Nov came off the laptop's own mic ~20 dB
 * noisier than her Blue Snowball sessions, and nothing compared a take with her own earlier ones:
 * the room gate (recording-upload-helpers refuseRoomQuality, cs #916) judges a take against ONE
 * estate-wide line (clean SNR 49 dB), set low enough to pass a plain phone mic (r-2026-10-31). Her
 * takes sat around 51 dB, above that line and ~23 dB under her own usual 74.
 *
 * So every take the room gate measures is ALSO compared with this speaker's own recent takes on a
 * plug-in mic: the median clean SNR (speech over floor) and the median floor of the last BASELINE_KEEP
 * such takes. A take whose clean SNR is more than DROP_DB worse (or whose floor alone rose past
 * FLOOR_ALONE_DB, cs #918) is FLAGGED: it still saves (the room gate is
 * the refusal; this is a warning, never a second gate), the booth says so on that take's answer, and
 * the owner's Watson is told once per speaker per ALERT_EVERY_MS.
 *
 * Measures are the room gate's own (recordist-setup-check measureTake on the RAW bytes), so nothing
 * new is measured and nothing is added to the take's audio path.
 *
 * THE SPEAKER, not the voice: human_catrinlliar_cym_n and human_catrinlliar_cym_s are one person on
 * one mic, so they share one baseline (speakerKeyFor).
 *
 * THE STORE is one small JSON object per speaker in S3, beside the sample gate's (no schema change):
 *   booth-take-quality/<speaker>.json  { takes: [{ at, floorDb, cleanSnrDb, device }] }
 * Only takes on a plug-in mic that were not themselves flagged join it, so a bad week cannot drag
 * the baseline down to meet it.
 *
 * PER SPEAKER AND PER KIND OF DEVICE (cs #21·AO, Tom 2 Dec: "some people are recording on iPhones,
 * which do need the voice processing to be reasonable - but anytime we're recording on a laptop with a
 * plugged-in mic, we should have no problems at all"). The baseline key is (speaker, deviceClass):
 *   plugged_in — a laptop or desktop. Judged against the speaker's own PLUG-IN-mic takes, and only those
 *                join it, so a built-in-mic take on a laptop (Catrin's 24 Nov) is still caught.
 *   phone      — an iPhone, iPad or Android. Judged against the speaker's own earlier PHONE takes, which
 *                is what join it; a phone is never held to a Snowball's numbers, nor a Snowball let off
 *                by a phone's. No seed: a phone baseline builds itself from MIN_BASELINE takes.
 * The class is the booth's `class:<name>` token in the device string (RecordistRoom micLabel); an older
 * booth without it is classed from the user agent the queue appends to the same string.
 * Store shape: { byClass: { plugged_in: [...], phone: [...] } }; a record from before this change keeps
 * its `takes` and they are read as plugged_in (every one of them joined on a plug-in mic).
 *
 * SEEDED for the two speakers this happened to, from the setup check's calibration of their own
 * accepted Snowball takes (recordist-setup-check.cjs, 2026-10-08: Aran median floor -83 / clean SNR
 * 67 over 13 takes, Catrin -87 / 74 over 18), so the check is live for them from the first take
 * rather than after five fresh ones. Every other speaker's baseline builds itself from their own
 * plug-in-mic takes and is used from the MIN_BASELINE-th.
 */

'use strict'

const { isRawCapture } = require('./recordist-setup-check.cjs')

const DROP_DB = 8
// A FLOOR THAT ROSE WHILE THE SPEECH ROSE WITH IT IS A LEVEL CHANGE, NOT A WORSE TAKE (cs #918, Aran 4 Dec
// 11:32Z). His raw Snowball takes that morning (cardioid, raw forced by #415) read floor -48 against the raw
// seed's -59.8 (+12 dB) with clean SNR 29.7-31.5 against 36.1 (-5 dB): the speech came up as far as the room
// did, so the take is as clean as ever, and all five of his sample takes were held. Clean SNR is the quality;
// a floor rise alone flags only past FLOOR_ALONE_DB. A wrong mic still drops the SNR (Catrin's 24 Nov
// built-in takes: 51 against 74) and a hiss-only or speechless take has next to none, so both are still caught.
const FLOOR_ALONE_DB = 2 * DROP_DB
// A RAW PLUG-IN MIC MOVES MORE WITH DISTANCE (cs #929, Aran 4 Dec 12:13Z). Opened raw there is no gain
// control, so a few cm further from the Snowball lowers the speech and the clean SNR with it. His raw takes
// that lunchtime read clean SNR 26.5-28 against the Oct raw seed's 36.1 (drop 8.1-9.6) on floor -48, every
// one inside the raw setup lines (SNR >= 24, floor <= -46), and the sample review held 3 of 5. Raw is judged
// on a 12 dB drop: the seed less 12 is the raw setup line itself, so a hiss-only take (SNR near 0) and a
// wrong mic (a built-in mic is never the raw plug-in class) are still caught.
const RAW_DROP_DB = 12
const BASELINE_KEEP = 30
const MIN_BASELINE = 5
const ALERT_EVERY_MS = 30 * 60 * 1000
const FLAG_KEEP_MS = 10 * 60 * 1000

// The same words the server's room gate uses for a laptop's own mic (recording-upload-helpers BUILT_IN_MIC),
// plus phones' own mics: a take on one of these is compared, never learned from.
const NOT_PLUGGED = /\b(internal mic|internal|built-in|builtin|macbook|imac|iphone microphone|microphone array|airpods|bluetooth|hands-?free)\b/i

// Raw plug-in-mic seed (cs #907): measureTake on the raw bytes of 90 of Aran's accepted 21-28 Oct cym_n
// takes, Blue Snowball, capture:pro ec0 ns0 agc0 -- median floor -59.8, clean SNR 36.1.
const SEED_RAW_BASELINES = Object.freeze({
  aran: Object.freeze({ floorDb: -59.8, cleanSnrDb: 36.1, n: 90, basis: 'raw Blue Snowball takes 21-28 Oct 2026 (cs #907)' }),
})

const SEED_BASELINES = Object.freeze({
  aran: Object.freeze({ floorDb: -83, cleanSnrDb: 67, n: 13, basis: 'recordist-setup-check calibration 2026-10-08, Blue Snowball USB' }),
  catrinlliar: Object.freeze({ floorDb: -87, cleanSnrDb: 74, n: 18, basis: 'recordist-setup-check calibration 2026-10-08' }),
})

// Who is told: the person who runs that language's recordings. Welsh is Aran's; anything else Tom's.
function ownerFor(voiceId) {
  return /_cym(_|$)/.test(String(voiceId || '')) ? 'aran' : 'tom'
}

/** human_catrinlliar_cym_n -> catrinlliar. A voice id of any other shape is its own speaker. Pure. */
function speakerKeyFor(voiceId) {
  const m = /^human_([a-z0-9]+)_/i.exec(String(voiceId || ''))
  return m ? m[1].toLowerCase() : String(voiceId || '')
}

function isPluggedDevice(device) {
  const d = String(device || '')
  // The provenance string is "<mic label> · capture:… · got:…"; only the label decides.
  const label = d.split(' · ')[0].replace(/^\s*(default|communications)\s*-\s*/i, '').trim()
  return !!label && !NOT_PLUGGED.test(label)
}

// plugged_in_raw (cs #907): a plug-in mic opened raw (recordist-setup-check isRawCapture) reads ~20 dB
// noisier than the same mic processed, so it keeps its own baseline: judged against the speaker's own raw
// takes, never the processed Snowball seed (every raw take would read as a bad week and none would join).
const DEVICE_CLASSES = Object.freeze(['plugged_in', 'phone', 'plugged_in_raw'])
const PHONE_UA = /\b(iPhone|iPad|iPod|Android|Mobile)\b/
const WIRELESS = /\b(airpods|bluetooth|hands-?free)\b/i

/** 'phone' | 'plugged_in' for one take's device string. Pure. */
function deviceClassOf(device) {
  const d = String(device || '')
  const token = /\bclass:(phone|plugged_in)\b/.exec(d)
  const base = token ? token[1] : (PHONE_UA.test(d) ? 'phone' : 'plugged_in')
  return base === 'plugged_in' && isRawCapture(d) ? 'plugged_in_raw' : base
}

/** May a take that was not flagged join its class's baseline? Pure. */
function joinsBaseline(device, deviceClass) {
  if (deviceClass === 'phone') {
    const label = String(device || '').split(' · ')[0]
    return !WIRELESS.test(label)
  }
  return isPluggedDevice(device)
}

/** The stored takes for one class, reading a pre-class record's `takes` as plugged_in. Pure. */
function takesFor(record, deviceClass) {
  if (!record) return []
  if (record.byClass && Array.isArray(record.byClass[deviceClass])) return record.byClass[deviceClass]
  if (deviceClass === 'plugged_in' && Array.isArray(record.takes)) return record.takes
  return []
}

const median = (xs) => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b)
  if (!s.length) return null
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/** The speaker's baseline for one class of device, or null when there is not enough yet. Pure. */
function baselineFrom(record, speaker, deviceClass = 'plugged_in') {
  const takes = takesFor(record, deviceClass)
  if (takes.length >= MIN_BASELINE) {
    return { floorDb: median(takes.map(t => t.floorDb)), cleanSnrDb: median(takes.map(t => t.cleanSnrDb)), n: takes.length, basis: deviceClass === 'phone' ? 'own recent phone takes' : 'own recent plug-in-mic takes', deviceClass }
  }
  // The seeds are Snowball calibrations: plug-in only, never a phone's yardstick.
  if (deviceClass === 'plugged_in_raw') return SEED_RAW_BASELINES[speaker] ? { ...SEED_RAW_BASELINES[speaker], deviceClass } : null
  return deviceClass === 'plugged_in' && SEED_BASELINES[speaker] ? { ...SEED_BASELINES[speaker], deviceClass } : null
}

/**
 * Judge one take against a baseline. Pure.
 * Returns { flagged, snrDropDb, floorRiseDb } (numbers rounded to 0.1 dB), or null if it cannot be judged.
 */
function judgeTake(measures, baseline, dropDb = (baseline && baseline.deviceClass === 'plugged_in_raw') ? RAW_DROP_DB : DROP_DB) {
  if (!measures || !baseline || !Number.isFinite(measures.cleanSnrDb) || !Number.isFinite(measures.floorDb)) return null
  const r1 = (n) => Math.round(n * 10) / 10
  const snrDropDb = r1(baseline.cleanSnrDb - measures.cleanSnrDb)
  const floorRiseDb = r1(measures.floorDb - baseline.floorDb)
  return { flagged: snrDropDb > dropDb || floorRiseDb > FLOOR_ALONE_DB, snrDropDb, floorRiseDb }
}

function speakerMessage(verdict, device, deviceClass = 'plugged_in') {
  const worse = Math.round(Math.max(verdict.snrDropDb, verdict.floorRiseDb))
  if (deviceClass === 'phone') return `That take saved, but it sounds about ${worse} dB noisier than your usual recordings on your phone. Move somewhere quieter and hold the phone at reading distance.`
  const lead = `That take saved, but it sounds about ${worse} dB noisier than your usual recordings.`
  if (device && !isPluggedDevice(device)) return `${lead} It came through this device's own mic: if you have your plug-in mic, plug it in and the booth will switch to it.`
  return `${lead} Check your plug-in mic is connected and close to you, and that the room is quiet.`
}

const keyFor = (speaker) => `booth-take-quality/${encodeURIComponent(speaker)}.json`

/**
 * The checker. One per process: it keeps each speaker's record in memory and writes through to S3,
 * one write at a time per speaker, so two takes uploading together cannot drop each other's entry.
 */
function createTakeQualityDrift({ s3, notify = defaultNotify, now = () => Date.now(), logger = console } = {}) {
  const cache = new Map()
  const chains = new Map()
  const lastAlert = new Map()
  const flags = new Map() // rawKey -> { qualityDrop, at }

  async function load(speaker) {
    if (cache.has(speaker)) return cache.get(speaker)
    let rec = null
    try { rec = s3 && typeof s3.getJsonObject === 'function' ? await s3.getJsonObject(keyFor(speaker)) : null } catch (e) { logger.warn(`[TakeQuality] could not read ${speaker}: ${e.message}`) }
    // One shape in memory: byClass. A pre-class record's takes were all plug-in takes.
    const byClass = {}
    for (const c of DEVICE_CLASSES) byClass[c] = takesFor(rec, c).slice()
    rec = { byClass }
    cache.set(speaker, rec)
    return rec
  }

  function serial(speaker, fn) {
    const prev = chains.get(speaker) || Promise.resolve()
    const next = prev.then(fn, fn)
    chains.set(speaker, next.catch(() => {}))
    return next
  }

  /**
   * Check one measured take. Never throws, never refuses. Returns the qualityDrop body for the booth
   * ({ message, snrDropDb, floorRiseDb, baseline }) or null.
   */
  function checkTake({ voiceId, measures, device = null, rawKey = null, audioId = null }) {
    if (!voiceId || !measures) return Promise.resolve(null)
    const speaker = speakerKeyFor(voiceId)
    const deviceClass = deviceClassOf(device)
    // The verdict is answered BEFORE the baseline is saved (cs #938): the save is an S3 round trip
    // the take never needed to wait on. It still runs inside this speaker's serial chain, so two
    // takes' saves cannot overtake each other.
    let answer
    const answered = new Promise((resolve) => { answer = resolve })
    serial(speaker, async () => {
      const rec = await load(speaker)
      const baseline = baselineFrom(rec, speaker, deviceClass)
      const verdict = judgeTake(measures, baseline)
      const saveBaseline = joinsBaseline(device, deviceClass) && !(verdict && verdict.flagged)
      if (saveBaseline) {
        rec.byClass[deviceClass] = [{ at: new Date(now()).toISOString(), floorDb: measures.floorDb, cleanSnrDb: measures.cleanSnrDb, device: String(device).split(' · ')[0] }, ...rec.byClass[deviceClass]].slice(0, BASELINE_KEEP)
      }
      answer(verdictBody(verdict, baseline))
      if (saveBaseline) {
        try { if (s3 && typeof s3.putJsonObject === 'function') await s3.putJsonObject(keyFor(speaker), rec) } catch (e) { logger.warn(`[TakeQuality] could not save ${speaker}: ${e.message}`) }
      }
    }).catch((e) => { logger.warn(`[TakeQuality] check failed for ${voiceId}: ${e && e.message}`); answer(null) })
    return answered

    function verdictBody(verdict, baseline) {
      if (!verdict || !verdict.flagged) return null
      const qualityDrop = {
        message: speakerMessage(verdict, device, deviceClass),
        deviceClass,
        snrDropDb: verdict.snrDropDb,
        floorRiseDb: verdict.floorRiseDb,
        baseline: { floorDb: baseline.floorDb, cleanSnrDb: baseline.cleanSnrDb, n: baseline.n, basis: baseline.basis, deviceClass },
        take: { floorDb: measures.floorDb, cleanSnrDb: measures.cleanSnrDb },
      }
      logger.warn(`[TakeQuality] FLAGGED ${voiceId} take ${audioId || rawKey || '?'}: clean SNR ${measures.cleanSnrDb} vs usual ${baseline.cleanSnrDb}, floor ${measures.floorDb} vs ${baseline.floorDb}, device ${device || 'unknown'}`)
      if (rawKey) {
        flags.set(rawKey, { qualityDrop, at: now() })
        for (const [k, v] of flags) if (now() - v.at > FLAG_KEEP_MS) flags.delete(k)
      }
      const last = lastAlert.get(speaker) || { at: -Infinity, count: 0 }
      last.count += 1
      if (now() - last.at >= ALERT_EVERY_MS) {
        const text = `Popty booth: ${voiceId}'s takes sound much worse than their usual (latest: clean SNR ${measures.cleanSnrDb} dB against their usual ${baseline.cleanSnrDb}, floor ${measures.floorDb} against ${baseline.floorDb} dBFS; ${last.count} flagged take${last.count === 1 ? '' : 's'} since the last notice). Mic: ${String(device || 'not recorded').split(' · ')[0]}. The takes saved; the speaker was told on screen. Worth a word with them before the session goes on.`
        lastAlert.set(speaker, { at: now(), count: 0 })
        Promise.resolve().then(() => notify({ toPerson: ownerFor(voiceId), text, relay: 'booth-take-quality' })).catch((e) => logger.warn(`[TakeQuality] notice not sent: ${e && e.message}`))
      } else {
        lastAlert.set(speaker, last)
      }
      return qualityDrop
    }
  }

  /**
   * THE 5-TAKE PREVIEW, MEASURED (cs #21·AO). Judge one sample take against the same (speaker, class)
   * baseline, read-only: nothing joins the baseline and nobody is notified from here (the take's own
   * upload already did both). Returns { checked, flagged, snrDropDb, floorRiseDb, baseline } or
   * { checked: false }. Never throws.
   */
  async function judgeSample({ voiceId, measures, deviceClass }) {
    if (!voiceId || !measures || !DEVICE_CLASSES.includes(deviceClass)) return { checked: false }
    try {
      const speaker = speakerKeyFor(voiceId)
      const rec = await load(speaker)
      const baseline = baselineFrom(rec, speaker, deviceClass)
      const verdict = judgeTake(measures, baseline)
      if (!verdict) return { checked: false }
      return { checked: true, ...verdict, baseline: { floorDb: baseline.floorDb, cleanSnrDb: baseline.cleanSnrDb, n: baseline.n, basis: baseline.basis, deviceClass } }
    } catch (e) {
      logger.warn(`[TakeQuality] sample judge failed for ${voiceId}: ${e && e.message}`)
      return { checked: false }
    }
  }

  /** The flag a take's upload raised, by its raw key, for the booth route to put on its answer. */
  function flagFor(rawKey) {
    const f = rawKey ? flags.get(rawKey) : null
    return f ? f.qualityDrop : null
  }

  return { checkTake, judgeSample, flagFor }
}

/** A notice into the owner's own Watson room, with the cron fleet's identity (the tts-spend-guard tellPerson shape). Fail-soft. */
async function defaultNotify({ toPerson, text, relay }) {
  if (process.env.VITEST || process.env.TAKE_QUALITY_ALERTS === '0') return
  const surface = process.env.CS_SURFACE || 'http://localhost:4317'
  let headers = { 'Content-Type': 'application/json' }
  try { headers = { ...headers, ...require('/home/tomcassidy/command-surface/ops/cs-cron-identity.js').identityHeaders(surface) } } catch { /* fail-soft */ }
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000)
  try { await fetch(`${surface}/api/surface-notice`, { method: 'POST', headers, body: JSON.stringify({ toPerson, text, relay }), signal: ctl.signal }) } finally { clearTimeout(t) }
}

let shared = null
/** The process's one checker (production-api and the booth route share it). */
function sharedTakeQualityDrift(opts = {}) {
  if (!shared) shared = createTakeQualityDrift(opts)
  return shared
}

module.exports = {
  DROP_DB, FLOOR_ALONE_DB, BASELINE_KEEP, MIN_BASELINE, SEED_BASELINES, SEED_RAW_BASELINES, DEVICE_CLASSES,
  speakerKeyFor, isPluggedDevice, deviceClassOf, joinsBaseline, takesFor, baselineFrom, judgeTake, speakerMessage, ownerFor,
  createTakeQualityDrift, sharedTakeQualityDrift,
}
