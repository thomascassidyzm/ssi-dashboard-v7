'use strict'
/**
 * RAW COPY FIRST (cs #448, Kai 2026-12-16: "a recording is safe ONLY once it is on our server").
 *
 * On 9 Dec 1,539 of a recorder's takes were refused 403 before the take handler's own raw write, and the
 * phone (a private tab) let them go: lost for good. So now, the moment the booth key gate has admitted the
 * caller and the bytes are parsed, the untouched bytes go to raw/<uuid>.<ext> (the same key shape the
 * upload seam uses) and a sidecar goes to raw-intake/<voice>/<YYYY-MM-DD>/<uuid>.json. Both are written
 * BEFORE any cast, line, setup, enhancement, trim or verdict step, and neither depends on a later lookup.
 *
 * If the raw write fails the route answers 503 (retryable): the booth keeps the take and resends. The
 * route never answers 2xx without a stored raw copy.
 *
 * When the take is answered, the sidecar is rewritten with its outcome: { status, outcome: stored |
 * parked | refused | failed, reason, error, audioId, parkedKey }. That sidecar IS the refused-raw ledger
 * (no schema): tools/recording/file-refused-raw.cjs lists the ones with no stored take and refiles them.
 * Nothing here ever deletes a raw copy.
 */
const crypto = require('crypto')

const INTAKE_PREFIX = 'raw-intake'

function extFor(mimeType) {
  const m = String(mimeType || '').toLowerCase()
  if (m.includes('mp4') || m.includes('m4a') || m.includes('aac')) return 'mp4'
  if (m.includes('ogg')) return 'ogg'
  if (m.includes('wav')) return 'wav'
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3'
  return 'webm'
}

function safe(part) {
  return String(part || 'unknown').replace(/[^A-Za-z0-9_.-]+/g, '_').slice(0, 120)
}

function sidecarKeyFor(voiceId, at, uuid) {
  return `${INTAKE_PREFIX}/${safe(voiceId)}/${at.slice(0, 10)}/${uuid}.json`
}

/** What a finished answer means for the raw copy. */
function outcomeFor(status, body) {
  if (status >= 200 && status < 300) {
    if (body && body.parked) return 'parked'
    if (body && body.ok === false) return 'refused'
    return 'stored'
  }
  return status >= 500 ? 'failed' : 'refused'
}

/**
 * Write the raw copy and its sidecar. Throws if the RAW write fails (the caller answers 503).
 * A failed sidecar write is logged, not fatal: the bytes are what matter, and raw/ is listable.
 */
async function retainIntake({ s3, voiceId, lineId, text, buffer, mimeType, device, course, clientTakeId, meta = {}, logger = console, now = new Date(), uuid = crypto.randomUUID() }) {
  if (!buffer || !buffer.length) throw new Error('no audio bytes to retain')
  const at = now.toISOString()
  const rawKey = `raw/${uuid}.${extFor(mimeType)}`
  const sidecarKey = sidecarKeyFor(voiceId, at, uuid)
  await s3.uploadRawTake({
    key: rawKey, buffer, contentType: mimeType || 'application/octet-stream',
    metadata: { intake: '1', voiceId: safe(voiceId), sidecar: sidecarKey },
  })
  const record = {
    uuid, rawKey, voiceId, course: course || null, lineId: lineId == null ? null : String(lineId),
    text: text || null, clientTakeId: clientTakeId || null, mimeType: mimeType || null, device: device || null,
    bytes: buffer.length, receivedAt: at, meta, outcome: 'pending',
  }
  try { await s3.putJsonObject(sidecarKey, record) } catch (err) {
    logger.error(`[RawIntake] sidecar write FAILED ${sidecarKey} (raw is safe at ${rawKey}): ${err.message}`)
  }
  logger.log(`[RawIntake] voice=${voiceId} line=${record.lineId} raw=${rawKey} bytes=${buffer.length}`)
  return { rawKey, sidecarKey, record }
}

/** Record the answer against the raw copy. Never throws. */
async function recordOutcome({ s3, intake, status, body, logger = console }) {
  if (!intake) return null
  const outcome = outcomeFor(status, body)
  const b = body || {}
  const refusal = b.refusal || null
  const updated = {
    ...intake.record, outcome, status, answeredAt: new Date().toISOString(),
    reason: b.reason || b.parkedReason || (refusal && refusal.reason) || null,
    error: (outcome === 'stored' ? null : (b.error || (refusal && refusal.error) || b.message || null)),
    audioId: b.audioId || null, takeRawKey: b.rawKey || null, parkedKey: b.parkedKey || null,
  }
  try { await s3.putJsonObject(intake.sidecarKey, updated) } catch (err) {
    logger.error(`[RawIntake] outcome write FAILED ${intake.sidecarKey} (${outcome} ${status}; raw kept at ${intake.rawKey}): ${err.message}`)
  }
  if (outcome !== 'stored') logger.warn(`[RawIntake] ${outcome.toUpperCase()} voice=${intake.record.voiceId} line=${intake.record.lineId} status=${status} raw=${intake.rawKey} kept`)
  return updated
}

module.exports = { retainIntake, recordOutcome, outcomeFor, extFor, sidecarKeyFor, INTAKE_PREFIX }
