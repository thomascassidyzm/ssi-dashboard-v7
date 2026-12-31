/**
 * booth-problems-router.cjs — the booth's "Problem" flag and its one list (Aran, 2026-12-04,
 * cs #948). Mounted at /api/recording/problems, BEFORE the recordist router and deliberately NOT
 * under /api/recording/voice/…: every non-GET under that path throws away the voice's booth queue
 * cache, and a flag changes nothing the booth serves. Flagging a line never rebuilds a queue,
 * never touches a take and never blocks one.
 *
 *   THE SPEAKER (the booth's own gate: private link key, the signed-in artist, or a God admin)
 *   GET  /voice/:voiceId                → { flags: { <lineId>: { note, at } } } — this booth's open flags
 *   PUT  /voice/:voiceId/line/:lineId   → { flagged, note?, text?, knownText?, where?, courseCode? }
 *
 *   THE LIST (God admins only: Tom, Aran, Kai)
 *   GET  /list                          → { problems: [...] } — every open flag, newest first
 *   GET  /worth-a-listen                → { marks: [...] } — filed takes a plug-in mic's own distance line let
 *                                         through, newest first (booth-worth-a-listen.cjs); a signed agent may read it
 *   POST /resolve                       → { key, resolution? } — dealt with; the flag closes
 *   POST /pod-line                      → { key } — a flagged POD line's words now
 *   POST /pod-line/edit                 → { key, targetText?, knownText?, apply? } — change them
 *
 * A seed sentence, LEGO or practice phrase is edited with the booth's existing "Edit this line"
 * (booth-line-edit-router.cjs); the list opens that editor on the flagged line. A POD line has no
 * row there, so /pod-line/edit sends each side down the route that already exists for it:
 *   - only capitals, accents or punctuation moved → the `pod.line.text` op through the course-edit
 *     door (pod-edit-ops.cjs): the take is relabelled and KEPT;
 *   - the spoken words moved → the booth's own line-text route (recordist-router.cjs), which
 *     unlinks the take so the line comes back through the computed re-record path.
 * Both calls carry the caller's own session, so the edit is named for Aran (or Tom, or Kai).
 * Nothing here writes course content itself. The store and its rules: booth-problems.cjs.
 */

'use strict'

const express = require('express')
const problems = require('./booth-problems.cjs')
const { listMarks } = require('./booth-worth-a-listen.cjs')
const { isGodAdmin } = require('./booth-god-admins.cjs')
const { sameWords } = require('../shared/pod-edit-ops.cjs')

const DEFAULT_DOOR = 'http://127.0.0.1:3470'
const VOICE_TTL_MS = 5 * 60 * 1000

module.exports = function createBoothProblemsRouter({
  getDb,
  requireAdmin,
  requireAdminOrAgent = null,
  boothKeyGate,
  s3 = null,
  resolveRecordist = (...a) => require('./recordist-queue.cjs').resolveRecordist(...a),
  logger = console,
  doorUrl = process.env.COURSE_EDIT_DOOR_URL || DEFAULT_DOOR,
  doorFetch = (...a) => fetch(...a),
  now = () => new Date(),
} = {}) {
  if (typeof requireAdmin !== 'function') throw new Error('booth-problems-router needs requireAdmin')
  if (typeof boothKeyGate !== 'function') throw new Error('booth-problems-router needs boothKeyGate')
  const router = express.Router()
  router.use(express.json({ limit: '16kb' }))
  const db = () => {
    const d = getDb()
    if (!d) { const e = new Error('Database not initialised'); e.status = 503; throw e }
    return d
  }
  const fail = (res, tag, err) => {
    logger.error(`[BoothProblems] ${tag}: ${err.message}`)
    res.status(err.status || 500).json({ error: err.message })
  }

  // ── THE SPEAKER ────────────────────────────────────────────────────────────────────────────
  router.use('/voice/:voiceId', boothKeyGate)
  // A signed agent reads with takes:read and changes with takes:write, as on the booth itself.
  router.use('/voice/:voiceId', async (req, res, next) => {
    try {
      if (req.boothAccess === 'key' || req.boothAccess === 'signed_in') return next()
      if (req.boothAccess !== 'agent' && !(req.headers && req.headers['x-agent-admin'])) return next()
      if (typeof requireAdminOrAgent !== 'function') return res.status(403).json({ error: 'Agents cannot use this route here.' })
      if (!(await requireAdminOrAgent(req, res, req.method === 'GET' ? 'takes:read' : 'takes:write'))) return
      next()
    } catch (err) { fail(res, 'agent scope', err) }
  })

  // A flag is only ever stored for a voice that really has a booth.
  const voices = new Map()
  async function boothVoice(req, res) {
    const id = String(req.params.voiceId || '')
    const hit = voices.get(id)
    if (hit && hit.until > Date.now()) return hit.voice
    const r = await resolveRecordist(db(), id)
    if (!r) { res.status(404).json({ error: `No recording voice ${id}.` }); return null }
    const voice = { voiceId: r.voiceId || id, displayName: r.displayName || '' }
    voices.set(id, { voice, until: Date.now() + VOICE_TTL_MS })
    return voice
  }

  router.get('/voice/:voiceId', async (req, res) => {
    try {
      const voice = await boothVoice(req, res)
      if (!voice) return
      const flags = {}
      for (const r of await problems.openFlags(db(), { voiceId: voice.voiceId })) flags[r.value.lineId] = problems.forBooth(r.value)
      res.json({ flags })
    } catch (err) { fail(res, 'read', err) }
  })

  router.put('/voice/:voiceId/line/:lineId', async (req, res) => {
    try {
      const lineId = problems.cleanLineId(req.params.lineId)
      const body = req.body || {}
      if (!lineId || typeof body.flagged !== 'boolean') return res.status(400).json({ error: 'A line id and flagged (true|false) are required.' })
      const voice = await boothVoice(req, res)
      if (!voice) return
      // WHO: the signed-in person when there is one (Aran on his own booth), else the booth's voice.
      const by = req.boothUserEmail || `booth:${voice.voiceId}`
      const flag = await problems.setFlag(db(), {
        voiceId: voice.voiceId, lineId, flagged: body.flagged, by, now: now(),
        body: { ...body, speaker: voice.displayName || body.speaker },
      })
      logger.info(`[BoothProblems] ${by} ${body.flagged ? 'flagged' : 'cleared'} ${lineId}${body.flagged && flag.note ? ` — "${flag.note}"` : ''}`)
      res.json({ ok: true, lineId, flag })
    } catch (err) { fail(res, 'flag', err) }
  })

  // ── THE LIST: God admins only ──────────────────────────────────────────────────────────────
  async function godAdmin(req, res) {
    const user = await requireAdmin(req, res)
    if (!user) return null
    if (!isGodAdmin(user)) {
      res.status(403).json({ error: 'Only Tom, Aran and Kai can open the Problems list.' })
      return null
    }
    return user
  }

  router.get('/list', async (req, res) => {
    try {
      if (!(await godAdmin(req, res))) return
      const rows = await problems.openFlags(db())
      res.json({ problems: rows.map((r) => problems.forList(r.key, r.value)) })
    } catch (err) { fail(res, 'list', err) }
  })

  router.get('/worth-a-listen', async (req, res) => {
    try {
      if (req.headers['x-agent-admin'] && typeof requireAdminOrAgent === 'function') {
        if (!(await requireAdminOrAgent(req, res, 'takes:read'))) return
      } else if (!(await godAdmin(req, res))) return
      if (!s3) return res.status(503).json({ error: 'The audio store is not available.' })
      res.json({ marks: await listMarks({ s3 }) })
    } catch (err) { fail(res, 'worth a listen', err) }
  })

  router.post('/resolve', async (req, res) => {
    try {
      const user = await godAdmin(req, res)
      if (!user) return
      const body = req.body || {}
      const done = await problems.resolveFlag(db(), { key: body.key, by: user.email, resolution: body.resolution, now: now() })
      if (!done) return res.status(404).json({ error: 'That flag is not open any more.' })
      logger.info(`[BoothProblems] ${user.email} resolved ${body.key}`)
      res.json({ ok: true })
    } catch (err) { fail(res, 'resolve', err) }
  })

  /** The open flag under `key`, and the pod sentence it names. Answers and returns null on refusal. */
  async function podLine(req, res) {
    const key = req.body && req.body.key
    const row = (await problems.openFlags(db())).find((r) => r.key === key)
    if (!row) { res.status(404).json({ error: 'That flag is not open any more.' }); return null }
    const flag = row.value
    if (flag.kind !== 'other') { res.status(422).json({ error: 'That line is edited with "Edit this line".', reason: 'row_line' }); return null }
    const { data: sentence, error } = await db().from('listening_pod_sentences')
      .select('id, pod_id, target_text, known_text, target_audio_id, known_audio_id').eq('id', flag.lineId).maybeSingle()
    // A line id that is not a pod sentence's (an intro, a voiceover line…) simply finds nothing.
    if (error || !sentence) {
      res.status(422).json({ error: 'The words of this kind of line are not changed from this list. Change them where they are written, then mark this done.', reason: 'not_a_pod_line', editable: false })
      return null
    }
    const { data: pod, error: podErr } = await db().from('listening_pods').select('id, course_code').eq('id', sentence.pod_id).maybeSingle()
    if (podErr) throw new Error(`pod lookup failed: ${podErr.message}`)
    if (!pod) { res.status(404).json({ error: `No pod for line ${flag.lineId}` }); return null }
    return { key, flag, sentence, courseCode: pod.course_code }
  }

  router.post('/pod-line', async (req, res) => {
    try {
      if (!(await godAdmin(req, res))) return
      const p = await podLine(req, res)
      if (!p) return
      res.json({
        ok: true, editable: true, kind: 'pod', lineId: p.flag.lineId, courseCode: p.courseCode,
        targetText: p.sentence.target_text, knownText: p.sentence.known_text,
        recorded: { target: !!p.sentence.target_audio_id, known: !!p.sentence.known_audio_id },
      })
    } catch (err) { fail(res, 'pod line', err) }
  })

  const SIDES = [
    { side: 'target', body: 'targetText', col: 'target_text', clip: 'target_audio_id', patch: 'text' },
    { side: 'known', body: 'knownText', col: 'known_text', clip: 'known_audio_id', patch: 'knownText' },
  ]
  /** What an edit does to each side of a pod line: nothing, a relabel that keeps the take, or a re-record. */
  function podPlan(sentence, body) {
    const sides = []
    for (const s of SIDES) {
      if (typeof body[s.body] !== 'string') continue
      const after = body[s.body].replace(/\s+/g, ' ').trim().normalize('NFC')
      const before = sentence[s.col] || ''
      if (!after) { const e = new Error('A line cannot be left empty.'); e.status = 400; throw e }
      if (after.length > 600) { const e = new Error('That line is too long to read in one take.'); e.status = 400; throw e }
      if (after === before) continue
      const textOnly = sameWords(before, after)
      const hasTake = !!sentence[s.clip]
      sides.push({
        ...s, before, after, textOnly, hasTake,
        fate: !hasTake ? 'none' : textOnly ? 'kept' : 'requeued',
        words: !hasTake ? 'Not recorded yet, so nothing changes for the speaker.'
          : textOnly ? 'Only capitals, accents or punctuation change, so the recording is kept.'
            : 'The spoken words change, so this line comes back to be recorded again. The old take is kept on file.',
      })
    }
    return sides
  }
  const publicSide = ({ side, before, after, textOnly, fate, words }) => ({ side, before, after, textOnly, fate, words })

  router.post('/pod-line/edit', async (req, res) => {
    try {
      const user = await godAdmin(req, res)
      if (!user) return
      const p = await podLine(req, res)
      if (!p) return
      const body = req.body || {}
      const sides = podPlan(p.sentence, body)
      if (!sides.length) return res.status(400).json({ error: 'Nothing has changed.', reason: 'no_change' })
      if (body.apply !== true) return res.json({ ok: true, dryRun: true, courseCode: p.courseCode, sides: sides.map(publicSide) })

      const headers = { 'Content-Type': 'application/json', Authorization: req.headers.authorization, 'x-agent-id': 'booth-problems' }
      const answer = async (r) => { try { return await r.json() } catch { return { error: `No JSON (${r.status})` } } }
      // Capitals / accents / punctuation: the door's own op, which relabels the take and keeps it.
      const textOnly = sides.filter((s) => s.textOnly)
      if (textOnly.length) {
        const set = {}
        for (const s of textOnly) set[s.col] = s.after
        const r = await doorFetch(`${doorUrl}/api/production/${encodeURIComponent(p.courseCode)}/edit-batch`, {
          method: 'POST', headers, body: JSON.stringify({ ops: [{ op: 'pod.line.text', line_id: p.flag.lineId, set }], apply: true }),
        })
        const json = await answer(r)
        if (!r.ok || json.ok === false) return res.status(r.status >= 400 ? r.status : 502).json({ error: json.error || 'The edit door refused the change.', code: json.code })
      }
      // The spoken words: the booth's own line-text route for that voice, which unlinks the take.
      const words = sides.filter((s) => !s.textOnly)
      if (words.length) {
        const patch = {}
        for (const s of words) patch[s.patch] = s.after
        const r = await doorFetch(`${doorUrl}/api/recording/voice/${encodeURIComponent(p.flag.voiceId)}/line/${encodeURIComponent(p.flag.lineId)}/text`, {
          method: 'PATCH', headers, body: JSON.stringify(patch),
        })
        const json = await answer(r)
        if (!r.ok) {
          return res.status(r.status >= 400 ? r.status : 502).json({
            error: json.error || 'The booth refused the change.', reason: json.reason,
            partlyApplied: textOnly.length ? textOnly.map((s) => s.side) : undefined,
          })
        }
      }
      logger.info(`[BoothProblems] ${user.email} edited pod line ${p.flag.lineId} (${p.courseCode}): ${sides.map((s) => `${s.side} ${s.fate}`).join(', ')}`)
      res.json({ ok: true, applied: true, courseCode: p.courseCode, sides: sides.map(publicSide) })
    } catch (err) { fail(res, 'pod edit', err) }
  })

  return router
}
