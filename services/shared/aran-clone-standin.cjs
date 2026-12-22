/**
 * ARAN'S CLONE AS A STAND-IN FOR HIS OWN ENGLISH, on the two new Welsh courses only.
 *
 * RULING, Aran (Welsh methodology lead), 2026-10-29 14:41Z, job #557: fill every English KNOWN slot of
 * cym_nv2_for_eng and cym_sv2_for_eng that has no real Aran take with his own Cartesia clone (STANDIN_VOICE —
 * since 2026-11-03 his PRO clone; first the instant clone aran_english_003), and let
 * each real booth take REPLACE the clone clip as it lands, make-before-break.
 *
 * Why this does not reopen the human-voice rule (services/shared/human-voice-courses.cjs): every reason
 * that rule gives is about the WELSH side ("a synthesised Welsh clip reaching a learner is a defect"), and
 * Tom already narrowed it for the English known side on 2026-09-03 ("the English lines will be TTS,
 * because it is fast and cheap" — tts-service.isKnownSideOfHumanVoiceCourse). The Welsh-no-Tom-clone
 * hard rule (welsh-no-tom-clone.cjs, 2026-10-13) is untouched: this voice is Aran's, not Tom's.
 *
 * NARROW BY CONSTRUCTION — this is the ONE definition, and every guard asks it rather than carving its own:
 *   - two course codes, listed here; the live cym_n_for_eng / cym_s_for_eng and every other cym_* course
 *     are NOT in it, so they stay exactly as human-only as before;
 *   - the 'known' role only: target1/target2 (Welsh) and presentation (intros, spliced from Aran's own
 *     takes — job #210) are refused as before;
 *   - English only: a known-role call that names any other language is refused (silence is resolved to
 *     the role's own side, English, by the caller — never treated as permission here);
 *   - one voice: STANDIN_VOICE below. Nothing else may be cast there by this rule.
 * Pod lines are not course slots and never reach these slot checks. The English known side of a WELSH course's POD (men's
 * lines) has its own rule that reads STANDIN_VOICE from here (shared/pod-line-voice.cjs englishPodKnownVoice; Tom 2026-11-08,
 * job #913: "we have Aran's pro clone for any English needed") — it does not widen isCloneStandInCourse, which stays nv2/sv2.
 */

const ARAN_ENGLISH_CLONE = 'cartesia_33890587-a29f-4416-ba61-2615c74f92fe' // aran_english_003 (instant clone)
/**
 * Aran's Cartesia PROFESSIONAL clone, "Aran PRO (cym_n archive) 2026-10-29 - V0": fine-tuned on his archive English
 * takes by Tom's job #560 (branch cs/560-aran-pvc, ops/pvc-560/pvc.json — every PVC render on the comparison page is
 * this id). Tom judged it on that page "much more authentic, sounds like Aran"; Aran picked it 2026-11-03 (job #568).
 */
const ARAN_ENGLISH_PRO_CLONE = 'cartesia_5b7a17f4-3850-4dee-ab54-2967a9c042ef'

/**
 * THE SWITCH — the one voice that stands in. Aran 2026-10-29 14:46Z: HOLD the fill; Tom is having a Cartesia PRO
 * clone of Aran built (Tom's Watson job #560·AA) and the fill uses whichever voice Aran and Tom pick from its
 * side-by-side. To switch: put the chosen voice here (provider-prefixed, e.g. 'cartesia_<uuid>'), make sure it is
 * a consented, registered owned clone (the TTS consent gate refuses anything else), and nothing else changes —
 * resolveVoice, the render door and the booth's take-replaces-stand-in rule all read this value.
 */
const STANDIN_VOICE = ARAN_ENGLISH_PRO_CLONE // switched from the instant clone 2026-11-03, job #568 (Aran's pick)
/**
 * Voices that STOOD IN before and may still sit in a slot. They can no longer be rendered by this rule (only
 * STANDIN_VOICE can — tts-provider-policy asks isStandInVoice), but a real take must still be able to replace
 * one, so isReplaceableStandIn accepts them too.
 */
const RETIRED_STANDIN_VOICES = Object.freeze([ARAN_ENGLISH_CLONE])
const ARAN_CLONE_STANDIN_COURSES = Object.freeze(['cym_nv2_for_eng', 'cym_sv2_for_eng'])
const RULING = 'Aran 2026-10-29 14:41Z (job #557): his own clone (STANDIN_VOICE) stands in on the nv2/sv2 English known side until his real take replaces it'

const bare = (v) => String(v || '').trim().toLowerCase().replace(/^(cartesia|xai|elevenlabs|azure)_/, '')
const isEnglish = (lang) => ['eng', 'en'].includes(String(lang || '').trim().toLowerCase().split(/[-_]/)[0])
const codeOf = (course) => (course && typeof course === 'object' ? course.course_code : course)

/** Is this course one of the two stand-in courses? */
function isCloneStandInCourse(course) {
  return ARAN_CLONE_STANDIN_COURSES.includes(String(codeOf(course) || ''))
}

/**
 * May the clone speak this slot? Only course ∈ the two, role 'known', language English (stated).
 * @param {{courseCode?:string, course?:object, role:string, language:string}} slot
 */
function isCloneStandInSlot({ courseCode, course, role, language } = {}) {
  return isCloneStandInCourse(courseCode || course) && role === 'known' && isEnglish(language)
}

/** Is this voice id the stand-in voice (any provider-prefix spelling)? */
function isStandInVoice(voiceId) {
  return !!voiceId && bare(voiceId) === bare(STANDIN_VOICE)
}

/**
 * Is a clip in this slot a STAND-IN a real take may replace? The clone's clip, in a stand-in course's
 * known slot. Anything else — a human take, another synthetic voice, any other course — is not.
 */
function isReplaceableStandIn({ courseCode, role, voiceId }) {
  return isCloneStandInCourse(courseCode) && role === 'known' &&
    (isStandInVoice(voiceId) || (!!voiceId && RETIRED_STANDIN_VOICES.some((v) => bare(v) === bare(voiceId))))
}

/**
 * PACE BY BELT — Aran's ruling 2026-11-03 (job #579), after the 20-line PRO-clone probe: the clone's pace is
 * right for white and yellow belt but "frustratingly slow" from orange on. So the stand-in speaks faster as the
 * course goes on: white/yellow at today's pace (1.0, the course's own known speed), orange/green a bit quicker,
 * blue and up close to natural conversational speed.
 *
 * The value is a TEMPO applied to the rendered clip (1.0 = the clone's own pace; 1.25 = the same take played
 * 25% faster, i.e. ~20% shorter, pitch unchanged) — NOT Cartesia's generation_config.speed. Job #579 sent it as
 * that native speed and Aran heard 1.25 come out SLOWER than 1.0 (job #590 measured all four pairs on the probe
 * page: every "faster" clip was 13-41% longer). Cause: this voice is a Cartesia PROFESSIONAL clone, and Cartesia's
 * docs say "Professional Voice Clones take their pacing from their source recordings and don't support
 * request-time speed adjustments" — the speed was ignored and the differences were take-to-take wander. So the
 * render route sends Cartesia its default speed and the pace is applied after the render, by ffmpeg atempo
 * (audio-processor changeTempoToWav), before mastering. A line's belt is the course position of the seed or LEGO it belongs to (seed number; a
 * phrase's LEGO id S0014L01 → seed 14). A clip shared by several slots takes its EARLIEST position — the first
 * time a learner hears it decides its pace.
 *
 * Belt thresholds are the course's own (seed position): White 1-7, Yellow 8-19, Orange 20-39, Green 40-79,
 * Blue 80-149, Purple 150-279, Brown 280-399, Black 400+.
 */
const BELTS = Object.freeze([
  { belt: 'white', from: 1 }, { belt: 'yellow', from: 8 }, { belt: 'orange', from: 20 }, { belt: 'green', from: 40 },
  { belt: 'blue', from: 80 }, { belt: 'purple', from: 150 }, { belt: 'brown', from: 280 }, { belt: 'black', from: 400 },
])
const STANDIN_PACE = Object.freeze({ white: 1.0, yellow: 1.0, orange: 1.1, green: 1.1, blue: 1.25, purple: 1.25, brown: 1.25, black: 1.25 })
/** No position known → today's pace: never faster than the ruling allows for a line we cannot place. */
const STANDIN_DEFAULT_PACE = 1.0

/** The belt of a seed position (1-based), or null when there is no usable position. */
function beltOf(seedPosition) {
  const n = Number(seedPosition)
  if (!Number.isInteger(n) || n < 1) return null
  let b = null
  for (const x of BELTS) if (n >= x.from) b = x.belt
  return b
}

/** The tempo the stand-in speaks a line at, from the line's seed position (applied after the render — see above). */
function standInSpeed(seedPosition) {
  const b = beltOf(seedPosition)
  return b ? STANDIN_PACE[b] : STANDIN_DEFAULT_PACE
}

/** True for a voice whose pace Cartesia ignores at request time (a Professional Voice Clone), so pace is a post-render tempo. */
function paceIsPostRender(voiceId) { return isStandInVoice(voiceId) }

/** The fastest speed the stand-in may be asked for (the trial lane lets this voice go up to it, no further). */
const STANDIN_MAX_PACE = Math.max(...Object.values(STANDIN_PACE))

/**
 * THE POD PACE (Tom 2026-11-08, r-2026-11-08-welsh-pod-1-cym-n: "Aran's Pro Clone does any voices in English that are needed
 * for males in Pod-1 ... which needs speeding up btw"). A Welsh course's pod English rendered in the stand-in voice — a pod
 * line or a Listen/Drill piece — is played at this tempo, applied after the render like the belt paces above (Cartesia
 * ignores request-time speed on this Professional clone). Pod lines have no belt: one pace for the whole pod. 1.0 until Tom
 * picks from the ear sample (1.0 / 1.1 / 1.15 / 1.2, job #913); set his number here and every new clone pod render follows.
 */
const STANDIN_POD_PACE = 1.0
/** The tempo for a pod clip in this voice and course: STANDIN_POD_PACE for the stand-in voice in a Welsh course, else 1. */
function standInPodPace({ courseCode, voiceId } = {}) {
  const { isWelshCourse } = require('./welsh-no-tom-clone.cjs')
  return isStandInVoice(voiceId) && isWelshCourse(courseCode) ? STANDIN_POD_PACE : 1
}

/**
 * ARAN'S PRO CLONE IS THE ENGLISH KNOWN VOICE OF THE LIVE WELSH COURSES cym_n_for_eng / cym_s_for_eng.
 *
 * RULING, Tom 2026-11-16 11:40Z, verbatim: "We have Aran's Pro clone which is all we need for the English. We need to speed it
 * up a bit for the known language English". Tom's Watson read it (thread ww-03084ac1, msg 496) as covering Aran's PRO clone for
 * the cym_n_for_eng and cym_s_for_eng known-side English — "the VOICE_POLICY refusal is the policy lagging his words" — and Tom
 * at 11:42Z: "Just tell Kai's Watson this". Kai approved the build 2026-11-16 12:38Z: "yes make the rule change and render the 11
 * cues" — the ENGLISH (known) side of the Welsh courses only; the Welsh stays human (r-2026-11-08-welsh-courses-the-welsh-stays-human).
 *
 * Before this, resolveVoice answered english-known (Tom-006) for these slots, and welsh-no-tom-clone refused it, so every course-slot
 * English cue on cym_n/cym_s was refused VOICE_POLICY (job #111·AI). Now resolveVoice answers STANDIN_VOICE here, and its one-voice
 * check (the render route refuses any named voice that differs) makes it the ONLY voice for these slots.
 *
 * NARROW BY CONSTRUCTION, like the nv2/sv2 rule above it — but a SIBLING list, not that one: the nv2/sv2 rule also carries the
 * belt paces, the take-replaces-stand-in rule and a one-voice provider ladder (tts-provider-policy), and the live courses' POD
 * English must keep Charlotte for women (pod-line-voice.cjs englishPodKnownVoice), which that ladder rule would refuse.
 *   - two course codes, listed here; every other cym_* course, Breton and pdc are not in it;
 *   - role 'known' and a stated English language only; target1/target2 (Welsh) and presentation never match;
 *   - one voice, STANDIN_VOICE; Tom's clone stays refused on every Welsh course (welsh-no-tom-clone.cjs, untouched);
 *   - course SLOTS only: pod lines never reach resolveVoice. Bulk queues still skip Welsh courses whole (human-voice-courses.cjs).
 */
const ARAN_PRO_KNOWN_COURSES = Object.freeze(['cym_n_for_eng', 'cym_s_for_eng'])
const ARAN_PRO_KNOWN_RULING = 'Tom 2026-11-16 11:40Z ("We have Aran\'s Pro clone which is all we need for the English"), ww-03084ac1 msg 496; Kai approved 12:38Z (job #112·AI)'

/** May Aran's PRO clone speak this live-Welsh-course slot? course ∈ cym_n/cym_s, role 'known', language English (stated). */
function isAranProKnownSlot({ courseCode, course, role, language } = {}) {
  return ARAN_PRO_KNOWN_COURSES.includes(String(codeOf(courseCode || course) || '')) && role === 'known' && isEnglish(language)
}

/**
 * THE KNOWN-SIDE PACE for those slots (Tom 2026-11-16: "We need to speed it up a bit"). A post-render tempo like the belt paces
 * (Cartesia ignores request-time speed on this Professional clone). 1.1 is a DEFAULT, the smallest speed-up step on Tom's pod
 * ear sample (1.0 / 1.1 / 1.15 / 1.2, job #913), set by job #112·AI pending Kai's ear on the listening page — change it here.
 * A sibling of STANDIN_POD_PACE, not that dial: the pod pace was never picked and stays as it is.
 */
const ARAN_PRO_KNOWN_PACE = 1.1

/**
 * THIS VOICE'S USUAL MULTIPLIER, BAKED IN WHERE THE PLAYER CANNOT ADD IT (cs #869). SWITCHED OFF until Tom says yes to 1.25
 * on the listening page: then set GUIDE_PACE_ON to true, nothing else.
 *
 * RULING, Tom 2026-12-22, on two listening cues rendered at 1.0: "Aran's Pro voice has a speed multiplier on it usually, these
 * are too slow for known language instructions", then "just try it at 1.25x". The app-side multiplier is 1.2 (Tom 2026-11-24), and lives in the learning app
 * (packages/core/src/script/voicePace.ts VOICE_RATES), which applies it per clip by the clip's voice. The app reads bookends,
 * welcomes, instructions and encouragements WITHOUT their voice and plays them at 1.0, so those files must carry the pace themselves.
 * Lesson slots and pod lines do not: the app adds their pace, and a baked pace would stack. If the app ever starts pacing guide
 * clips by voice, this has to move with it.
 */
const ARAN_PRO_USUAL_PACE = 1.25
const GUIDE_PACE_ON = false
const GUIDE_ROLES = Object.freeze(['welcome', 'encouragement', 'instruction', ...require('./listening-bookend-roles.cjs').LISTENING_BOOKEND_ROLES])

/** The tempo to bake into a stored guide clip: the usual pace for this voice speaking English, else 1. */
function guidePace({ role, voiceId, language } = {}, on = GUIDE_PACE_ON) {
  return on && GUIDE_ROLES.includes(role) && isStandInVoice(voiceId) && isEnglish(language) ? ARAN_PRO_USUAL_PACE : 1
}

/**
 * The tempo of an AUDITION that names none: a trial is heard outside the app, so an English guide or known line in this voice is
 * played as a learner would hear it. A pod clip (podSide) is not an audition; it keeps STANDIN_POD_PACE.
 */
function auditionPace({ role, voiceId, language, podSide } = {}, on = GUIDE_PACE_ON) {
  if (podSide || !on) return 1
  return role === 'known' && isStandInVoice(voiceId) && isEnglish(language) ? ARAN_PRO_USUAL_PACE : guidePace({ role, voiceId, language }, on)
}

/**
 * THE HEALTH POD'S ENGLISH, IN TWO CLONES, UNTIL THE BOOTH TAKES REPLACE THEM (job #334·AN).
 *
 * RULING, Aran (Welsh methodology lead) 2026-12-01 ~16:10Z, "Y" to: "Fill the health English with the clones now (Catrin's for
 * Siân, yours for the rest), with your takes replacing them as you record?" — under Tom's standing ruling (human-voice-courses.cjs)
 * "the ENGLISH side of the Welsh pods may be TTS/clones, one consistent pair (Tom-006+Charlotte or Aran PRO+Catrin clone, his ear
 * decides)". Aran PRO + Catrin's clone is that pair. Tom (via his Watson, 2026-12-01): "Catrin's clone can also voice the English
 * lines in the Health pod; he thinks it is good enough".
 *
 * WHO SPEAKS WHAT: the CHARACTER's sex decides (pod-character-voice.cjs; one character, one voice, job #932). A man's line →
 * Aran's PRO clone (STANDIN_VOICE); a woman's line → Catrin's clone. "Catrin's for Siân" was said on the belief that Siân was
 * the only woman; the live cast also makes the Doctor a woman (Catrin's Welsh), so the Doctor is Catrin's clone too — job #334
 * DEFAULT, Aran may overturn it (re-voicing the Doctor is a follow-up, never a cross-sex switch inside this rule).
 *
 * PACE: rendered at the clone's own pace. Aran PRO's 1.2x comes from the learner app's per-voice playback rate (voicePace.ts
 * VOICE_RATES, #193·AL: a pod clip of this voice gets the whole 1.2) — so STANDIN_POD_PACE stays 1.0 and no render-time tempo is
 * added, or the player would stack a second 1.2. Catrin's clone has no VOICE_RATES entry and plays at 1.0.
 *
 * REPLACEABLE: a clip in one of these two voices on one of these pods is a STAND-IN, and a real booth take of the SAME SEX
 * replaces it, make-before-break (isReplaceablePodStandIn). A take of the other sex never does — that would be a man's voice on a
 * woman's character, the failure this rule exists to prevent.
 *
 * NARROW BY CONSTRUCTION: these pods only (listed), the known (English) side only, these two voices only. Every other Welsh pod
 * keeps englishPodKnownVoice's Charlotte-for-women answer.
 */
const CATRIN_ENGLISH_CLONE = 'cartesia_130629d3-320c-441b-85a7-cecbd8ad8987' // Catrin's 6 Oct Cartesia clone; Tom 2026-10-12: "Catrins is pretty good actually"
// Pod 2 North (job #387·AN, Aran 2026-12-01 brief): the same pair, the same rule — character sex decides, a same-sex take replaces.
// South health (cs #445·AO, Aran 2026-12-03 14:55Z "Y": "give the SOUTH health pod English side the same clone voices as North"):
// the same pair by the character's sex; its English cast (pod.cast.set, event 6a001b35) names Aran's / Catrin's English booth voices.
// Pod 3 North + South (cs #947·AO, Aran's 2026-12-04 brief; Catrin's clone for women's English, Aran YES 12-02): the same pair, the same rule.
const POD_STANDIN_PODS = Object.freeze(['cym_n_for_eng:health', 'cym_n_for_eng:pod-2', 'cym_s_for_eng:health', 'cym_n_for_eng:pod-3', 'cym_s_for_eng:pod-3'])
const POD_STANDIN_RULING = 'Aran 2026-12-01 Y ("Fill the health English with the clones now (Catrin\'s for Siân, yours for the rest)"), job #334·AN; pair = Aran PRO + Catrin clone (Tom, human-voice-courses.cjs)'
const POD_STANDIN_VOICE = Object.freeze({ m: STANDIN_VOICE, f: CATRIN_ENGLISH_CLONE })

/**
 * CATRIN'S CLONE ON THE TWO LISTENING CUES OF nv2/sv2 (cs #869). Tom 2026-12-22, having dropped Aran's takes: "can we try Catrin's
 * voice for the listening - Aran's Pro voice sounds too deliberate and too 'Welsh'". The 2026-11-08 ruling already opens the English
 * side of every cym_* course to clones; nv2/sv2 alone were held to Aran's one voice by the provider ladder, and that is all this
 * widens: these two courses, the two bookend roles, stated English, this one voice. Lesson slots keep the one-voice rule. It lets a
 * take be MADE for his ear; it files nothing (resolveVoice still answers for a filed cue).
 */
function isCatrinCueSlot({ courseCode, role, language, voiceId } = {}) {
  return isCloneStandInCourse(courseCode) && require('./listening-bookend-roles.cjs').isListeningBookend(role)
    && isEnglish(language) && !!voiceId && bare(voiceId) === bare(CATRIN_ENGLISH_CLONE)
}

/** The courses whose two listening cues are Catrin's takes (Tom 2026-12-22, cs #869: "Catrin's cues are perfect, can we have them go live"). */
const CATRIN_CUE_COURSES = Object.freeze(['cym_nv2_for_eng', 'cym_sv2_for_eng', 'cym_n_for_eng', 'cym_s_for_eng'])

/** Is this one of those courses' two English listening cues? resolveVoice answers Catrin for it (rule welsh-listening-cues). */
function isWelshListeningCue({ courseCode, course, role, language } = {}) {
  return CATRIN_CUE_COURSES.includes(String(codeOf(courseCode || course) || ''))
    && require('./listening-bookend-roles.cjs').isListeningBookend(role) && isEnglish(language)
}

/** Is this pod one whose English known side the two clones stand in on? */
function isPodStandInPod(podId) { return POD_STANDIN_PODS.includes(String(podId || '')) }

/** The stand-in voice for a line of this pod, by the character's sex ('f' | 'm'); null off these pods or with no sex. */
function podStandInVoice({ podId, gender } = {}) {
  if (!isPodStandInPod(podId)) return null
  return POD_STANDIN_VOICE[gender] || null
}

/** Which sex a stand-in voice of these pods speaks for: 'm' (Aran PRO), 'f' (Catrin's clone), else null. */
function podStandInSexOf(voiceId) {
  if (!voiceId) return null
  for (const [sex, v] of Object.entries(POD_STANDIN_VOICE)) if (bare(v) === bare(voiceId)) return sex
  return null
}

/**
 * May a real take REPLACE the clip on this pod line's known side? Only when the current clip is one of the two stand-in voices
 * on a stand-in pod, and the take's sex (when given, as the take's human voice sex) is the stand-in's sex. A take whose sex is
 * not on record is refused (never guessed). Without takeSex the answer is only "is this clip a stand-in".
 */
function isReplaceablePodStandIn({ podId, voiceId, takeSex } = {}) {
  if (!isPodStandInPod(podId)) return false
  const sex = podStandInSexOf(voiceId)
  if (!sex) return false
  return takeSex === undefined ? true : takeSex === sex
}

/** The seed position of a slot: { seedNumber } or { phraseId: 'course:S0014L01B08' } or { legoId: 'S0014L01' }. */
function seedPositionOfSlot(slot = {}) {
  if (Number.isInteger(slot.seedNumber) && slot.seedNumber > 0) return slot.seedNumber
  const m = /(?:^|:)S(\d{3,5})L\d+/.exec(String(slot.phraseId || slot.legoId || ''))
  return m ? Number(m[1]) : null
}

module.exports = {
  BELTS,
  STANDIN_PACE,
  STANDIN_DEFAULT_PACE,
  STANDIN_MAX_PACE,
  beltOf,
  standInSpeed,
  STANDIN_POD_PACE,
  standInPodPace,
  paceIsPostRender,
  seedPositionOfSlot,
  ARAN_ENGLISH_CLONE,
  ARAN_ENGLISH_PRO_CLONE,
  RETIRED_STANDIN_VOICES,
  ARAN_CLONE_STANDIN_COURSES,
  ARAN_PRO_KNOWN_COURSES,
  ARAN_PRO_KNOWN_RULING,
  ARAN_PRO_KNOWN_PACE,
  ARAN_PRO_USUAL_PACE,
  GUIDE_PACE_ON,
  guidePace,
  auditionPace,
  isAranProKnownSlot,
  RULING,
  isCloneStandInCourse,
  isCloneStandInSlot,
  isStandInVoice,
  STANDIN_VOICE,
  isReplaceableStandIn,
  CATRIN_ENGLISH_CLONE,
  isCatrinCueSlot,
  CATRIN_CUE_COURSES,
  isWelshListeningCue,
  POD_STANDIN_PODS,
  POD_STANDIN_RULING,
  POD_STANDIN_VOICE,
  isPodStandInPod,
  podStandInVoice,
  podStandInSexOf,
  isReplaceablePodStandIn,
}
