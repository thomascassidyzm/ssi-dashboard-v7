'use strict'
/**
 * PUTTING A SET-ASIDE TAKE BACK THROUGH THE BOOTH (cs #948, 31 Dec 2026). booth-parked-takes.cjs keeps every take the
 * booth refused and leaves re-linking to "a separate, later job": this is that job, for voiceover lines only. On
 * 31 Dec, 59 short Fred words were set aside as "too far" by a distance limit that was wrong for a plug-in mic.
 *
 * One take per call, from the bytes and manifest the booth itself stored, through the ordinary voiceover filing with
 * EVERY check run again and nothing waived: a take the checks still refuse stays set aside. What this file adds is
 * only the reasons NOT to file (refusalFor) and the note of who listened (provenanceFor).
 */
const { PARK_PREFIX } = require('./booth-parked-takes.cjs')

const ID_SHAPE = /^(\d{4}-\d{2}-\d{2})T\d{2}-\d{2}-\d{2}-\d{3}Z-[0-9a-f]{8}$/
const VOICE_SHAPE = /^[A-Za-z0-9_-]+$/

/** Where a parked take's manifest is, or null for anything that is not a parked id. Pure. */
function manifestKeyFor(voiceId, parkedId) {
  const m = ID_SHAPE.exec(String(parkedId || ''))
  return m && VOICE_SHAPE.test(String(voiceId || '')) ? `${PARK_PREFIX}/${voiceId}/${m[1]}/${m[0]}.json` : null
}

/** 'YYYY-MM-DD' for each day from parkedAt to now: the folders a later take of the line could be in. Pure. */
function daysSince(parkedAt, now = new Date()) {
  const out = []
  for (let t = Date.parse(String(parkedAt).slice(0, 10)); t <= now.getTime(); t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10))
  return out
}

/**
 * Why this take must not be filed, or null. Pure. `resolved` is the line as the script holds it NOW, `existing` this
 * voice's filed clip of the same words, `newerParked` a later set-aside take of the same line.
 * ANY filed clip refuses, not only a newer one: that makes a second run harmless, and a word that already has a take
 * is a person's choice between two recordings, never this route's.
 */
function refusalFor({ manifest, voiceId, resolved, existing = null, newerParked = null, okBy, okBasis }) {
  const no = (status, reason, error, extra = {}) => ({ status, reason, error, ...extra })
  if (!String(okBy || '').trim() || !String(okBasis || '').trim()) return no(400, 'ok_required', 'okBy and okBasis are required: who listened to this take, and where they said yes')
  if (!manifest) return no(404, 'not_parked', 'no set-aside take with that id for this voice')
  if (manifest.voiceId !== voiceId) return no(409, 'wrong_voice', 'that take was set aside for another voice')
  if (!Number.isFinite(Date.parse(manifest.parkedAt))) return no(409, 'no_date', 'the take has no recording date, so it cannot be filed under its own')
  if (!resolved) return no(404, 'no_line', 'the line this take was read for is not on the script any more')
  if (!manifest.text || manifest.text.trim() !== resolved.text) return no(409, 'words_changed', 'the line has different words now, so this take is of the old ones', { expected: resolved.text, received: manifest.text || null })
  if (existing) return no(409, 'already_filed', 'this voice already has a filed take of these words; nothing was changed', { existing })
  if (newerParked) return no(409, 'newer_set_aside', 'a later set-aside take of the same line exists; that one is the current read', { newerParked })
  return null
}

/** The original recording date, and who accepted the take, for the take's own who/when record. Pure. */
function provenanceFor({ manifest, okBy, okBasis }) {
  return {
    recorded_at: manifest.parkedAt,
    quality_notes: `Set aside by the booth (${manifest.reason || 'no reason kept'}), filed later from its original ${manifest.audioKey}. Listened to and accepted by ${String(okBy).trim().slice(0, 80)}: ${String(okBasis).trim().slice(0, 300)}`,
  }
}

/** Reads over the parked store. Manifests never change, so each is read once per process. */
function createParkedReader({ s3 }) {
  const seen = new Map()
  const manifest = async (key) => {
    if (seen.has(key)) return seen.get(key)
    const m = await s3.getJsonObject(key)
    if (m) { if (seen.size > 5000) seen.clear(); seen.set(key, m) }
    return m
  }
  /** The newest later set-aside take of the same line, or null. Ids start with their time, so names alone rule out most. */
  const newerThan = async (m) => {
    const keys = []
    for (const day of daysSince(m.parkedAt)) {
      const found = await s3.listObjects(`${PARK_PREFIX}/${m.voiceId}/${day}/`)
      for (const o of found || []) {
        const key = typeof o === 'string' ? o : (o.key || o.Key)
        if (key && key.endsWith('.json') && key.split('/').pop() > `${m.id}.json`) keys.push(key)
      }
    }
    keys.sort().reverse()
    for (const key of keys) {
      const other = await manifest(key)
      if (other && other.lineId === m.lineId) return { id: other.id, parkedAt: other.parkedAt }
    }
    return null
  }
  return { manifest, newerThan }
}

/** What the ordinary checks say of a COPY of the take: same mastering, same gates, nothing stored. For the dry run. */
async function checkCopy({ buffer, manifest, resolved, logger = console }) {
  const { retainAndProcessTake, refuseProcessedTake } = require('../recording-upload-helpers.cjs')
  const { speechGateForLine } = require('./video-voiceover-lines.cjs')
  const audioProcessor = require('../audio-processor.cjs')
  const id = `dry-run ${manifest.id}`
  const take = await retainAndProcessTake({
    rawBuffer: buffer, mimeType: manifest.mimeType, s3KeyUuid: require('crypto').randomUUID().toUpperCase(), audioId: id, logger,
    retainRaw: async () => {}, // a copy: the original is already kept
    recordingDevice: manifest.device, voiceId: manifest.voiceId,
    processRecording: (b, options) => audioProcessor.processRecordingBuffer(b, { ...options, enhanceTrimmed: null }),
  })
  const refused = take.refused || await refuseProcessedTake({
    speechGate: speechGateForLine(require('../recording-speech-gate.cjs'), manifest.lineId), processedBuffer: take.processedBuffer,
    audioMeta: take.audioMeta, gateText: resolved.text, courseCode: resolved.courseCode, kind: resolved.role === 'target1' ? 'voiceover' : 'known',
    audioId: id, rawKey: null, rawBuffer: buffer, mimeType: manifest.mimeType, device: manifest.device, logger,
  })
  return { pass: !refused, reason: refused ? refused.body.reason || refused.body.error : null, durationMs: take.audioMeta && take.audioMeta.durationMs }
}

module.exports = { manifestKeyFor, daysSince, refusalFor, provenanceFor, createParkedReader, checkCopy }
