'use strict'
/**
 * GET /api/admin/clip-marks?ids=<clip id>,<clip id>,…   (at most 200)
 *
 * WHY (cs #149, #528's yes of 2026-12-31). Pod lines may share a sentence clip with other lines and other courses.
 * Before such a line goes to learners a person looks at every clip in it, and no existing route shows, for a list of
 * clip ids, what is already known against them. This does, and nothing else: it only reads.
 *
 * For each clip: its filed words, every OPEN flag from any course (audio_flags and the clip queue audio_clip_flags),
 * whether it is wanted for re-recording, and the words it is recorded as really saying when those differ from the filed
 * ones. Case and end punctuation are ignored, except that a question mark in only one of the two is shown: a question is
 * said differently (#528, 2026-12-31; this route only, saysOtherWords is unchanged). Nothing here is a verdict: a person judges.
 *
 * "Open" is decided by recut-english's own openFlagsOf, one flag at a time, so the list and the tool cannot disagree.
 * A clip-queue flag nobody resolved, raised on an older version of the clip than the one it has now, is not open there. It
 * is listed apart, in lapsedFlags, with both version numbers: the new sound may have the same fault, or the flag may have
 * been saved with no version of its own (#528, 2026-12-31).
 * Any read that fails, or that may have been cut short, is an error for the whole request: an unread flag must never
 * look like no flag. An id with no clip is named in notFound.
 */
const { openFlagsOf } = require('../../tools/pods/recut-english.cjs')
const { withSpokenText, saysOtherWords } = require('../shared/clip-spoken-words.cjs')

const MAX_IDS = 200
const CHUNK = 50 // keeps the database request's address short: audio_flags is asked for each id twice
const ROW_CAP = 1000 // the database API returns at most this many rows and does not say when it stopped there
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

// Latin, full-width, Arabic and Armenian question marks; Greek's is a semicolon at the end.
const asks = (text) => /[?？؟՞]|[;\u037e]\s*$/.test(String(text || ''))

/** PURE. The recorded words when they differ from the filed ones, or when only one of the two is a question; else null. */
function recordedAsSaying (clip) {
  if (clip.spoken_text == null) return null
  return saysOtherWords(clip, clip.text) || asks(clip.spoken_text) !== asks(clip.text) ? clip.spoken_text : null
}

/** PURE. { ids } lower-cased and each once, or { error } naming what is wrong. */
function parseIds (raw) {
  const ids = [...new Set(String(raw || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))]
  if (!ids.length) return { error: 'need ?ids=<clip id>,<clip id>,…' }
  const bad = ids.filter((id) => !UUID.test(id))
  if (bad.length) return { error: `not a clip id: ${bad.join(', ')}` }
  if (ids.length > MAX_IDS) return { error: `${ids.length} clip ids; at most ${MAX_IDS} a call` }
  return { ids }
}

async function clipMarks (supabase, ids) {
  const read = async (what, q) => {
    const { data, error } = await q
    if (error) throw new Error(`${what} could not be read: ${error.message}`)
    if (!Array.isArray(data)) throw new Error(`${what} could not be read: no rows came back`)
    if (data.length >= ROW_CAP) throw new Error(`${what}: ${data.length} rows came back, so some may be missing; ask for fewer clips`)
    return data
  }
  const rows = []; const flags = []; const queue = []
  for (let i = 0; i < ids.length; i += CHUNK) {
    const some = ids.slice(i, i + CHUNK)
    rows.push(...await read('course_audio', supabase.from('course_audio')
      .select('id, text, role, course_code, language, voice_id, s3_key, audio_revision, rerecord_wanted').in('id', some)))
    // audio_uuid is text and has been written in both cases. Any course's flag counts: it is the same sound.
    flags.push(...await read('audio_flags', supabase.from('audio_flags')
      .select('audio_uuid, course_code, status, reason, flagged_by, created_at').in('audio_uuid', some.flatMap((id) => [id, id.toUpperCase()]))))
    queue.push(...await read('audio_clip_flags', supabase.from('audio_clip_flags')
      .select('audio_id, course_code, audio_revision, severity, reason, source, raised_at, resolution').in('audio_id', some).is('resolution', null)))
  }
  const clips = new Map((await withSpokenText(supabase, rows)).map((c) => [c.id, c])) // throws on a failed read
  const revisions = new Map(rows.map((c) => [c.id, c.audio_revision]))
  const open = new Map(ids.map((id) => [id, []]))
  const lapsed = new Map(ids.map((id) => [id, []]))
  for (const f of flags) {
    if (openFlagsOf({ flags: [f] }).size) {
      open.get(f.audio_uuid.toLowerCase()).push({ from: 'audio_flags', course: f.course_code, status: f.status, reason: f.reason, by: f.flagged_by, at: f.created_at })
    }
  }
  for (const f of queue) {
    const shown = { from: 'audio_clip_flags', course: f.course_code, status: f.severity, reason: f.reason, by: f.source, at: f.raised_at }
    if (openFlagsOf({ queue: [f], revisions }).size) open.get(f.audio_id).push(shown)
    else lapsed.get(f.audio_id).push({ ...shown, flagVersion: f.audio_revision, clipVersion: revisions.get(f.audio_id) })
  }
  return {
    asked: ids.length,
    clips: ids.filter((id) => clips.has(id)).map((id) => {
      const c = clips.get(id)
      return {
        id, words: c.text, role: c.role, course: c.course_code, language: c.language, voiceId: c.voice_id,
        hasAudio: !!c.s3_key && !String(c.s3_key).startsWith('pending/'),
        openFlags: open.get(id),
        lapsedFlags: lapsed.get(id),
        rerecordWanted: c.rerecord_wanted,
        recordedAsSaying: recordedAsSaying(c),
      }
    }),
    notFound: ids.filter((id) => !clips.has(id)),
  }
}

/** `gate` writes its own refusal and returns null, as requireAdminOrAgent does. */
function handler ({ gate, getClient }) {
  return async (req, res) => {
    if (!await gate(req, res)) return
    const { ids, error } = parseIds(req.query?.ids)
    if (error) return res.status(400).json({ error })
    try {
      res.json(await clipMarks(getClient(), ids))
    } catch (e) {
      res.status(500).json({ error: e.message })
    }
  }
}

module.exports = { handler, clipMarks, parseIds, MAX_IDS }
