/**
 * Human-voice-only courses — TTS is NEVER generated for these.
 *
 * OWNER RULING (Tom 2026-07-25): the Welsh courses cym_n_for_eng and
 * cym_s_for_eng are HUMAN-VOICED ONLY. No TTS may ever be minted for them —
 * their voices are real recordings, and a synthesised Welsh clip reaching a
 * learner is a quality defect the same way a child voice is. Their pending
 * audio_pass_requests were dismissed on the same day.
 *
 * The ruling is enforced two ways, the same defence pattern as the child-voice
 * blocklist (services/tts-service.cjs):
 *   1. CHOKEPOINT — tts-service.generate() refuses any call whose config
 *      carries a human-voice course code (fails non-retriably, "(403)").
 *   2. ENTRY GUARDS — pipeline entry points (phase8 /generate, the approved-
 *      audio-pass runner, the rescue/regen sweeps) skip these courses up front
 *      with a logged notice, so no work is even attempted downstream.
 *
 * All `cym_*` courses are treated as human-voiced: every Welsh course we ship
 * is human-recorded, so the prefix rule is the safe default and new Welsh
 * courses are covered without a code change. The explicit set documents the two
 * courses the ruling named.
 *
 * OWNER RULING (Tom 2026-07-27): bre_for_fra (Breton) is also HUMAN-VOICED
 * ONLY — Azure has no Breton voice, same policy as the cym_* courses. Its
 * pending audio_pass_request was dismissed the same day.
 * bre_for_eng (Breton for English speakers) is shut the same way, by the same
 * explicit entry (cs #344, 2026-11-25): Breton is human-voice-only, never TTS.
 *
 * OWNER RULING (Tom 2026-08-13), stated as a hard rule, not a one-off: Welsh is
 * PERMANENTLY EXCLUDED FROM EVERY TTS RENDER QUEUE. Aran's and Catrin's
 * recordings are never overwritten by synthesis. The trigger was the
 * premium-language recount of 2026-08-13 (docs/audio/noneng-per-language-recount-2026-08-13.md,
 * commit 66ebedd6) proposing ~23,442 Welsh renders even though 91% of Welsh
 * distinct texts already had human recordings and 23,960 content slots already
 * pointed at origin='human' clips. That recount was LANGUAGE-keyed, so the
 * course-code guard above could not see it — hence isHumanVoiceLang() and the
 * assertions below, which every queue builder must call.
 *
 * There is deliberately NO runtime bypass — no env var, no --force flag.
 * Including Welsh in a render queue requires an explicit code change to this
 * file, signed off by Tom. That is the "explicit new override" and nothing
 * cheaper counts as one.
 *
 * Welsh gaps are a RECORDING worklist for Aran and Catrin, never a render
 * backlog. Anything that reads a Welsh coverage gap as work-to-synthesise has
 * misread the estate.
 *
 * OWNER RULING (Tom 2026-08-14): pdc (Pennsylvania Dutch) is HUMAN-VOICED ONLY,
 * on the same terms as Welsh and Breton. It has no synthetic voice anywhere and
 * its speakers are a community Doug and Erik are recording; a German voice
 * reading a Pennsylvania Dutch line is the defect this prevents. The ruling was
 * taken together with admitting pdc to clip identity — the reference CSV gained
 * a database_code for pdc and thirteen other languages the same day
 * (docs/audio-language-guard-scoping-2026-08-14.md) — so this filter is what
 * makes that admission safe: pdc can now be WRITTEN as a clip language, and can
 * never be SYNTHESISED. pdc gaps are a recording worklist, never a render one.
 *
 * The same no-runtime-bypass rule applies: reinstating pdc as TTS-renderable is
 * a code change to this file with Tom's sign-off, nothing cheaper.
 *
 * OWNER RULING (Tom 2026-11-08, r-2026-11-08-welsh-courses-the-welsh-stays-human),
 * which SCOPES the 2026-07-25 ruling above and is the sign-off for this edit:
 * "Welsh courses: the Welsh stays human-recorded; the ENGLISH side of the Welsh
 * pods may be TTS/clones, one consistent pair (Tom-006+Charlotte or Aran PRO+
 * Catrin clone, his ear decides)." So on cym_* courses ONE slot opens to a
 * single named render: role 'known' AND a stated/resolved language that is
 * English — isWelshEnglishKnownSlot below. Keyed on the LANGUAGE as well as the
 * role, so a mis-tagged role cannot carry Welsh through. Everything else stays
 * shut exactly as before: every Welsh (target1/target2) and presentation slot,
 * Breton and pdc whole, and every BULK queue — isHumanVoiceCourse,
 * isHumanVoiceLang, renderableLangSql and assertNoHumanVoiceInQueue are
 * unchanged, so phase8 /generate, the audio-pass runner and the rescue/regen
 * sweeps still skip Welsh courses whole. The opening is for the one-clip render
 * route (/api/audio/render) and the tts-service chokepoint, which already
 * permitted a known-side English clip (2026-09-03). The nv2/sv2 stand-in rule
 * (aran-clone-standin.cjs) keeps its own one-voice restriction on those courses.
 *
 * SAME RULING, EVERY KNOWN LANGUAGE (cs #855, 2026-12-31): the ruling is about the
 * WELSH, so a Welsh course for speakers of another language (cym_for_kor) opens its
 * own known side too: isWelshKnownLanguageSlot below. Prompts, listening bookends
 * and introductions, in the course's own known language only. What such a line may
 * SAY, and in whose voice, is shared/welsh-known-line.cjs. The for_eng courses never
 * match it, and Breton, pdc and every bulk queue stay shut as before.
 */

const HUMAN_VOICE_COURSES = new Set([
  'cym_n_for_eng',
  'cym_s_for_eng',
  'bre_for_fra',
  'bre_for_eng',
  'pdc_for_eng',
]);

/**
 * Target languages that are human-voiced only. The course-code rule above keys
 * on `<target>_for_<known>`; this one keys on the target language alone, which
 * is the unit per-language render counting works in.
 */
const HUMAN_VOICE_TARGET_LANGS = new Set([
  'cym',
  'cym_n',
  'cym_s',
  'bre',
  'pdc',
]);

/**
 * @param {string} courseCode
 * @returns {boolean} true if the course is human-voiced only (no TTS ever)
 */
function isHumanVoiceCourse(courseCode) {
  const code = String(courseCode || '');
  return HUMAN_VOICE_COURSES.has(code) || /^cym_/.test(code) || /^pdc_/.test(code);
}

/**
 * THE ONE SLOT-LEVEL EXCEPTION (Aran 2026-10-29, job #557; services/shared/aran-clone-standin.cjs): the English
 * KNOWN slot of cym_nv2_for_eng / cym_sv2_for_eng may be spoken by Aran's own clone as a stand-in until his real
 * take replaces it. Everything else about a human-voice course — every Welsh slot, the live cym_n/cym_s courses,
 * every other cym_* course, intros — is exactly as blocked as isHumanVoiceCourse says. The render resolver and
 * the provider ladder ask THIS, never isHumanVoiceCourse alone, when they know the slot.
 *
 * @param {{courseCode:string, role:string, language:string}} slot - language as resolved for the slot (stated or the role's own side)
 * @returns {boolean} true if no TTS may be rendered for this slot
 */
function isHumanVoiceSlotBlocked({ courseCode, role, language } = {}) {
  if (isWelshSpeakersKnownSide({ courseCode, role })) return true
  if (!isHumanVoiceCourse(courseCode)) return false
  if (isWelshAranPresentationSlot({ courseCode, role, language })) return false
  if (isWelshEnglishKnownSlot({ courseCode, role, language })) return false
  if (isWelshKnownLanguageSlot({ courseCode, role, language })) return false
  return !require('./aran-clone-standin.cjs').isCloneStandInSlot({ courseCode, role, language })
}

// Tom 2026-12-10, cs190: v1/v2 presentation slots use Aran through the
// ordinary English intro chain. This does not open Welsh speech or bulk TTS.
function isWelshAranPresentationSlot({ courseCode, role, language } = {}) {
  return ['cym_n_for_eng', 'cym_s_for_eng', 'cym_nv2_for_eng', 'cym_sv2_for_eng'].includes(courseCode)
    && role === 'presentation'
    && ['eng', 'en'].includes(String(language || '').trim().toLowerCase().split(/[-_]/)[0])
}

/**
 * THE WELSH COURSES' ENGLISH SIDE (Tom 2026-11-08, r-2026-11-08-welsh-courses-the-welsh-stays-human): a cym_*
 * course, role 'known' or a listening bookend, and a language that is English ('eng'/'en', any region suffix). Silence is NOT English —
 * the caller resolves the role's own side first; an unstated language here is refused. Breton and pdc never match.
 *
 * @param {{courseCode:string, role:string, language:string}} slot
 * @returns {boolean} true if this slot may be synthesised under the 2026-11-08 ruling
 */
function isWelshEnglishKnownSlot({ courseCode, role, language } = {}) {
  if (!/^cym_/.test(String(courseCode || ''))) return false
  if (welshCourseOtherKnownLang(courseCode)) return false // its learner does not speak English to us: a line called English there is a wrong label (cs #855)
  // Listening bookends are English known-side narration too; no other role is widened.
  if (require('./listening-bookend-roles.cjs').knownSlotForBookend(role) !== 'known') return false
  return ['eng', 'en'].includes(String(language || '').trim().toLowerCase().split(/[-_]/)[0])
}

/**
 * The learner's side of a course FOR Welsh speakers (ita_for_cym) is Welsh, whatever language a caller states for it: before
 * cs #855 'cy' or 'ita' stated on that side got past the check, which knew only the spelling 'cym'.
 */
function isWelshSpeakersKnownSide({ courseCode, role } = {}) {
  return /_for_cym(?:_|$)/.test(String(courseCode || ''))
    && (role === 'presentation' || require('./listening-bookend-roles.cjs').knownSlotForBookend(role) === 'known')
}

/** The known language (iso3) of a cym_* course for speakers of a language other than English; null for every other course. */
function welshCourseOtherKnownLang(courseCode) {
  const m = /^cym_(?:.*_)?for_([a-z]{3})(?:_|$)/.exec(String(courseCode || ''))
  return m && m[1] !== 'eng' && !HUMAN_VOICE_TARGET_LANGS.has(m[1]) ? m[1] : null
}

/**
 * Learner's-side clips that only /api/audio/render may voice, because only it reads the line for Welsh: a Welsh course not for
 * English speakers, and a course for Welsh speakers (which /render then refuses outright). The one-clip regenerate routes ask this.
 */
function isKnownSideRenderRouteOnly({ courseCode, role } = {}) {
  return (role === 'known' || role === 'presentation') && !!(welshCourseOtherKnownLang(courseCode) || isWelshSpeakersKnownSide({ courseCode, role }))
}

/** One spelling per language: iso3, iso1 or a locale in any region. Chinese is stored as both zho and cmn. */
function sameLanguage(a, b) {
  const { toIso3 } = require('../language-code-service.cjs')
  const norm = (l) => { const c = toIso3(String(l).trim().toLowerCase().split(/[-_]/)[0]); return c === 'cmn' ? 'zho' : c }
  return norm(a) === norm(b)
}

/**
 * A WELSH COURSE'S KNOWN SIDE IN ANY LANGUAGE BUT ENGLISH (cs #855; English has its own rules above): role 'known', a
 * listening bookend or 'presentation', in the course's OWN known language ('kor', 'ko', 'ko-KR' on cym_for_kor). Silence,
 * Welsh and any third language are refused.
 */
function isWelshKnownLanguageSlot({ courseCode, role, language } = {}) {
  const known = welshCourseOtherKnownLang(courseCode)
  if (!known || !language) return false
  if (role !== 'presentation' && require('./listening-bookend-roles.cjs').knownSlotForBookend(role) !== 'known') return false
  return sameLanguage(language, known)
}

/**
 * Can ANY slot of this course be rendered one at a time? The render resolver asks this before it reads the course
 * row, so a whole-course refusal stays immediate for Breton/pdc while cym_* reaches the slot check above.
 */
function hasRenderableSlot(courseCode) {
  if (!isHumanVoiceCourse(courseCode)) return true
  return /^cym_/.test(String(courseCode || '')) || require('./aran-clone-standin.cjs').isCloneStandInCourse(courseCode)
}

/**
 * @param {string} lang - a target language code as stored in courses.target_lang
 * @returns {boolean} true if that language is human-voiced only (no TTS ever)
 */
function isHumanVoiceLang(lang) {
  const code = String(lang || '');
  return HUMAN_VOICE_TARGET_LANGS.has(code) || /^cym?([-_]|$)/i.test(code) || /^pdc(_|$)/.test(code);
}

/**
 * SQL fragment excluding human-voice target languages, for queue-building
 * queries that count or select render work per language. Parameterless so it
 * can be interpolated straight into a query string.
 *
 * @param {string} col - the qualified target_lang column, e.g. 'c.target_lang'
 * @returns {string} a boolean SQL expression that is TRUE for renderable rows
 */
function renderableLangSql(col) {
  const list = [...HUMAN_VOICE_TARGET_LANGS].map(l => `'${l}'`).join(', ');
  return `(${col} NOT IN (${list}) AND ${col} !~ '^cym(_|$)' AND ${col} !~ '^pdc(_|$)')`;
}

/**
 * Hard gate for anything that builds or proposes a TTS render queue.
 *
 * Call it on the finished queue, not just on the inputs: the point is that a
 * language or course that slipped through an upstream filter fails loudly here
 * rather than quietly appearing in a cost table. Throws — a contaminated queue
 * is never partially usable, because the whole number it reports is wrong.
 *
 * @param {Array} items - the queue rows
 * @param {object} opts
 * @param {string} opts.context - what is being built, named in the error
 * @param {(item:any)=>string} [opts.lang] - read a target language off a row
 * @param {(item:any)=>string} [opts.course] - read a course code off a row
 */
function assertNoHumanVoiceInQueue(items, { context, lang, course } = {}) {
  const offenders = [];
  for (const item of items || []) {
    const l = lang ? lang(item) : undefined;
    const c = course ? course(item) : undefined;
    if ((l && isHumanVoiceLang(l)) || (c && isHumanVoiceCourse(c))) offenders.push(c || l);
  }
  if (offenders.length) {
    const shown = [...new Set(offenders)].slice(0, 10).join(', ');
    throw new Error(
      `Human-voice content in a TTS render queue (${context}): ${shown}` +
      ` — ${offenders.length} row(s). Welsh, Breton and Pennsylvania Dutch are human-voiced only` +
      ` and are permanently excluded from every render queue (Tom 2026-08-14; 2026-08-13;` +
      ` 2026-07-25; 2026-07-27). Their coverage` +
      ` gaps are a recording worklist for their recordists, not renders. Filter them out at the` +
      ` query, or, to genuinely change the policy, edit services/shared/human-voice-courses.cjs` +
      ` with Tom's sign-off — there is no runtime override on purpose.`
    );
  }
}

module.exports = {
  HUMAN_VOICE_COURSES,
  HUMAN_VOICE_TARGET_LANGS,
  isHumanVoiceCourse,
  isHumanVoiceSlotBlocked,
  isWelshAranPresentationSlot,
  isWelshEnglishKnownSlot,
  isWelshKnownLanguageSlot,
  welshCourseOtherKnownLang,
  isWelshSpeakersKnownSide,
  sameLanguage,
  isKnownSideRenderRouteOnly,
  hasRenderableSlot,
  isHumanVoiceLang,
  renderableLangSql,
  assertNoHumanVoiceInQueue,
};
