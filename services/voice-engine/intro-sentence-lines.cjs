/**
 * THE "INTRODUCTIONS" CARD — every LEGO intro of the new Welsh courses, read WHOLE by the reader whose voice they are in.
 *
 * Aran, 2026-10-29 (job #587; he leads the Welsh method), verbatim: "I'd like to change how we do intro pieces for the
 * new Welsh courses - I would like to have an introduction item card in my English recording booth, and I would like to
 * record the full sentence for each introduction in there - we don't need to break up into English bits and Welsh bits,
 * because I can do both in one sentence. This will sound much more natural to the learners."
 *
 *   introsentence:<course_legos.id>
 *
 * WHICH LEGOs: of a humanSplicedIntros course (voicing-policy) whose voice is this reader, `is_new`, with both English
 * and Welsh words, and whose intro is not made by anybody else: presentation_audio_id empty, or held by a clip of THIS
 * voice (a spliced intro of his, which his whole-sentence take replaces; or his own take, so a LEGO stays on the card,
 * counted recorded, rather than shrinking it). An intro in another voice is never displaced from here.
 *
 * THE WORDS are humanIntroText — "The Welsh for <src>X</src> is <tgt>Y</tgt>." — the very text the spliced intros were
 * stored under, so the take is the same clip identity a splice would have been (and swaps a spliced row in place,
 * versioned, when one exists). The booth renders the markup (RecordistRoom segmentsFor); he reads the words.
 *
 * ORDER: course running order, earliest first — the seed's SERVED position (course_running_order, the order the player
 * walks; seed number only on a course with no running order; seeds an order leaves out go last), then LEGO — so he
 * can record the start of the course first. TWO CARDS, North and South SEPARATELY (Aran, 2026-11-02: he could not find
 * the one shared card and wants to concentrate on them; booth-home trackKeyOf 'introsentence.<courseCode>'), in batches
 * of 100.
 *
 * SHARED: an intro whose words are identical in North and South is on BOTH cards, and is recorded ONCE: each card's
 * line carries every other copy (both courses) in duplicateOf, so the take fills every slot and slotFilledBy, spanning
 * all copies, counts it recorded on the other card too. Twice in one course folds to that course's earliest LEGO.
 *
 * RECORDED = any copy's presentation slot holds a whole-sentence take of this voice (slotFilledBy, scored
 * by slot alone). A spliced intro (spliced_from set) is NOT a recording of the sentence, so a LEGO with only a spliced
 * intro still asks for its take.
 *
 * Pure: no I/O. The reads are recordist-queue fetchIntroSentenceInputs; the take route is recordist-router
 * recordIntroSentenceTake, which links slots through services/shared/link-clip.cjs using planIntroSentenceLinks below.
 */
'use strict'

const humanIntro = require('../shared/human-intro-splice.cjs')
const { beltOf } = require('../shared/aran-clone-standin.cjs')
const { normalizeForAudio } = require('../shared/text-normalize.cjs')
// A pinned intro may name the one held clip it replaces in its own LEGO row (cs #572·AT, booth-wanted-phrases `replaces`).
const replaceableByRow = () => require('./booth-wanted-phrases.cjs').introReplaceableByRow()

const INTRO_SENTENCE_PREFIX = 'introsentence:'
const INTRO_SENTENCE_KIND = 'introsentence'

function introSentenceLineId(legoRowId) { return `${INTRO_SENTENCE_PREFIX}${legoRowId}` }

/** `introsentence:<rowId>` → {legoRowId}; null for anything else. */
function parseIntroSentenceLineId(lineId) {
  const raw = String(lineId || '')
  if (!raw.startsWith(INTRO_SENTENCE_PREFIX)) return null
  const legoRowId = raw.slice(INTRO_SENTENCE_PREFIX.length)
  return legoRowId && !legoRowId.includes(':') ? { legoRowId } : null
}

/** The intro courses this reader reads, in config order (North first), cast-filtered. */
function introSentenceCoursesFor(recordist, table) {
  const cast = Array.isArray(recordist.castCourses) ? new Set(recordist.castCourses) : null
  return humanIntro.humanIntroCoursesFor(recordist.spellings || [recordist.voiceId], table).filter((c) => !cast || cast.has(c.courseCode))
}

/** The intro a LEGO gets, or null when it has no words to introduce. */
function introTextOf(cfg, lego) {
  if (!cfg || !String(lego.known_text || '').trim() || !String(lego.target_text || '').trim()) return null
  return humanIntro.humanIntroText(cfg, lego)
}

/**
 * This reader's Introductions lines, queue-shaped.
 *
 * @param {object} recordist {voiceId, spellings, castCourses?}
 * @param {object} input
 * @param {object[]} input.legos  course_legos rows {id, course_code, seed_number, lego_index, lego_id, known_text, target_text, is_new, presentation_audio_id}
 * @param {Map<string,{voice:string, spliced:boolean}>} input.introClips  the clips in those presentation slots, by id
 * @param {(lego:object) => number} [input.positionOf]  where the LEGO's seed is served (recordist-queue seedPosition)
 * @param {(lego:object) => boolean} [input.isServed]  false for a seed its course's running order leaves out
 * @param {object} [table] humanSplicedIntros (tests)
 */
function introSentenceLinesFor(recordist, { legos = [], introClips = new Map(), positionOf = (l) => l.seed_number, isServed = () => true } = {}, table) {
  const courses = introSentenceCoursesFor(recordist, table)
  if (!courses.length) return []
  const spellings = recordist.spellings || [recordist.voiceId]
  const cfgOf = new Map(courses.map((c) => [c.courseCode, c]))
  const rank = new Map(courses.map((c, i) => [c.courseCode, i]))
  const held = (id) => (id ? introClips.get(String(id)) || null : null)
  const replaceable = replaceableByRow()
  // STRICTLY THE COURSE'S RUNNING ORDER (Aran, 2026-11-03, job #584): a LEGO of a seed the course does not serve is
  // never met by a learner, so it has no place on the card (it used to sit at the end: S0264L02, S0277L03, S0279L03).
  const served = legos.filter((l) => cfgOf.has(l.course_code) && isServed(l))
  const placeOf = coursePlaces(served, positionOf)
  const wanted = served
    .filter((l) => l.is_new)
    .filter((l) => { if (!l.presentation_audio_id) return true; if (replaceable.get(String(l.id)) === String(l.presentation_audio_id)) return true; const c = held(l.presentation_audio_id); return !!c && spellings.includes(c.voice) })
    .map((l) => ({ l, at: positionOf(l) }))
    .sort((a, b) => (a.at - b.at) || (a.l.lego_index - b.l.lego_index) || (rank.get(a.l.course_code) - rank.get(b.l.course_code)))
    .map((x) => x.l)
  // Every copy of each intro's words, across BOTH courses, in running order (a take fills all of them).
  const copiesOf = new Map()
  const first = []
  for (const l of wanted) {
    const text = introTextOf(cfgOf.get(l.course_code), l)
    if (!text) continue
    const key = normalizeForAudio(text)
    // A whole-sentence take of this voice in the slot; a splice is not one.
    const c = held(l.presentation_audio_id)
    const filledBy = c && !c.spliced ? c.voice : null
    const copy = { legoRowId: l.id, courseCode: l.course_code, legoId: l.lego_id || null, presentationAudioId: l.presentation_audio_id || null, filledBy }
    if (!copiesOf.has(key)) copiesOf.set(key, [])
    copiesOf.get(key).push({ l, text, copy })
  }
  // ONE LINE PER COURSE an intro's words appear in, on that course's earliest LEGO with them; its duplicateOf is every
  // OTHER copy, in either course, so one take fills both cards and both cards count it recorded (slotFilledBy spans all).
  const out = []
  for (const { courseCode } of courses) {
    for (const group of copiesOf.values()) {
      const head = group.find((g) => g.copy.courseCode === courseCode)
      if (!head) continue
      const l = head.l
      const others = group.filter((g) => g !== head).map((g) => g.copy)
      out.push({ at: positionOf(l), lego_index: l.lego_index, line: {
        id: introSentenceLineId(l.id),
        podId: null,
        order: Number.MAX_SAFE_INTEGER,
        text: head.text,
        knownText: null,
        speaker: null,
        courseCode: l.course_code,
        voiceId: recordist.voiceId,
        duplicateOf: others.map(({ filledBy, ...rest }) => rest),
        kind: INTRO_SENTENCE_KIND,
        role: 'presentation',
        slotFilledBy: [head.copy.filledBy, ...others.map((o) => o.filledBy)],
        byWords: false,
        legoRowId: l.id,
        legoId: l.lego_id || null,
        seedNumber: l.seed_number,
        presentationAudioId: l.presentation_audio_id || null,
        readStyle: 'natural',
        rerecordWanted: false,
        // WHERE IT SITS IN THE COURSE (Aran, 2026-11-03, job #584: "so he can add warmth knowing where each sits"):
        // the booth labels the line "North · LEGO 351 · seed 78 · green belt".
        coursePlace: placeOf.get(l.id) || null,
        // On the other course's card too (Aran, 2026-11-02): the booth says so, and the take fills both.
        sharedWith: [...new Set(others.map((o) => o.courseCode).filter((c) => c !== courseCode))],
      } })
    }
  }
  // North's card, then South's, each in its own running order.
  out.sort((a, b) => (rank.get(a.line.courseCode) - rank.get(b.line.courseCode)) || (a.at - b.at) || (a.lego_index - b.lego_index))
  return out.map((x) => x.line)
}

/**
 * WHERE EACH NEW LEGO SITS IN ITS COURSE, as a learner meets it: {legoN, seedPosition, belt} by LEGO row id.
 *   legoN        its place among the course's NEW LEGOs in running order (1 = the first LEGO the course teaches) — the
 *                same number the LEGO proof page shows (lego-proof-router buildProofList), counted over EVERY new LEGO,
 *                including the ones not on this card (an intro already in another voice), so the gaps are honest;
 *   seedPosition the seed's served position (course_running_order; seed number on a course without one);
 *   belt         that position's belt (aran-clone-standin beltOf — the course's own thresholds).
 * Takes only served LEGOs. Pure.
 */
function coursePlaces(legos, positionOf) {
  const out = new Map()
  const byCourse = new Map()
  for (const l of legos) {
    if (!l.is_new) continue
    if (!byCourse.has(l.course_code)) byCourse.set(l.course_code, [])
    byCourse.get(l.course_code).push({ l, at: positionOf(l) })
  }
  for (const rows of byCourse.values()) {
    rows.sort((a, b) => (a.at - b.at) || (a.l.lego_index - b.l.lego_index))
    rows.forEach(({ l, at }, i) => out.set(l.id, { legoN: i + 1, seedPosition: at, belt: beltOf(at) }))
  }
  return out
}

/**
 * The words a LEGO row's line stands for, if this reader is the voice of its course's intros. Null = not theirs, or
 * nothing to introduce: the take route answers 404, never files.
 */
function resolveIntroSentence(lego, recordist, table) {
  if (!lego || !recordist) return null
  const cfg = introSentenceCoursesFor(recordist, table).find((c) => c.courseCode === lego.course_code)
  const text = introTextOf(cfg, lego)
  return text ? { courseCode: lego.course_code, legoId: lego.lego_id || null, text } : null
}

/**
 * WHERE ONE WHOLE-SENTENCE TAKE GOES: the presentation slot of every copy the line stands for. Pure.
 *   empty slot                         → fill
 *   already this clip                  → nothing
 *   held by the clip a pin `replaces` (copy.legoRowId) → replace, same way (cs #572·AT)
 *   held by a clip of THIS voice       → replace (expectCurrent = what it holds; the old clip is left in place, never deleted)
 *   held by anybody else's clip        → left alone (reported)
 * @param {object[]} copies [{courseCode, legoId, presentationAudioId}]  as read NOW (link-clip re-checks at write time)
 * @param {string} audioId the filed take
 * @param {Map<string,string>} heldVoice clip id → voice_id of what the slots hold
 * @param {string[]} spellings this reader's voice spellings
 * @returns {{links: Map<courseCode, object[]>, leftAlone: object[]}}  links in link-clip's shape
 */
function planIntroSentenceLinks(copies, audioId, heldVoice, spellings) {
  const replaceable = replaceableByRow()
  const links = new Map()
  const leftAlone = []
  for (const c of copies) {
    if (!c || !c.legoId) continue
    const cur = c.presentationAudioId ? String(c.presentationAudioId) : null
    if (cur === String(audioId)) continue
    let link
    if (!cur) link = { legoId: c.legoId, role: 'presentation', audioId }
    else if (spellings.includes(heldVoice.get(cur)) || (c.legoRowId && replaceable.get(String(c.legoRowId)) === cur)) link = { legoId: c.legoId, role: 'presentation', audioId, replace: true, expectCurrent: cur }
    else { leftAlone.push({ ...c, heldBy: heldVoice.get(cur) || null }); continue }
    if (!links.has(c.courseCode)) links.set(c.courseCode, [])
    links.get(c.courseCode).push(link)
  }
  return { links, leftAlone }
}

module.exports = {
  INTRO_SENTENCE_PREFIX, INTRO_SENTENCE_KIND, introSentenceLineId, parseIntroSentenceLineId, introSentenceCoursesFor,
  introSentenceLinesFor, coursePlaces, resolveIntroSentence, planIntroSentenceLinks,
}
