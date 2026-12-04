/**
 * booth-problems.cjs — the booth's "Problem" flag (Aran, 2026-12-04, cs #948): the speaker proofs
 * the words while recording them, so one tap on the line they are reading says "these words need
 * looking at", with an optional short note ("wrong mutation").
 *
 * WHERE A FLAG LIVES: one row per flagged line in `app_config`, key
 * `booth_problem:<voiceId>:<lineId>`, the flag itself in `value`. Why there and not in the proof
 * pages' stores (phrase_proof_flags / lego_proof_flags):
 *   - those tables' CHECKs admit only a phrase id / a LEGO id, and a booth line is just as often a
 *     seed sentence, a pod line, an intro, a health scene line or a voiceover line;
 *   - a phrase flagged in phrase_proof_flags is HELD OUT of the booth queue (phrase-queue.cjs,
 *     isHeld), and this flag must never change what the speaker is served or block a take.
 * One row per flag (never one big map) so four speakers flagging at once cannot overwrite each
 * other. No schema change. A flag is never deleted: clearing or resolving it sets open:false and
 * says who and when.
 *
 * Pure rules here (what a flag row looks like); the I/O is the four small functions at the foot,
 * each taking the db client it is given.
 */

'use strict'

const KEY_PREFIX = 'booth_problem:'
const NOTE_MAX = 300
const TEXT_MAX = 600
const WHERE_MAX = 200
const LINE_ID_MAX = 200
const OPEN_PER_VOICE_MAX = 1000
const LIST_MAX = 2000

const s = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** A booth line id is a short token with no spaces (seed:…, lego:…, phrase:…, a pod sentence id…). */
function cleanLineId(lineId) {
  const v = typeof lineId === 'string' ? lineId.trim() : ''
  return v && v.length <= LINE_ID_MAX && !/\s/.test(v) ? v : null
}

const keyFor = (voiceId, lineId) => `${KEY_PREFIX}${voiceId}:${lineId}`

/** The lines "Edit this line" can already change (booth-line-edit.cjs): a row of their own. */
function lineKind(lineId) {
  const m = /^(seed|lego|phrase):/.exec(String(lineId || ''))
  return m ? m[1] : 'other'
}

/**
 * The row to store when a speaker flags (or re-notes) a line. `prev` is the row already there, if
 * any: an open flag keeps its first flaggedAt/flaggedBy, so adding a note a moment later does not
 * move the line up the list or rename who raised it.
 */
function flagValue({ voiceId, lineId, body = {}, by, now = new Date(), prev = null }) {
  const keep = prev && prev.open === true
  return {
    v: 1,
    open: true,
    voiceId,
    lineId,
    kind: lineKind(lineId),
    note: s(body.note, NOTE_MAX),
    // What the speaker was looking at when they flagged it. A snapshot for the list, never the
    // source of an edit: the editor reads the row itself.
    text: s(body.text, TEXT_MAX) || (keep ? prev.text : ''),
    knownText: s(body.knownText, TEXT_MAX) || (keep ? prev.knownText : ''),
    where: s(body.where, WHERE_MAX) || (keep ? prev.where : ''),
    courseCode: s(body.courseCode, 60) || (keep ? prev.courseCode : ''),
    speaker: s(body.speaker, 80) || (keep ? prev.speaker : ''),
    flaggedBy: keep ? prev.flaggedBy : by,
    flaggedAt: keep ? prev.flaggedAt : now.toISOString(),
    notedAt: now.toISOString(),
  }
}

/** The same row, closed. `how` is 'cleared' (the speaker un-flagged it) or 'resolved' (an admin dealt with it). */
function closedValue(prev, { by, how, now = new Date(), resolution = '' }) {
  return { ...prev, open: false, closedHow: how, closedBy: by, closedAt: now.toISOString(), resolution: s(resolution, NOTE_MAX) }
}

/** What the booth page needs per flagged line: nothing but the note and when. */
const forBooth = (v) => ({ note: v.note || '', at: v.flaggedAt })

/** A list row for the Problems page. */
function forList(key, v) {
  return {
    key,
    voiceId: v.voiceId,
    lineId: v.lineId,
    kind: v.kind || lineKind(v.lineId),
    text: v.text || '',
    knownText: v.knownText || '',
    where: v.where || '',
    courseCode: v.courseCode || '',
    speaker: v.speaker || '',
    note: v.note || '',
    flaggedBy: v.flaggedBy || v.voiceId,
    flaggedAt: v.flaggedAt,
  }
}

// ── I/O ────────────────────────────────────────────────────────────────────────────────────────

async function readRow(db, key) {
  const { data, error } = await db.from('app_config').select('value').eq('key', key).maybeSingle()
  if (error) throw new Error(`booth problem read: ${error.message}`)
  return (data && data.value) || null
}

async function writeRow(db, key, value) {
  const { error } = await db.from('app_config')
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' })
  if (error) throw new Error(`booth problem write: ${error.message}`)
}

/** Every OPEN flag, newest first. `voiceId` narrows to one booth. */
async function openFlags(db, { voiceId = null } = {}) {
  // `_` and `%` are LIKE wildcards and voice ids are full of underscores: the prefix match is a
  // net, and the exact voice is checked on the row itself below.
  const { data, error } = await db.from('app_config').select('key, value')
    .like('key', `${KEY_PREFIX}${voiceId ? `${voiceId}:` : ''}%`)
    .eq('value->>open', 'true')
    .limit(LIST_MAX)
  if (error) throw new Error(`booth problem list: ${error.message}`)
  return (data || [])
    .filter((r) => r.value && r.value.open === true && (!voiceId || r.value.voiceId === voiceId))
    .sort((a, b) => String(b.value.flaggedAt || '').localeCompare(String(a.value.flaggedAt || '')))
}

/** Flag a line, change its note, or (flagged:false) clear it. Returns the booth's view of the line, or null when cleared. */
async function setFlag(db, { voiceId, lineId, flagged, body, by, now = new Date() }) {
  const key = keyFor(voiceId, lineId)
  const prev = await readRow(db, key)
  if (!flagged) {
    if (prev && prev.open === true) await writeRow(db, key, closedValue(prev, { by, how: 'cleared', now }))
    return null
  }
  if (!(prev && prev.open === true)) {
    const open = await openFlags(db, { voiceId })
    if (open.length >= OPEN_PER_VOICE_MAX) {
      const e = new Error('Too many open problem flags on this booth. Ask Aran to clear some first.')
      e.status = 409
      throw e
    }
  }
  const value = flagValue({ voiceId, lineId, body, by, now, prev })
  await writeRow(db, key, value)
  return forBooth(value)
}

/** An admin has dealt with it. Returns false when there was no open flag under that key. */
async function resolveFlag(db, { key, by, resolution = '', now = new Date() }) {
  if (typeof key !== 'string' || !key.startsWith(KEY_PREFIX)) return false
  const prev = await readRow(db, key)
  if (!prev || prev.open !== true) return false
  await writeRow(db, key, closedValue(prev, { by, how: 'resolved', now, resolution }))
  return true
}

module.exports = {
  KEY_PREFIX, NOTE_MAX, OPEN_PER_VOICE_MAX,
  cleanLineId, keyFor, lineKind, flagValue, closedValue, forBooth, forList,
  openFlags, setFlag, resolveFlag,
}
