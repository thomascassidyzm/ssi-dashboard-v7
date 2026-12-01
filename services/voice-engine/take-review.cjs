/**
 * take-review.cjs — A READER REVIEWS THEIR OWN TAKES, SUSPECTS FIRST, AND FLAGS THE BAD ONES BACK
 * ONTO THEIR OWN BOOTH (cs #445, Kai 1 Dec 2026, for Auke's 7,623 fry_for_eng takes).
 *
 * Auke, 1 Dec: "If there's a review mode where I can play clips quickly and flag them, that would
 * help a lot." He recorded at pace without listening back. This is that mode:
 *
 *   LIST   every take this voice has filed for one course (course_audio rows of its spellings),
 *          with the machine's suspicion of each one (an open audio_clip_flags row from the
 *          TAKE_SIGNAL detector at the clip's current revision) and whether he has flagged it.
 *          Suspects first, worst first; then every other take, newest first.
 *
 *   FLAG   = a NAMED RE-QUEUE GRANT on the clip (recordist-queue.cjs requeueGrant, cs #896·AK):
 *          rerecord_wanted = { requeue_for: <his voice>, requeue_by: 'take-review:<his voice>', ... }.
 *          The booth already reads that grant: the seed / LEGO / practice-phrase line whose slot
 *          holds this clip goes back on his list as unrecorded. NOTHING IS UNLINKED OR DELETED —
 *          the old take keeps serving learners until his new take of the same words lands, and
 *          that new take swaps into the SAME course_audio row (script-take-filing.cjs, revision
 *          bumped, old bytes kept in course_audio_revisions); retireRequeueGrants then clears the
 *          grant. Make-before-break by construction.
 *
 *   UNFLAG clears only a grant this page wrote (requeue_by starts REVIEW_BY). A want somebody
 *          else put on the clip is never overwritten and never cleared from here.
 *
 * SIGNAL ONLY. The suspicion is durations and levels measured off the served mp3
 * (tools/recording/take-signal-check.cjs). No transcription, no speech recognition (Tom,
 * r-2026-11-07-whisper-is-never-used-to-check): whether the take says the right words is the
 * reader's own ear on this page.
 */
'use strict'

const { invalidateLanguageQueueCache } = require('./recordist-queue-cache.cjs')
const { requeueGrant } = require('./recordist-queue.cjs')

const TAKE_SIGNAL_DETECTOR = 'take-signal-v1'
const REVIEW_BY = 'take-review:'
const PAGE = 1000

async function pageAll(build, what) {
  const out = []
  for (let from = 0; from < 200000; from += PAGE) {
    const { data, error } = await build().range(from, from + PAGE - 1)
    if (error) throw new Error(`${what} read failed: ${error.message}`)
    out.push(...(data || []))
    if (!data || data.length < PAGE) break
  }
  return out
}

/** Every take this voice has filed for the course. Read by language + voice + course. */
function voiceTakes(db, recordist, courseCode) {
  return pageAll(() => db.from('course_audio')
    .select('id, course_code, role, text, s3_key, created_at, duration_ms, audio_revision, rerecord_wanted')
    .eq('language', recordist.language)
    .in('voice_id', recordist.spellings)
    .eq('course_code', courseCode)
    .order('created_at', { ascending: false }).order('id'), 'voice takes')
}

/** Which seed / LEGO / phrase slots of the course each clip serves: clipId -> [{kind, id, seed}]. */
async function slotsByClip(db, courseCode) {
  const out = new Map()
  const add = (clip, slot) => { if (!clip) return; if (!out.has(clip)) out.set(clip, []); out.get(clip).push(slot) }
  const seeds = await pageAll(() => db.from('course_seeds').select('id, seed_number, target1_audio_id, target2_audio_id')
    .eq('course_code', courseCode).order('id'), 'seed slots')
  for (const s of seeds) for (const r of ['target1', 'target2']) add(s[`${r}_audio_id`], { kind: 'seed', id: `S${String(s.seed_number).padStart(4, '0')}`, seed: s.seed_number, role: r })
  // LEGOs and phrases in SEED BANDS, as the booth's phrase plan reads them (recordist-queue
  // readCoursePhrases): one course-wide read paged by id passed the statement timeout on
  // fry_for_eng (cs #445, 1 Dec).
  const maxSeed = Math.max(0, ...seeds.map((s) => Number(s.seed_number) || 0))
  const bands = []
  for (let lo = 1; lo <= maxSeed; lo += 50) bands.push(lo)
  const banded = async (table, cols, order, what) => {
    const out = []
    for (let i = 0; i < bands.length; i += 4) {
      const got = await Promise.all(bands.slice(i, i + 4).map((lo) => pageAll(() => {
        let q = db.from(table).select(cols).eq('course_code', courseCode).gte('seed_number', lo).lt('seed_number', lo + 50)
        for (const o of order) q = q.order(o)
        return q
      }, what)))
      for (const rows of got) out.push(...rows)
    }
    return out
  }
  const legos = await banded('course_legos', 'id, lego_id, seed_number, target1_audio_id, target2_audio_id', ['seed_number', 'lego_index'], 'LEGO slots')
  for (const l of legos) for (const r of ['target1', 'target2']) add(l[`${r}_audio_id`], { kind: 'lego', id: l.lego_id, seed: l.seed_number, role: r })
  const phrases = await banded('course_practice_phrases', 'id, seed_number, target1_audio_id, target2_audio_id', ['seed_number', 'lego_index', 'position'], 'phrase slots')
  for (const p of phrases) for (const r of ['target1', 'target2']) add(p[`${r}_audio_id`], { kind: 'phrase', id: String(p.id).replace(`${courseCode}:`, ''), seed: p.seed_number, role: r })
  return out
}

/** Open TAKE_SIGNAL flags of the course: audioId -> row. */
async function openSuspects(db, courseCode) {
  const rows = await pageAll(() => db.from('audio_clip_flags')
    .select('id, audio_id, audio_revision, severity, reason, metrics, raised_at')
    .eq('course_code', courseCode).eq('detector', TAKE_SIGNAL_DETECTOR).is('resolution', null)
    .order('id'), 'suspect flags')
  return new Map(rows.map((r) => [r.audio_id, r]))
}

/** Is this want a flag from this page, for this reader? */
function reviewFlagOf(want, recordist) {
  const g = requeueGrant(want)
  if (!g || !recordist.spellings.includes(g.voiceId)) return null
  return { by: g.by, fromReview: g.by.startsWith(REVIEW_BY), at: (want && want.flagged_at) || null, note: (want && want.reason) || null }
}

/**
 * The review list, suspects first. A suspect raised against an older revision is not shown as a
 * suspect: the bytes it measured have been replaced by a new take.
 */
async function reviewList({ db, recordist, courseCode }) {
  const [takes, slots, suspects] = await Promise.all([voiceTakes(db, recordist, courseCode), slotsByClip(db, courseCode), openSuspects(db, courseCode)])
  const items = takes.map((t) => {
    const s = suspects.get(t.id)
    const live = s && Number(s.audio_revision || 1) === Number(t.audio_revision || 1) ? s : null
    const where = slots.get(t.id) || []
    return {
      audioId: t.id,
      s3Key: t.s3_key,
      text: t.text,
      role: t.role,
      recordedAt: t.created_at,
      durationMs: t.duration_ms,
      revision: t.audio_revision || 1,
      serves: where.slice(0, 6),
      servesCount: where.length,
      seed: where.length ? Math.min(...where.map((w) => Number(w.seed) || 99999)) : null,
      suspect: live ? { reason: live.reason, severity: live.severity, score: (live.metrics && live.metrics.score) || 0, reasons: (live.metrics && live.metrics.reasons) || [] } : null,
      flagged: reviewFlagOf(t.rerecord_wanted, recordist),
      otherWant: !!t.rerecord_wanted && !requeueGrant(t.rerecord_wanted),
    }
  })
  const sev = (i) => (i.suspect ? (i.suspect.severity === 'bad' ? 2 : 1) : 0)
  items.sort((a, b) => (sev(b) - sev(a)) || ((b.suspect ? b.suspect.score : 0) - (a.suspect ? a.suspect.score : 0)) ||
    String(b.recordedAt).localeCompare(String(a.recordedAt)))
  return {
    voiceId: recordist.voiceId,
    courseCode,
    total: items.length,
    suspects: items.filter((i) => i.suspect).length,
    flagged: items.filter((i) => i.flagged).length,
    unserved: items.filter((i) => !i.servesCount).length,
    detector: TAKE_SIGNAL_DETECTOR,
    items,
  }
}

/** The clip, if it is this reader's take of this course; else null. */
async function ownClip(db, recordist, audioId) {
  const { data, error } = await db.from('course_audio')
    .select('id, course_code, voice_id, language, s3_key, rerecord_wanted').eq('id', audioId).maybeSingle()
  if (error) throw new Error(`clip read failed: ${error.message}`)
  if (!data || !recordist.spellings.includes(data.voice_id)) return null
  return data
}

/**
 * Flag (flag: true) or unflag (flag: false) one take. Conditional on the want the page last saw, so
 * a want written meanwhile by anybody else is never overwritten.
 * @returns {{ok, flagged, reason?}}
 */
async function setFlag({ db, recordist, audioId, flag, note = null, logger = console }) {
  const clip = await ownClip(db, recordist, audioId)
  if (!clip) return { ok: false, status: 404, reason: 'not_your_take' }
  const mine = reviewFlagOf(clip.rerecord_wanted, recordist)
  if (flag) {
    if (mine) return { ok: true, flagged: true, already: true }
    if (clip.rerecord_wanted) return { ok: false, status: 409, reason: 'other_want', message: 'This take already carries another re-record note; it is left as it is.' }
    const want = {
      requeue_for: recordist.voiceId,
      requeue_by: `${REVIEW_BY}${recordist.voiceId}`,
      reason: note ? `flagged in take review: ${String(note).slice(0, 200)}` : 'flagged in take review',
      flagged_at: new Date().toISOString(),
    }
    const { data, error } = await db.from('course_audio').update({ rerecord_wanted: want })
      .eq('id', clip.id).is('rerecord_wanted', null).select('id')
    if (error) throw new Error(`flag write failed: ${error.message}`)
    if (!data || !data.length) return { ok: false, status: 409, reason: 'changed', message: 'This take changed meanwhile; reload.' }
    invalidateLanguageQueueCache(recordist.language)
    logger.log(`[TakeReview] ${recordist.voiceId} flagged ${clip.id} (${clip.course_code}) for re-record`)
    return { ok: true, flagged: true }
  }
  if (!mine) return { ok: true, flagged: false, already: true }
  if (!mine.fromReview) return { ok: false, status: 409, reason: 'not_from_review', message: 'This re-record was asked for by someone else, so it stays.' }
  const { data, error } = await db.from('course_audio').update({ rerecord_wanted: null })
    .eq('id', clip.id).eq('rerecord_wanted->>requeue_by', mine.by).select('id')
  if (error) throw new Error(`unflag write failed: ${error.message}`)
  if (!data || !data.length) return { ok: false, status: 409, reason: 'changed', message: 'This take changed meanwhile; reload.' }
  invalidateLanguageQueueCache(recordist.language)
  logger.log(`[TakeReview] ${recordist.voiceId} unflagged ${clip.id}`)
  return { ok: true, flagged: false }
}

module.exports = { TAKE_SIGNAL_DETECTOR, REVIEW_BY, reviewList, setFlag, ownClip, reviewFlagOf }
