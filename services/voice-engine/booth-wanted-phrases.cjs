/**
 * booth-wanted-phrases.cjs — ONE NAMED LIVE PRACTICE-PHRASE SLOT, put on ONE voice's booth by hand.
 *
 * Kai, 2026-11-23 18:02Z (cs #907, after forum t/42492/183 and cs #903·AK): "Dan records it. He
 * does record practice phrases, there are a bunch in his queue." The phrase is cym_s_for_eng
 * S0114L01U16, "wnest ti wylio’r ffilm ’na?". Its male clip was a January legacy-import mislabel
 * (f78e7f05 says S0202L01B07's sentence) and was unlinked by #899·AK, so the slot is EMPTY and the
 * new app drops the phrase.
 *
 * WHY A LIST IN CODE, NOT THE PHRASE PLAN OR A RE-QUEUE GRANT:
 *   - Live cym_n / cym_s practice phrases are never in the booth's phrase plan (phrase-queue.cjs
 *     PHRASE_QUEUE_COURSES holds only the sandboxes and Frisian), and widening that would put
 *     thousands of live lines on booths. The phrases on Dan's booth are cym_sv2_for_eng's.
 *   - cym_sv2_for_eng's copy of this phrase carries the SAME legacy clips (target1 e549b9be, target2
 *     empty) and sv2 casts target2 to Eleri, so no sandbox line of these words ever reaches Dan.
 *   - A re-queue grant (rerecord_wanted.requeue_for, recordist-queue requeueGrant) hangs off a CLIP;
 *     this slot has none.
 * So the grant is this list: each entry names a phrase row, the slot, the voice, and the exact words.
 *
 * WHICH SLOT: in the legacy cym_s_for_eng phrase rows target1 is the FEMALE take and target2 the MALE
 * one (this row: target1 = e549b9be female legacy; the mislabelled male f78e7f05 sat in target2).
 * The booth's seed cast puts Dan on cym_s target1 (welsh-seed-queues-588), which is why the take
 * route's cast check is bypassed for exactly the slot named here, and nothing else.
 *
 * THE RULES, each enforced where it is used:
 *   - SERVED only while the row still says these words and the slot is EMPTY (not recorded) or holds
 *     this voice's own clip (recorded). A slot holding anybody else's clip is not served at all.
 *   - LINKED fill-only: recordPhraseTake → linkPhraseTake updates `<slot> IS NULL` only, so a slot
 *     that filled meanwhile is never overwritten, and nothing is deleted.
 *   - The grant lapses by itself if the row's words change (wantedFor compares spoken words).
 * Reversible: delete the entry. Its take stays a clip; the slot keeps it unless someone unlinks it.
 *
 * Pure: no I/O. recordist-queue.cjs reads the rows; recordist-router.cjs asks wantedFor.
 */
'use strict'

const { spokenWordsKey } = require('../shared/spoken-words.cjs')

const WANTED_KIND = 'wantedphrase'
/** Same string as recordist-queue PINNED_KIND: the 'Record these first' card. */
const PINNED_KIND = 'pinned'

const WANTED_PHRASE_SLOTS = Object.freeze([
  Object.freeze({
    phraseId: 'cym_s_for_eng:S0114L01U16',
    courseCode: 'cym_s_for_eng',
    role: 'target2',
    voiceId: 'human_dan_cym_s',
    text: 'wnest ti wylio’r ffilm ’na?',
    why: 'Kai 2026-11-23 18:02Z: Dan records it (forum t/42492/183; slot emptied by #899·AK; cs #907)',
  }),
  // COMPONENT S1276L02C02 'yn hirach' (Aran 2026-12-08, cs #544·AR event 422edea6; #572·AR): the re-cut LEGO's second
  // component. The text change emptied both Welsh slots; no exact take exists for either voice (same-words planner, 0
  // matches) and the row has no clip, so a pin_top want cannot hang off it. Components are not in the phrase plan, so
  // this list is the only way to put it on a booth. `pinReason` draws it on 'Record these first' while the slot is empty.
  ...[['target1', 'human_catrinlliar_cym_n'], ['target2', 'human_aran_cym_n']].map(([role, voiceId]) => Object.freeze({
    phraseId: 'cym_nv2_for_eng:S1276L02C02',
    courseCode: 'cym_nv2_for_eng',
    role,
    voiceId,
    text: 'yn hirach',
    pinReason: 'yn hirach — needed for launch',
    pinnedAt: '2026-12-08',
    why: 'Aran 2026-12-08: needed for the North v2 launch Wed 9 Dec (cs #544·AR, #572·AR)',
  })),
])

/**
 * PINNED PHRASE LINES (Aran, 2026-12-03, cs #362): booth phrase-plan lines drawn on 'Record these first' instead of
 * their phrase batch or the Re-record card. These five cym_sv2_for_eng South rows were text-changed by cs #352
 * (edit event c6eb22a3); target1 AND target2 are empty, so they are silent until Eleri reads them. #65·AO's pin_top
 * want hangs off a CLIP; these slots have none, so the pin is this list. The line is the plan's own phrase line
 * (same id, same take route recordPhraseTake -> linkPhraseTake, fill-empty only on her cast slot target2), only
 * drawn elsewhere while UNRECORDED; once her take lands it goes back to its batch as recorded. The pin lapses by
 * itself if a row's words change. Reversible: delete the entry.
 */
const PINNED_PHRASE_LINES = [
  ['cym_sv2_for_eng:S1271L02B01', 'dod gyda ni mis nesa’'],
  ['cym_sv2_for_eng:S1293L04B01', 'cwrdd â fi ’fory'],
  ['cym_sv2_for_eng:S1293L04B03', 'cwrdd â fi prynhawn ’ma'],
  ['cym_sv2_for_eng:S1510L03B01', 'rhywle ffor’ hyn'],
  ['cym_sv2_for_eng:S1510L03B03', 'rhywle ar bwys y fynedfa'],
].map(([phraseId, text]) => Object.freeze({ phraseId, role: 'target2', voiceId: 'human_eleri_cym_s', text }))

/**
 * NV2 ROWS #364 RE-WORDED (Aran, 2026-12-03, cs #364/#383): Aran's accepted North proof fixes (edit event 9655255e)
 * changed these cym_nv2_for_eng rows, and the text-change trigger emptied their slots. One entry per EMPTY slot, read
 * live after the edit — a slot that kept a take is not listed. nv2 casts target1 to Catrin (human_catrinlliar_cym_n),
 * target2 to Aran (human_aran_cym_n), and the known side to ONE voice per course (buildPhrasePlan seedCastEntry
 * 'known' = human_aran_eng): practice phrases have no women's English line, so nothing goes to Catrin's English
 * booth. Same rules as #362: fill-empty only, lapses if the words change, reversible by deleting the entry.
 */
const NV2_364_PINS = [
  ['target1', 'human_catrinlliar_cym_n', [
    ['S0046L01B04', 'mi fedri di ddeud rhywbeth'],
    ['S0046L01B05', 'mi fedri di ddeud rhywbeth rŵan'],
    ['S0046L01B07', 'ond mi fedri di ddeud rhywbeth rŵan'],
    ['S0073L04B04', 'dw i’n nabod rhywun sy’n nabod chdi'],
    ['S0073L04B05', 'dw i’n nabod rhywun sy’n nabod chdi yn dda iawn'],
    ['S0073L04B06', 'mae gen i ffrind sy’n nabod chdi'],
    ['S0073L04U03', 'rhywun neithiwr sy’n nabod chdi yn dda'],
    ['S0073L04U04', 'rhywun sy’n nabod chdi'],
    ['S0105L01B06', 'wnes i ddim gwneud beth o’n i isio'],
    ['S0123L01B04', 'wela i chdi penwythnos nesa’'],
    ['S0136L01B04', 'chlywes i ddim beth oedd o isio gwneud'],
    ['S1023L03U07', 'diolch yn fawr, dw i’n mynd i ymarfer siarad cyn bo hir'],
    ['S1025L01U06', 'diolch yn fawr, dw i angen ymlacio cyn i mi orfod cyfarfod fy mam'],
    ['S1031L01U01', 'oeddat ti isio siarad ond chest ti ddim cyfle'],
  ]],
  ['target2', 'human_aran_cym_n', [
    ['S0046L01B04', 'mi fedri di ddeud rhywbeth'],
    ['S0046L01B05', 'mi fedri di ddeud rhywbeth rŵan'],
    ['S0046L01B07', 'ond mi fedri di ddeud rhywbeth rŵan'],
    ['S0073L04B04', 'dw i’n nabod rhywun sy’n nabod chdi'],
    ['S0073L04B05', 'dw i’n nabod rhywun sy’n nabod chdi yn dda iawn'],
    ['S0073L04B06', 'mae gen i ffrind sy’n nabod chdi'],
    ['S0073L04U03', 'rhywun neithiwr sy’n nabod chdi yn dda'],
    ['S0073L04U04', 'rhywun sy’n nabod chdi'],
    ['S0105L01B06', 'wnes i ddim gwneud beth o’n i isio'],
    ['S0123L01B04', 'wela i chdi penwythnos nesa’'],
    ['S0136L01B04', 'chlywes i ddim beth oedd o isio gwneud'],
    ['S1031L01U01', 'oeddat ti isio siarad ond chest ti ddim cyfle'],
  ]],
  ['known', 'human_aran_eng', [
    ['S0046L01B04', 'you could say something'],
    ['S0046L01B05', 'you could say something now'],
    ['S0046L01B07', 'but you could say something now'],
    ['S0105L01B06', 'I didn’t do what I wanted'],
    ['S0136L01B04', 'I didn’t hear what he wanted to do'],
    ['S1031L01U01', 'you wanted to speak but you didn’t get a chance'],
    ['S1063L02B01', 'that you don’t mind making mistakes'],
    ['S1063L02B02', 'that you don’t mind if I’m tired'],
  ]],
].flatMap(([role, voiceId, rows]) => rows.map(([id, text]) => Object.freeze({ phraseId: `cym_nv2_for_eng:${id}`, role, voiceId, text })))
/**
 * NV2 ROWS #384 RE-WORDED (Aran's choices on the 8 open North proof flags, 2026-12-03, cs #384·AO, edit event
 * 5e7d2b8e): LEGO S1573L02 re-cut to 'gwneud y gwyliau’n arbennig iawn' = 'to make the holidays very special' and its
 * 10 build/use phrases re-worded round 'gwneud'; the text-change trigger emptied every slot of the 10 (read live after
 * the edit). Same cast and rules as NV2_364_PINS (target1 Catrin, target2 Aran, known human_aran_eng).
 */
const NV2_384_PINS = [
  ['target1', 'human_catrinlliar_cym_n', [
    ['S1573L02B01', 'dw i isio gwneud y gwyliau’n arbennig iawn'],
    ['S1573L02B02', 'dw i’n trio gwneud y gwyliau’n arbennig iawn ar hyn o bryd'],
    ['S1573L02B03', 'ond dw i isio gwneud y gwyliau’n arbennig iawn'],
    ['S1573L02B04', 'dw i isio gwneud y gwyliau’n arbennig iawn eto'],
    ['S1573L02U01', 'dw i ddim isio stopio achos dw i’n trio gwneud y gwyliau’n arbennig iawn'],
    ['S1573L02U02', 'dw i wedi blino ond dw i isio gwneud y gwyliau’n arbennig iawn'],
    ['S1573L02U03', 'dw i isio stopio am saib ond dw i’n trio gwneud y gwyliau’n arbennig iawn'],
    ['S1573L02U04', 'mae hi mor hwyr ond dw i isio gwneud y gwyliau’n arbennig iawn heno'],
    ['S1573L02U05', 'dw i isio gwneud y gwyliau’n arbennig iawn yn yr Eidal'],
    ['S1573L02U06', 'dw i isio gwneud y gwyliau’n arbennig iawn rŵan achos mae hi wedi bod yn hyfryd tu allan'],
  ]],
  ['target2', 'human_aran_cym_n', [
    ['S1573L02B01', 'dw i isio gwneud y gwyliau’n arbennig iawn'],
    ['S1573L02B02', 'dw i’n trio gwneud y gwyliau’n arbennig iawn ar hyn o bryd'],
    ['S1573L02B03', 'ond dw i isio gwneud y gwyliau’n arbennig iawn'],
    ['S1573L02B04', 'dw i isio gwneud y gwyliau’n arbennig iawn eto'],
    ['S1573L02U01', 'dw i ddim isio stopio achos dw i’n trio gwneud y gwyliau’n arbennig iawn'],
    ['S1573L02U02', 'dw i wedi blino ond dw i isio gwneud y gwyliau’n arbennig iawn'],
    ['S1573L02U03', 'dw i isio stopio am saib ond dw i’n trio gwneud y gwyliau’n arbennig iawn'],
    ['S1573L02U04', 'mae hi mor hwyr ond dw i isio gwneud y gwyliau’n arbennig iawn heno'],
    ['S1573L02U05', 'dw i isio gwneud y gwyliau’n arbennig iawn yn yr Eidal'],
    ['S1573L02U06', 'dw i isio gwneud y gwyliau’n arbennig iawn rŵan achos mae hi wedi bod yn hyfryd tu allan'],
  ]],
  ['known', 'human_aran_eng', [
    ['S1573L02B01', 'I want to make the holidays very special'],
    ['S1573L02B02', 'I’m trying to make the holidays very special at the moment'],
    ['S1573L02B03', 'but I want to make the holidays very special'],
    ['S1573L02B04', 'I want to make the holidays very special again'],
    ['S1573L02U01', 'I don’t want to stop because I’m trying to make the holidays very special'],
    ['S1573L02U02', 'I’m tired but I want to make the holidays very special'],
    ['S1573L02U03', 'I want to stop for a rest but I’m trying to make the holidays very special'],
    ['S1573L02U04', 'it’s so late but I want to make the holidays very special tonight'],
    ['S1573L02U05', 'I want to make the holidays very special in Italy'],
    ['S1573L02U06', 'I want to make the holidays very special now because it’s been lovely outdoors'],
  ]],
].flatMap(([role, voiceId, rows]) => rows.map(([id, text]) => Object.freeze({ phraseId: `cym_nv2_for_eng:${id}`, role, voiceId, text })))
PINNED_PHRASE_LINES.push(...NV2_364_PINS, ...NV2_384_PINS)
Object.freeze(PINNED_PHRASE_LINES)

/**
 * PINNED INTRODUCTIONS (Aran, 2026-12-03, cs #364/#383): #364 inserted LEGO S0030L02 'diddorol' = 'interesting'
 * (course_legos row 083f2944); its whole-sentence intro has no take. Its Introductions line (intro-sentence-lines.cjs,
 * id `introsentence:<lego row id>`) is drawn on 'Record these first' instead of the Introductions card while
 * UNRECORDED; same id, same take route (recordIntroSentenceTake), so the take fills the same presentation slots
 * (every same-words copy, both courses) and the line goes back to its card as recorded. A same-words line of another
 * course is not asked for again while this one is pinned (one take does both). Lapses if the words change.
 */
const PINNED_INTRO_LINES = Object.freeze([
  Object.freeze({ lineId: 'introsentence:083f2944-2980-4e35-b0db-8c1262f6b1f6', voiceId: 'human_aran_eng', text: 'The Welsh for <src>interesting</src> is <tgt>diddorol</tgt>.' }),
  // cs #384·AO (event 5e7d2b8e): S0123L03 re-cut to 'yn nes ymlaen', S0224L01 English now 'to give it to him' (both
  // intros emptied by the text change); S1573L02 re-cut (its intro never had a take; new words).
  Object.freeze({ lineId: 'introsentence:eda78575-eff2-440c-83b6-599a52fae3a2', voiceId: 'human_aran_eng', text: 'The Welsh for <src>later</src> is <tgt>yn nes ymlaen</tgt>.' }),
  Object.freeze({ lineId: 'introsentence:d1339fe7-b713-423f-a9eb-b47b8ac1962d', voiceId: 'human_aran_eng', text: 'The Welsh for <src>to give it to him</src> is <tgt>rhoi fo iddo fo</tgt>.' }),
  Object.freeze({ lineId: 'introsentence:8faf22c0-8239-4aa4-a4c4-5c83bbaa8e11', voiceId: 'human_aran_eng', text: 'The Welsh for <src>to make the holidays very special</src> is <tgt>gwneud y gwyliau’n arbennig iawn</tgt>.' }),
  // cs #305 (Aran 12-07, Deborah's North v2 proofread): S1087L02 relabelled 'ydyn nhw?'/'are they?' -> 'ydyn nhw'/'they
  // are' (the question is taught at S0141L01; its phrases are fronted statements). Inert until the row says these words
  // (ops/relabel-s1087l02-305/edit.json, applied by an admin:all holder); the intro never had a take.
  Object.freeze({ lineId: 'introsentence:17cc6bba-0ce2-4db7-8aee-95e96c36a599', voiceId: 'human_aran_eng', text: 'The Welsh for <src>they are</src> is <tgt>ydyn nhw</tgt>.' }),
])

/** Is this Introductions line (`{id, kind:'introsentence', text}`) pinned for this reader? */
function isPinnedIntroLine(line, spellings, pins = PINNED_INTRO_LINES) {
  if (!line || line.kind !== 'introsentence') return false
  return pins.some((p) => (spellings || []).includes(p.voiceId) && line.id === p.lineId && spokenWordsKey(line.text) === spokenWordsKey(p.text))
}

/** Is this phrase-plan line (`{role, text, copies:[{phraseId}]}`; one line may carry several same-words rows) pinned for this reader? */
function isPinnedPhraseLine(line, spellings, pins = PINNED_PHRASE_LINES) {
  if (!line || !Array.isArray(line.copies)) return false
  return pins.some((p) => (spellings || []).includes(p.voiceId) && line.role === p.role &&
    line.copies.some((c) => c.phraseId === p.phraseId) && spokenWordsKey(line.text) === spokenWordsKey(p.text))
}

function isWantedVoice(want, spellings) {
  return (spellings || []).includes(want.voiceId)
}

/** The entry granting this reader this phrase slot, while the row still says its words; else null. */
function wantedFor({ phraseId, role, spellings, rowText }, wants = WANTED_PHRASE_SLOTS) {
  const want = wants.find((w) => w.phraseId === phraseId && w.role === role && isWantedVoice(w, spellings))
  if (!want) return null
  if (rowText !== undefined && spokenWordsKey(rowText) !== spokenWordsKey(want.text)) return null
  return want
}

/** Every entry for this reader. */
function wantsForVoice(spellings, wants = WANTED_PHRASE_SLOTS) {
  return wants.filter((w) => isWantedVoice(w, spellings))
}

/**
 * The booth lines, in finishQueue's input shape. `rowsById` holds the phrase rows (id, seed_number,
 * known_text, target_text, <role>_audio_id); `voiceOfClip` maps a slot's clip id to its voice_id.
 * The line id is a phrase line id, so a take goes through recordPhraseTake.
 */
function wantedPhraseLinesFor(recordist, { rowsById = new Map(), voiceOfClip = new Map() } = {}, wants = WANTED_PHRASE_SLOTS) {
  const spellings = recordist.spellings || [recordist.voiceId]
  const out = []
  for (const w of wantsForVoice(spellings, wants)) {
    const row = rowsById.get(w.phraseId)
    if (!row || !wantedFor({ phraseId: w.phraseId, role: w.role, spellings, rowText: row.target_text }, wants)) continue
    const held = row[`${w.role}_audio_id`] || null
    const holder = held ? (voiceOfClip.get(held) || 'other') : null
    if (holder && !spellings.includes(holder)) continue
    out.push({
      id: `phrase:${w.phraseId}:${w.role}`,
      order: 0,
      seedOrder: 0,
      text: row.target_text,
      knownText: row.known_text || null,
      speaker: null,
      courseCode: w.courseCode,
      voiceId: recordist.voiceId,
      duplicateOf: [],
      // A PINNED want (pinReason set) is drawn on 'Record these first' with its reason while the slot is EMPTY; once
      // this voice's take fills it, it is a plain wanted line again (recorded), off the pinned card.
      kind: (w.pinReason && !holder) ? PINNED_KIND : WANTED_KIND,
      pinReason: (w.pinReason && !holder) ? w.pinReason : null,
      pinnedAt: (w.pinReason && !holder) ? (w.pinnedAt || null) : null,
      role: w.role,
      seedNumber: row.seed_number || null,
      // Recorded by THIS SLOT only: a take of the words that never reached the slot is not done.
      slotFilledBy: holder ? [holder] : [],
      byWords: false,
      readStyle: 'natural',
      rerecordWanted: false,
    })
  }
  return out
}

module.exports = { PINNED_PHRASE_LINES, isPinnedPhraseLine, PINNED_INTRO_LINES, isPinnedIntroLine, WANTED_KIND, WANTED_PHRASE_SLOTS, wantedFor, wantsForVoice, wantedPhraseLinesFor }
