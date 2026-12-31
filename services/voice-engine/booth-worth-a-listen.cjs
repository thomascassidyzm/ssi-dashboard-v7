/**
 * booth-worth-a-listen.cjs — the takes that got through the distance check only because an external plug-in
 * mic is now judged at -35 dB instead of -32 (Tom's Watson and Aran, 31 Dec 2026, cs #948).
 *
 * Such a take is filed as normal and the person recording is told nothing. A small note is kept beside
 * the audio store so Tom, Aran and Kai can hear them on the Problems page
 * (GET /api/recording/problems/worth-a-listen). Phones, built-in mics and mics we cannot name keep the -32 line, so they are
 * never marked. No database table: one JSON object per take, written once, never rewritten.
 *
 * A failed note never touches the take: noteTake swallows everything and is not awaited by the upload.
 */

'use strict'

const { isExternalMic, SETUP_VERDICT, RAW_SETUP_VERDICT } = require('./recordist-setup-check.cjs')

const PREFIX = 'booth-worth-a-listen/'
const READ_AT_ONCE = 8

/** { voicedDb, from, to } when this accepted take sits in the newly allowed band on a plug-in mic, else null. Pure. */
function markFor({ measures, device } = {}) {
  const db = measures && measures.voicedDb
  if (typeof db !== 'number' || !Number.isFinite(db) || !isExternalMic(device)) return null
  const from = RAW_SETUP_VERDICT.SPEECH_MIN_DB
  const to = SETUP_VERDICT.SPEECH_MIN_DB
  return db >= from && db < to ? { voicedDb: db, from, to } : null
}

/** Keep a note of a filed take when markFor says so. Resolves to the note's key or null; never throws. */
async function noteTake({ s3, logger = console, measures, device, voiceId, lineId, text, courseCode, audioId, s3Key, rawKey, now = new Date() }) {
  try {
    const mark = markFor({ measures, device })
    if (!mark || !voiceId || !s3Key) return null
    const at = now.toISOString()
    const key = `${PREFIX}${at}-${audioId}.json`
    await s3.putJsonObject(key, { at, voiceId, lineId: lineId || null, text: text || null, courseCode: courseCode || null, audioId, s3Key, rawKey: rawKey || null, ...mark })
    logger.log(`[BoothWorthAListen] voice=${voiceId} line=${lineId || '-'} voicedDb=${mark.voicedDb} key=${key}`)
    return key
  } catch (err) {
    logger.warn(`[BoothWorthAListen] note not kept for ${audioId} (take unaffected): ${err.message}`)
    return null
  }
}

/** The newest marked takes, one per line of each voice, newest first, each with a playable url. */
async function listMarks({ s3, limit = 200 }) {
  const objects = await s3.listObjects(PREFIX)
  // Keys start with the ISO time, so key order is time order.
  const keys = objects.map((o) => o.key || o.Key).filter((k) => k && k.endsWith('.json')).sort().reverse()
  const seen = new Set()
  const marks = []
  for (let i = 0; i < keys.length && marks.length < limit; i += READ_AT_ONCE) {
    const batch = await Promise.all(keys.slice(i, i + READ_AT_ONCE).map((k) => s3.getJsonObject(k)))
    for (const m of batch) {
      if (!m || marks.length >= limit) continue
      const line = `${m.voiceId}|${m.lineId || m.audioId}`
      if (seen.has(line)) continue
      seen.add(line)
      marks.push(m)
    }
  }
  return Promise.all(marks.map(async (m) => ({
    at: m.at, voiceId: m.voiceId, lineId: m.lineId, text: m.text, courseCode: m.courseCode, audioId: m.audioId, voicedDb: m.voicedDb,
    url: await s3.getAudioSignedUrl(null, 3600, { s3Key: m.s3Key }).catch(() => null),
  })))
}

module.exports = { PREFIX, markFor, noteTake, listMarks }
