#!/usr/bin/env node
/**
 * THE ONE WAY TO GET AUDIO MADE — a thin client for POST /api/audio/render on
 * production Popty (job #702, Tom 2026-09-29: "Single route for audio from now on.
 * Always. Popty is the only way to do it.").
 *
 *   RE-RECORD one clip in its own voice (make-before-break, old object kept, next audio_revision):
 *        node tools/audio/render.cjs --course C --role R --text STORED_TEXT --replace <course_audio id> [--spoken "what to say"] --purpose P
 *   PREVIEW BEFORE REPLACING (Tom-006, cs #214): add --prepare-replacement; the answer carries candidateId and playPath.
 *        Listen to that candidate, then repeat the same request with --accept-replacement <candidateId> instead. No second render.
 *   --known "ENGLISH": target seats in a gendered course — the row's known text, needed when you render before writing the row
 *        (else a speaker word only the English can place, e.g. "se fossi", is refused 409 GENDER_PREP_NO_KNOWN).
 *   PAD the take a clip already serves up to the house lead-in (cs #220·AO; no new take, nothing paid, next audio_revision):
 *        node tools/audio/render.cjs --course C --role R --text STORED_TEXT --replace <course_audio id> --pad-lead-in --purpose P
 *   --voice-bound: answer only with a clip in this voice (a two-voice phrase's slots).
 *   --trial: TRIAL render (job #748; a standing lane since job #23, 2026-10-28): any voice, any text, no cast/voicing/rerecord gates; the
 *        clip is stored apart (id trial_<UUID>, answer carries playPath /api/audio/trial/<id>) and is NEVER connected to a course. The
 *        daily cap still applies, and each trial call is capped (300 chars). A trial names who started it: --started-by NAME or --job "#NN".
 *        ElevenLabs only: --model eleven_v3|eleven_v4|eleven_v4_turbo|eleven_multilingual_v2 and
 *        --voice-settings '{"stability":0.5,"similarity_boost":0.75,"speed":0.85,"style":0}'. Cartesia: --speed 0.7..1.
 *   --job "#913": the job this render belongs to; a Tom-approved job (tools/tts-cap.cjs approve)
 *        spends from its own allowance up to the 3M/day ceiling instead of the automatic 1M/day cap.
 *
 *   SHARED AUDIO (job #464): --role welcome (the course welcome; --text may be left out, the course's welcome script is said),
 *        --role encouragement | instruction [--sequence N] (shared by every course of that known language, in its presentation voice).
 *        --role bookend_listen_intro | bookend_listen_outro --text T (one per course and role, in its known voice;
 *        existing role is reused, --replace names a re-record). Standard English lines: "Now just listen for a while" /
 *        "Now start talking in the gaps again". The existing per-language recording and approval guards apply.
 *
 *   node tools/audio/render.cjs --course ita_for_eng --role target1 \
 *        --text "ha detto qualcos'altro?" --purpose "kai: seed 376 fix" [--voice <id>] [--lang ita] [--dry-run]
 *
 * It sends no provider key and imports no TTS code: the server does library-first,
 * the spend guard (50k chars/day total, repeat cap, Tom-signed exemptions), ONE
 * render (one guarded retry only for a measured Tom-006 tail failure), and writes the clip back to course_audio and clip_index.
 * Exit 0 = clip exists (source: library|rendered), 2 = refused/failed (the reason
 * is printed; do NOT retry — a refusal is the answer), 1 = bad usage,
 * 3 = TRY LATER: no answer for the whole back-off — Popty down/restarting (POPTY_UNAVAILABLE) or the Command Surface down
 * (APPROVAL_CHECK_UNAVAILABLE); nothing was rendered, leave the slot unanswered and ask again next run.
 *
 *   --approval kai:YYYY-MM-DD:<reason> (or tom:…): a re-record / EXISTS_IN_LANGUAGE grant. The route verifies it came from the
 *        seat it names (#116·AI): this tool sends CS_CONV_TOKEN (the surface session's own token, already in its env) as x-cs-conv.
 *
 * Env: POPTY_URL (default http://localhost:3470), AGENT_ID (who you are; default $USER), CS_CONV_TOKEN (only sent with --approval).
 */
const { courseArg } = require('../../services/shared/current-course.cjs')
const argv = process.argv.slice(2)
const opt = f => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined }
const body = {
  courseCode: courseArg(opt('--course')), role: opt('--role'), text: opt('--text'), purpose: opt('--purpose'),
  language: opt('--lang'), voiceId: opt('--voice'), legoId: opt('--lego'), dryRun: argv.includes('--dry-run'),
  // --known "English": the known text of the row this target clip is for, when the row is not written yet (cs #199·AO).
  knownText: opt('--known'),
  replaceAudioId: opt('--replace'), spokenText: opt('--spoken'), job: opt('--job'), approval: opt('--approval'), trial: argv.includes('--trial') || undefined, padLeadIn: argv.includes('--pad-lead-in') || undefined,
  prepareReplacement: argv.includes('--prepare-replacement') || undefined, acceptReplacement: opt('--accept-replacement'),
  sequence: opt('--sequence') == null ? undefined : Number(opt('--sequence')),
  startedBy: opt('--started-by'), model: opt('--model'), speed: opt('--speed') == null ? undefined : Number(opt('--speed')),
  voiceSettings: opt('--voice-settings') == null ? undefined : JSON.parse(opt('--voice-settings')),
}
const missing = ['courseCode', 'role', ...(body.role === 'welcome' ? [] : ['text']), 'purpose'].filter(k => !body[k])
if (missing.length) { console.error(`usage: render.cjs --course C --role R --text T --purpose P [--voice V] [--lang L] [--lego ID] [--dry-run] [--replace AUDIO_ID [--spoken TEXT]]\nmissing: ${missing.join(', ')}`); process.exit(1) }
const base = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '')
;(async () => {
  // TRY-LATER IS NOT A REFUSAL (cs #43·AL surface outage; cs #152 Popty itself down or restarting): no answer arrived — the
  // fetch threw, a gateway 502/503/504 came back with no verdict, or APPROVAL_CHECK_UNAVAILABLE — so back off and ask again
  // (30s, 60s, 120s, then every 240s) for up to RENDER_APPROVAL_WAIT_SEC (default 900). A re-ask is safe: the route is
  // library-first, so a render that finished before the answer was lost comes back free as that same clip. Still no answer
  // after the budget → print {code: POPTY_UNAVAILABLE|APPROVAL_CHECK_UNAVAILABLE, tryLater:true} and exit 3: the caller must
  // leave the slot UNANSWERED, never log it as refused. Every real answer, refusals included, is printed once and is final.
  const { postUntilAnswered } = require('../../services/shared/popty-try-later.cjs')
  const r = await postUntilAnswered(`${base}/api/audio/render`, {
    headers: { 'x-agent-id': process.env.AGENT_ID || process.env.USER || 'unknown-agent', ...require('../../services/shared/approval-origin.cjs').approvalHeaders(body) },
    body, budgetMs: Number(process.env.RENDER_APPROVAL_WAIT_SEC || 900) * 1000,
  })
  console.log(JSON.stringify(r.body, null, 2))
  process.exit(r.tryLater ? 3 : r.status >= 200 && r.status < 300 && r.body.ok ? 0 : 2)
})().catch(e => { console.error(`Popty unreachable at ${base}: ${e.message}`); process.exit(2) })
