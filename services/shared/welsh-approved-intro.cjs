'use strict'

// WELSH v2 INTROS, TOM-APPROVED METHOD (#282 samples, d/87f1da59; bulk cs #302·AT/#307·AT). Each intro is exactly:
// the one real Aran "The Cymraeg for" take (pinned cut, tools/audio/welsh-approved-assets) + Aran's PRO clone saying
// ONLY the English LEGO + the real Aran "is" (clip 56df8098) → Resemble Enhance (background = Holmes via remote.json)
// → house loudness -16. No Welsh appended: the player plays the target after the intro. No transcript checks.
// Fill-only link; a clip already stored for these words in this course is reused (library first).
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { promisify } = require('node:util')
const run = promisify(require('node:child_process').execFile)
const { stitchArgs, CARRIERS, VOICE } = require('../../tools/audio/welsh-approved-media.cjs')
const { normalizeForAudio, audioKeyCandidates } = require('./text-normalize.cjs')
const COURSES = ['cym_nv2_for_eng', 'cym_sv2_for_eng']
const HUMAN = 'human_aran_eng'
const METHOD = 'tom-approved-282'

class ApprovedIntroError extends Error {
  constructor(message, status, code, extra = {}) { super(message); Object.assign(this, { status, code }, extra) }
}
const introText = (known) => `The Cymraeg for ${String(known).trim()} is`

async function buildApprovedIntro(req, deps) {
  if (!COURSES.includes(req.courseCode) || !/^S\d{4}L\d+$/.test(req.legoId || '')) throw new ApprovedIntroError('approved intro is only for Welsh v2 LEGOs', 400, 'WOVEN_SCOPE')
  const lego = await deps.loadLego(req.courseCode, req.legoId)
  if (!lego) throw new ApprovedIntroError(`no LEGO ${req.legoId}`, 404, 'NO_LEGO')
  if (!lego.known_text) throw new ApprovedIntroError(`${req.legoId} has no English`, 409, 'INTRO_WAITING')
  const text = introText(lego.known_text)
  const base = { voiceId: HUMAN, legoId: req.legoId, text, method: METHOD, charsSpent: 0 }
  if (lego.presentation_audio_id) return { ok: true, source: 'already-linked', ...base, audioId: lego.presentation_audio_id }
  const existing = await deps.findIntro(req.courseCode, text, HUMAN)
  if (existing) {
    if (req.dryRun) return { ok: true, source: 'library', dryRun: true, ...base, audioId: existing.id }
    const { linked } = await deps.linkFill(req.courseCode, req.legoId, existing.id)
    return { ok: true, source: 'library', ...base, audioId: existing.id, legoLinked: !!linked }
  }
  const findClone = async () => {
    const m = await deps.findTakes(VOICE, [lego.known_text])
    return audioKeyCandidates(normalizeForAudio(lego.known_text)).map((k) => m.get(k)).find((c) => c && c.voice_id === VOICE && c.s3_key)
  }
  let english = await findClone()
  let charsSpent = 0
  if (!english) {
    if (req.dryRun) return { ok: true, source: 'would-build', dryRun: true, ...base, englishRender: true }
    const rendered = await deps.renderEnglish(lego.known_text)
    charsSpent += rendered.charsSpent || 0
    english = await findClone()
    if (!english) throw new ApprovedIntroError(`${req.legoId}: Aran PRO clone English "${lego.known_text}" not available`, 409, 'INTRO_WAITING')
  }
  if (req.dryRun) return { ok: true, source: 'would-build', dryRun: true, ...base, englishAudioId: english.id }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'welsh-approved-intro-'))
  try {
    const eng = path.join(work, 'english.mp3')
    fs.writeFileSync(eng, await deps.fetchObject(english.s3_key))
    await run('ffmpeg', stitchArgs(eng, path.join(work, 'raw.wav')), { timeout: 60000 })
    // Holmes runs one inference at a time (remote.py worker.lock): busy or yielded = nothing stored, send again.
    let enhancement
    try { enhancement = await deps.enhance(path.join(work, 'raw.wav'), path.join(work, 'enhanced.wav')) }
    catch (e) { throw new ApprovedIntroError(`enhancer busy or unavailable: ${String(e && e.message).slice(0, 200)}`, 503, 'ENHANCER_BUSY') }
    await deps.master(path.join(work, 'enhanced.wav'), path.join(work, 'intro.mp3'), -16)
    const buffer = fs.readFileSync(path.join(work, 'intro.mp3'))
    const durationMs = await deps.durationMs(path.join(work, 'intro.mp3'))
    const splicedFrom = [
      { kind: 'fragment', text: 'The Cymraeg for', audio_id: CARRIERS['cymraeg-for.mp3'].audioId, cut: CARRIERS['cymraeg-for.mp3'].cut, rendered_now: false },
      { kind: 'x', text: lego.known_text, audio_id: english.id, rendered_now: charsSpent > 0 },
      { kind: 'joiner', text: 'is', audio_id: CARRIERS['is.mp3'].audioId, rendered_now: false },
      { kind: 'process', method: METHOD, enhance: 'resemble-enhance', wallMs: enhancement && enhancement.wallMs },
    ]
    const stored = await deps.store({ courseCode: req.courseCode, text, legoId: req.legoId, voiceId: HUMAN, buffer, durationMs, splicedFrom, origin: 'tts' })
    const { linked } = await deps.linkFill(req.courseCode, req.legoId, stored.audioId)
    return { ok: true, source: 'approved-built', ...base, charsSpent, durationMs, ...stored, legoLinked: !!linked }
  } finally { fs.rmSync(work, { recursive: true, force: true }) }
}

module.exports = { buildApprovedIntro, introText, COURSES, METHOD, ApprovedIntroError }
