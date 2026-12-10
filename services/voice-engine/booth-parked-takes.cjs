'use strict'
/**
 * A TAKE THAT REACHED POPTY IS NEVER LOST (cs #503, Kai 2026-12-10: "make sure they're still uploaded … sort
 * them out after"). When the take route would REFUSE a take for good (a 4xx verdict: nobody cast, unknown line,
 * wrong slot, changed text, setup lock, …), the bytes are parked in S3 instead, with what the booth meant them
 * for, and the booth is told "stored, parked" — so the phone may let go of it. Nothing is linked here: a parked
 * take is not a recorded line. Re-linking is a separate, later job that reads these manifests.
 *
 * Holding format (no schema): two S3 objects per take, under `booth-parked/<voiceId>/<YYYY-MM-DD>/<id>`:
 *   <id>.<ext>   the bytes exactly as the phone sent them
 *   <id>.json    { id, voiceId, lineId, text, mimeType, device, parkedAt, status, reason, error, audioKey }
 * List with s3.listObjects('booth-parked/<voiceId>/').
 *
 * Transient answers (408, 429, 5xx — e.g. 503 take_not_filed) are NOT parked: the phone keeps those and resends
 * until they file and link properly, which is better than parking.
 */
const crypto = require('crypto')

const PARK_PREFIX = 'booth-parked'

function shouldPark(status) {
  return status >= 400 && status < 500 && status !== 408 && status !== 429
}

function extFor(mimeType) {
  const m = String(mimeType || '').toLowerCase()
  if (m.includes('webm')) return 'webm'
  if (m.includes('ogg')) return 'ogg'
  if (m.includes('mp4') || m.includes('m4a') || m.includes('aac')) return 'm4a'
  if (m.includes('wav')) return 'wav'
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3'
  return 'bin'
}

function safe(part) {
  return String(part || 'unknown').replace(/[^A-Za-z0-9_.-]+/g, '_').slice(0, 120)
}

/** Store the take and its manifest. Throws if either write fails (the caller then sends the refusal as before). */
async function parkTake({ s3, voiceId, lineId, text, audioBase64, mimeType, device, status, body }) {
  const now = new Date()
  const id = `${now.toISOString().replace(/[:.]/g, '-')}-${crypto.randomBytes(4).toString('hex')}`
  const base = `${PARK_PREFIX}/${safe(voiceId)}/${now.toISOString().slice(0, 10)}/${id}`
  const audioKey = `${base}.${extFor(mimeType)}`
  const buffer = Buffer.from(String(audioBase64 || ''), 'base64')
  if (!buffer.length) throw new Error('no audio bytes to park')
  await s3.uploadRawTake({ key: audioKey, buffer, contentType: mimeType || 'application/octet-stream', metadata: { parked: '1', voiceId: safe(voiceId) } })
  const manifest = {
    id, voiceId, lineId: lineId == null ? null : String(lineId), text: text || null, mimeType: mimeType || null,
    device: device || null, bytes: buffer.length, parkedAt: now.toISOString(), status,
    reason: (body && body.reason) || null, error: (body && body.error) || null,
    courseCode: (body && body.courseCode) || null, role: (body && body.role) || null,
    audioKey, linked: false,
  }
  await s3.putJsonObject(`${base}.json`, manifest)
  return manifest
}

module.exports = { parkTake, shouldPark, PARK_PREFIX }
