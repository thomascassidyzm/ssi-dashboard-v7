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
/**
 * NV2 ROWS #658 RE-WORDED (Aran, 2026-12-08, cs #658·AR, edit events 1d6238b7 + ca90b581): "that" added to the English
 * of every bo’/bod/fo’/fod LEGO (finite clause) and, taught prompt locked, to every carrier phrase. The text-change
 * trigger emptied each known slot; his PRO clone stands in until his take lands. Known side only (the Welsh did not
 * change). Same rules as NV2_364_PINS: fill-empty only, lapses if the words change, reversible by deleting the entry.
 */
const NV2_658_PINS = [
  ['known', 'human_aran_eng', [
    ['S0202L02B03', 'do you think that we need to wait for them?'],
    ['S1063L02B03', 'I heard that you don’t mind'],
    ['S1063L02B04', 'are you sure that you don’t mind?'],
    ['S1063L02U06', 'I’m happy that you don’t mind, but I’m tired'],
    ['S1063L02U02', 'are you sure that you don’t mind if I’m tired?'],
    ['S1063L02U03', 'thank you, I’m happy that you don’t mind'],
    ['S1063L02U01', 'he told me that you don’t mind making mistakes'],
    ['S1063L02U04', 'I heard that you don’t mind making mistakes in Welsh'],
    ['S1149L03U01', 'I hope that you don’t mind'],
    ['S1183L02B03', 'I’m afraid that I haven’t seen them'],
    ['S1183L02B04', 'I’m sorry that I haven’t seen them today'],
    ['S1183L02U01', 'I’m afraid that I haven’t seen them since last night'],
    ['S1183L02U03', 'I’m surprised that I haven’t seen them since last weekend'],
    ['S1183L02U04', 'I’m sorry that I haven’t seen them yet but I’ll ask him'],
    ['S1183L02U06', 'I’m afraid that I haven’t seen them this afternoon'],
    ['S1183L02U02', 'thank you, but I’m afraid that I haven’t seen them'],
    ['S1185L03U03', 'I’m afraid that you left them at work'],
    ['S1185L03U04', 'I’m afraid that I haven’t seen them at work'],
    ['S1185L02B01', 'that you left them in the pub'],
    ['S1185L02B03', 'I’m not sure that you left them'],
    ['S1185L02B02', 'I’m afraid that you left them'],
    ['S1185L02B04', 'I hope that you left them in the pub'],
    ['S1185L02U04', 'are you sure that you left them in the pub?'],
    ['S1185L02U01', 'I’m afraid that you left them in the pub last night'],
    ['S1185L02U02', 'I believe that you left them on Saturday night'],
    ['S1185L02U06', 'I’m surprised that you left them in the pub'],
    ['S1185L02U03', 'I’m not sure that you left them but I saw them a while ago'],
    ['S1185L02U07', 'thank you, but I’m afraid that you left them in the pub'],
    ['S1191L01U06', 'I’m afraid that I haven’t seen them at all'],
    ['S1195L03U03', 'I believe that you left them on the table'],
    ['S1195L03U04', 'I’m afraid that I haven’t seen them on the table'],
    ['S1200L01B04', 'they say that you don’t mind'],
    ['S1200L01U05', 'but they say that you left them on the table'],
    ['S1200L01U01', 'they say that you left them at work'],
    ['S1200L01U04', 'of course, they say that you don’t mind'],
    ['S1210L02B02', 'they think that we need'],
    ['S1210L02B04', 'it’s possible that we need to finish'],
    ['S1210L02B03', 'I believe that we need to change'],
    ['S1210L02B01', 'that we need a little more time'],
    ['S1210L02U03', 'they think that we need to make sure that we finish everything in time'],
    ['S1210L02U02', 'I’m afraid that we need to finish today'],
    ['S1210L02U05', 'I heard that we need to find the money'],
    ['S1210L02U01', 'I’m not sure that we need to change everything'],
    ['S1210L02U06', 'yes, I believe that we need to meet next week'],
    ['S1210L02U04', 'thank you, but I believe that we need a little more time'],
    ['S1210L03U01', 'they think that we need to discuss the question'],
    ['S1210L04U05', 'I believe that we need to discuss the problem as a group'],
    ['S1213L02U04', 'I believe that we need to achieve everything as a group'],
    ['S1276L02U07', 'they think that we need to discuss the problem a little longer'],
    ['S1295L01B02', 'I didn’t say that you left them'],
    ['S1319L01U01', 'they think that we need to move'],
    ['S1326L02U03', 'they think that we need to sell the company'],
    ['S1339L03U01', 'I’m afraid that he’s hurt himself quite badly'],
    ['S1339L03U03', 'yes, I’m afraid that he’s hurt himself quite badly'],
    ['S1339L02B01', 'that he’s hurt himself at work'],
    ['S1339L02B03', 'she said that he’s hurt himself'],
    ['S1339L02B02', 'I’m worried that he’s hurt himself'],
    ['S1339L02B04', 'I’m afraid that he’s hurt himself today'],
    ['S1339L02U03', 'yes, I’m afraid that he’s hurt himself'],
    ['S1339L02U05', 'they told us that he’s hurt himself last night'],
    ['S1339L02U04', 'I’m not sure that he’s hurt himself'],
    ['S1339L02U02', 'they think that he’s hurt himself at work'],
    ['S1339L02U01', 'I’m sorry that he’s hurt himself'],
    ['S1339L02U07', 'I believe that he’s hurt himself this afternoon'],
    ['S1339L02U06', 'I’m sorry, but I’m afraid that he’s hurt himself'],
    ['S1340L01B03', 'I’m sure that we need'],
    ['S1340L01U03', 'but I’m sure that we need to discuss the problem'],
    ['S1340L01U06', 'I’m sure that we need a few minutes'],
    ['S1378L02U04', 'I believe that we need enough money this year'],
    ['S1378L03U04', 'they think that we need enough money for holidays'],
    ['S1387L01B03', 'I’m sure that she’s right'],
    ['S1387L01B01', 'I thought that she was right'],
    ['S1387L01B04', 'I thought that she was right last night'],
    ['S1387L01U05', 'I met someone who said that she was right'],
    ['S1387L01U03', 'I didn’t say that she was right'],
    ['S1387L01U04', 'your friend said that she was right a minute ago'],
    ['S1387L01U02', 'nobody said that she was right'],
    ['S1387L01U07', 'I believe that she’s right this time'],
    ['S1387L01U01', 'I’m not sure that she’s right'],
    ['S1387L01U06', 'I hope that she’s right'],
    ['S1397L02B04', 'they think that we need to get ready soon'],
    ['S1398L02U05', 'they think that we need to spend a little more time with our children'],
    ['S1411L02U02', 'I’m sure that we need to reserve a table'],
    ['S1418L01U06', 'they think that we need to serve the community'],
    ['S1421L03B02', 'they think that he’s getting weak'],
    ['S1421L03B01', 'I think that he’s getting weak'],
    ['S1421L03B03', 'she said that he’s getting weak'],
    ['S1421L03B04', 'I heard that he’s getting weak'],
    ['S1421L03U06', 'I don’t want to find out that he’s getting weak'],
    ['S1421L03U04', 'your friend said last night that he’s getting weak'],
    ['S1421L03U03', 'I’m sorry that he’s getting weak'],
    ['S1421L03U02', 'nobody told me that he’s getting weak'],
    ['S1421L03U05', 'I’m worried because I’m sure that he’s getting weak'],
    ['S1421L03U01', 'I’m afraid that he’s getting weak but nobody told me'],
    ['S1426L01U03', 'they think that we need to love each other'],
    ['S1427L01B01', 'you to think that she was right'],
    ['S1427L01B04', 'they want you to think that he’s getting weak'],
    ['S1427L01U04', 'why did they want you to think that she was right?'],
    ['S1427L01U01', 'I didn’t want you to think that he’s getting weak'],
    ['S1427L01U02', 'I don’t want you to think that we need to discuss the problem'],
    ['S1427L01U06', 'we wanted you to think that we need to discuss the problem'],
    ['S1427L01U03', 'I’m sorry, but I don’t want you to think that she’s right'],
    ['S1432L01B04', 'we could mean that she was right'],
    ['S1432L01U03', 'but we don’t mean that you left them at work'],
    ['S1432L01U04', 'she said that he couldn’t mean that she was right'],
    ['S1432L01U05', 'yes, we could mean that she was right'],
    ['S1432L01U06', 'I’m sorry, but she could mean that you left them at work'],
    ['S1444L01B01', 'I’m sure that it could be done'],
    ['S1444L01B03', 'that it could be done before Thursday'],
    ['S1444L01B04', 'they think that it could be done next year'],
    ['S1444L01U06', 'I’m not sure that it could be done before Thursday'],
    ['S1444L01U03', 'I thought that it could be done if they wanted to'],
    ['S1444L01U07', 'I heard that it could be done but they didn’t want to'],
    ['S1444L01U01', 'nobody was sure that it could be done'],
    ['S1444L01U05', 'nobody told me that it could be done'],
    ['S1444L01U02', 'yes, I’m sure that it could be done tonight'],
    ['S1444L01U04', 'your friend said that it could be done in a day'],
    ['S1457L01U04', 'they think that we need to include part of the arrangements'],
    ['S1526L02B01', 'to believe that he’s getting weak'],
    ['S1526L02U06', 'there are many reasons to believe that he’s getting weak'],
    ['S1526L02U04', 'whatever he says I’m finding it hard to believe that he’s getting weak'],
    ['S1526L02U05', 'but there are many reasons to believe that she’s right'],
    ['S1526L02U01', 'I’m finding it hard to believe that she’s right'],
    ['S1543L01B02', 'I thought that she was right'],
    ['S1543L01U06', 'I’m sure that she was right last year'],
    ['S1543L01U05', 'I thought that she was right but I don’t want to listen'],
    ['S1544L01B01', 'whoever said that she was right'],
    ['S1544L01U04', 'I’m finding it hard to believe whoever said that she was right'],
    ['S1565L01B01', 'I’d have thought that she was right'],
    ['S1565L01U01', 'I’m sure I’d have thought that she was right'],
    ['S1565L01U03', 'I’d have thought that she was right but I don’t care'],
    ['S1587L01B01', 'she used to insist that she was right'],
    ['S1587L01U06', 'probably she used to insist that it could be done'],
    ['S1587L01U03', 'but she used to insist that she was right'],
    ['S1587L01U01', 'she used to insist that it could be done'],
    ['S1587L02B01', 'she said that we had eggs for supper'],
    ['S1587L02B04', 'that we had eggs for supper last night'],
    ['S1587L02B02', 'I heard that we had eggs for supper'],
    ['S1587L02U04', 'nobody told me that we had eggs for supper'],
    ['S1587L02U03', 'I’m sure that we had eggs for supper last time'],
    ['S1587L02U01', 'I thought that we had eggs for supper'],
    ['S1587L02U02', 'they said that we had eggs for supper last night'],
    ['S1587L02U05', 'did you hear that we had eggs for supper?'],
    ['S1593L01U04', 'but however much I argued she used to insist that we had eggs for supper'],
    ['S1597L01U01', 'I suspect that she’s right'],
    ['S1597L01U05', 'whatever he says I suspect that she’s right'],
    ['S1617L02B01', 'I thought that it was a mistake'],
    ['S1617L02B03', 'they said that it was a mistake'],
    ['S1617L02B02', 'I suspect that it was a mistake'],
    ['S1617L02B04', 'I’m afraid that it was a mistake'],
    ['S1617L02U04', 'I thought that it was a mistake but I thought you were very brave'],
    ['S1617L02U02', 'I’m sure that it was a mistake'],
    ['S1617L02U03', 'I suspect that it was a mistake but I don’t care'],
    ['S1617L02U07', 'they said that it was a mistake because we needed a promise'],
    ['S1617L02U05', 'I’d have thought that it was a mistake'],
    ['S1617L02U01', 'you thought that it was a mistake at the time'],
    ['S1622L01U07', 'I thought that it was a mistake but I knew why'],
    ['S1622L01U02', 'I knew that it was a mistake'],
    ['S0130L01B01', 'that you were going to'],
    ['S0130L01B02', 'that you were going to ask'],
  ]],
].flatMap(([role, voiceId, rows]) => rows.map(([id, text]) => Object.freeze({ phraseId: `cym_nv2_for_eng:${id}`, role, voiceId, text })))
/**
 * NV2 'oedd gynnyn nhw' -> 'gafon nhw' (Aran, 2026-12-08, cs #834·AR): ONE row only (S1489L02U02, 'they had a strong
 * cup of coffee after the meal'). The spoken words changed and the edit door detached the old takes, so the line goes
 * on 'Record these first' for both North Welsh voices. Same rules as NV2_364_PINS: fill-empty only, lapses if the
 * words change, reversible by deleting the entry. The sibling row S1489L02U05 is NOT part of this.
 */
const NV2_834_PINS = [
  ['target1', 'human_catrinlliar_cym_n', [
    ['S1489L02U02', 'gafon nhw banad cryf o goffi ar ôl y pryd o fwyd'],
  ]],
  ['target2', 'human_aran_cym_n', [
    ['S1489L02U02', 'gafon nhw banad cryf o goffi ar ôl y pryd o fwyd'],
  ]],
].flatMap(([role, voiceId, rows]) => rows.map(([id, text]) => Object.freeze({ phraseId: `cym_nv2_for_eng:${id}`, role, voiceId, text })))
/**
 * SV2 'gofyn i ti' EXTRAS (Deborah + Aran, 2026-12-15, cs #624; draft cs #980): three NEW cym_sv2_for_eng USE rows
 * (edit event bc57b448) practising S0056L02 'gofyn i ti'. New rows have no clips, so each goes on 'Record these first'
 * for South's cast (target1 Dan, target2 Eleri) and the shared English known voice. Same rules as NV2_364_PINS:
 * fill-empty only, lapses if the words change, reversible by deleting the entry.
 */
const SV2_624_ROWS = [
  ['S0059L01U03', 'ma fe’n moyn gofyn i ti nawr', 'he wants to ask you now'],
  ['S0056L02U09', 'o’n i’n trio gofyn i ti', 'I was trying to ask you'],
  ['S0070L01U06', 'oedd hi’n moyn gofyn i ti', 'she wanted to ask you'],
]
const SV2_624_PINS = SV2_624_ROWS.flatMap(([id, cy, en]) => [
  ['target1', 'human_dan_cym_s', cy], ['target2', 'human_eleri_cym_s', cy], ['known', 'human_aran_eng', en],
].map(([role, voiceId, text]) => Object.freeze({ phraseId: `cym_sv2_for_eng:${id}`, role, voiceId, text })))
/**
 * SV2 MEAN = GOLYGU, AGAIN (Aran 2026-12-15, cs #634; confirming his 10-28 ruling, job #983): S1008L03 'what I mean' and
 * S1263L02 'who you mean' rows had gone back to '… ’n meddwl'; edit event 4eba227f made them '… ’n ei olygu' again. The
 * edit unlinked each slot whose old take said meddwl (the learner hears nothing rather than the old words); the slots
 * left EMPTY go on 'Record these first' for South's cast (target1 Dan, target2 Eleri), reason "meddwl -> ei olygu,
 * Aran 15 Dec". English is unchanged, so no known pins. Same rules as NV2_364_PINS: fill-empty only, lapses if the
 * words change, reversible by deleting the entry. pinReason is recorded for the record; phrase pins do not draw a
 * reason on the booth today (isPinnedPhraseLine returns a boolean).
 */
const SV2_634_ROWS = [
  ['S1008L03B01', "beth dw i’n ei olygu yn Gymraeg", ["target1"]],
  ['S1008L03U02', "dw i’n mynd i esbonio beth dw i’n ei olygu nawr", ["target1", "target2"]],
  ['S1008L03U01', "alla i ddim esbonio beth dw i’n ei olygu yn Gymraeg", ["target1", "target2"]],
  ['S1008L03U06', "allet ti ddweud beth dw i’n ei olygu yn Gymraeg?", ["target1", "target2"]],
  ['S1008L03U04', "dw i angen esbonio beth dw i’n ei olygu heddiw", ["target1", "target2"]],
  ['S1263L02B03', "gofynna i iddi hi pwy ti’n ei olygu", ["target1", "target2"]],
  ['S1263L02B04', "pwy ti’n ei olygu ond gofynna i iddo fe", ["target1", "target2"]],
  ['S1263L02B02', "so ni’n gwybod pwy ti’n ei olygu", ["target1", "target2"]],
  ['S1263L02U03', "dw i ddim yn gwybod pwy ti’n ei olygu felly alli di ddweud wrtha i?", ["target1", "target2"]],
  ['S1263L02U07', "dim problem, gofynna i iddi hi pwy ti’n ei olygu", ["target1", "target2"]],
  ['S1263L02U02', "mae’n ddrwg ’da fi, ond dw i ddim yn gwybod pwy ti’n ei olygu", ["target1", "target2"]],
  ['S1263L02U05', "dw i ddim yn siŵr pwy ti’n ei olygu ond gofynna i iddi hi", ["target1", "target2"]],
  ['S1263L02U01', "dw i ddim yn siŵr pwy ti’n ei olygu", ["target1", "target2"]],
  ['S1263L02U06', "wrth gwrs, gofynna i iddo fe pwy ti’n ei olygu", ["target1", "target2"]],
  ['S1263L02U04', "hoffen i i ti ddweud wrtha i pwy ti’n ei olygu", ["target1", "target2"]],
]
const SV2_634_PINS = SV2_634_ROWS.flatMap(([id, cy, roles]) => roles.map(role => Object.freeze({
  phraseId: `cym_sv2_for_eng:${id}`, role, voiceId: role === 'target1' ? 'human_dan_cym_s' : 'human_eleri_cym_s', text: cy,
  pinReason: 'meddwl -> ei olygu, Aran 15 Dec', pinnedAt: '2026-12-15' })))
/**
 * NV2 MEAN -> THINK (Aran 2026-12-15, cs #679): two S1432L01 basket rows whose Welsh says 'meddwl' had English 'mean'
 * (meddwl = think, golygu = mean). Edit event 4a8720c7 changed ONLY their English to 'think' (the meddwl tile, which
 * pointed at S0262L03 'mean', is now a ghost); Welsh takes kept, the English known clip unlinked. Each goes on
 * 'Record these first' for the English known voice. Same rules as NV2_364_PINS.
 */
const NV2_679_PINS = [
  ['S1432L01B03', 'we don’t think'],
  ['S1432L01U03', 'but we don’t think that you left them at work'],
].map(([id, text]) => Object.freeze({ phraseId: `cym_nv2_for_eng:${id}`, role: 'known', voiceId: 'human_aran_eng', text,
  pinReason: 'Changed to think · 15 Dec', pinnedAt: '2026-12-15' }))
/**
 * SV2 T-495 (Kai, 2026-12-15, cs #638): S1037L03B01 target1 'amdani’n ofalus heddiw' — Dan's take (clip 39fd9b7e) was a
 * fumble Kai rejected by ear. The clip carries a want (edit event 4ba05a8c) with requeue_for human_dan_cym_s, which reopens
 * the filled slot; this entry draws the reopened line on 'Record these first'. Lapses if the words change; delete to undo.
 */
const SV2_638_PINS = [Object.freeze({ phraseId: 'cym_sv2_for_eng:S1037L03B01', role: 'target1', voiceId: 'human_dan_cym_s',
  text: 'amdani’n ofalus heddiw', pinReason: 'Fumbled take, Kai rejected it by ear (T-495)', pinnedAt: '2026-12-15' })]
/**
 * SV2 DEBORAH REWRITES (Aran 2026-12-15, cs #743, trimmed cs #746): four rows reworded by Deborah (edit event 0fa4f493).
 * Only S1474L01's basket changed SPOKEN Welsh ('sa i' -> 'dw i ddim'), so only those two rows go on 'Record these first'
 * for Dan (target1) and Eleri (target2). Everywhere else only commas moved: the existing takes were relabelled and
 * relinked (edit event 3940e3ff) and carry no pin (Aran's re-record rule: punctuation keeps its clip).
 */
const SV2_743_ROWS = [
  ['S1086L02B05', 'dw i ddim, yn anffodus'], // was S1474L01B02, re-homed under yn anffodus (cs #753, event 2bbf7b38)
  ['S1319L01U08', 'mae hi angen eistedd lawr, ond dw i ddim, yn anffodus'], // was S1474L01U02, re-homed under mae hi angen (cs #759, event 4344eb3d)
]
const SV2_743_PINS = SV2_743_ROWS.flatMap(([id, cy]) => [
  ['target1', 'human_dan_cym_s', cy], ['target2', 'human_eleri_cym_s', cy],
].map(([role, voiceId, text]) => Object.freeze({ phraseId: `cym_sv2_for_eng:${id}`, role, voiceId, text,
  pinReason: 'Deborah rewrite · 15 Dec', pinnedAt: '2026-12-15' })))
/**
 * SV2 'mae e'n' -> 'ma fe'n' (Aran 2026-12-15, cs #759; the part B #752 held): the Welsh of LEGOs S1130L03, S1222L03,
 * S1293L03 and of the 52 phrase rows saying 'mae e'n'/'mae e'r' became 'ma fe'n'/'ma fe'r' (edit events in
 * ops/759-sv2-ma-fe-n/README.md). Spoken words changed, so the text-change trigger unlinked the Welsh takes; every row
 * goes on 'Record these first' for Dan (target1) and Eleri (target2). The LEGO lines are in SV2_759_LEGO_PINS below.
 */
const SV2_759_REASON = "ma fe'n (Deborah/Aran 15 Dec)"
const SV2_759_ROWS = require('./booth-pins-sv2-759.json').phrases
const SV2_759_PINS = SV2_759_ROWS.flatMap(([id, cy]) => [['target1', 'human_dan_cym_s'], ['target2', 'human_eleri_cym_s']]
  .map(([role, voiceId]) => Object.freeze({ phraseId: `cym_sv2_for_eng:${id}`, role, voiceId, text: cy,
    pinReason: SV2_759_REASON, pinnedAt: '2026-12-15' })))
/**
 * SV2 S0079L01 NEW PRACTICE (Aran 2026-12-15, cs #922): #919's 9 rows under "he said that he | ddwedodd e fod e",
 * approved verbatim by Deborah (edit event a7c8a994, tool tools/course-optimization/sv2-922-s0079l01-2026-12-15.cjs).
 * No library clip holds any of these words, so every Welsh line goes on 'Record these first' for Dan (target1) and
 * Eleri (target2), and every English line on Aran's English booth card (known). Fill-empty only; lapses if the words
 * change; delete to undo.
 */
const SV2_922_REASON = 'S0079L01 new practice (Deborah, 15 Dec)'
const SV2_922_PINS = require('./booth-pins-sv2-922.json').phrases.flatMap(([id, , en, cy]) => [
  ['target1', 'human_dan_cym_s', cy], ['target2', 'human_eleri_cym_s', cy], ['known', 'human_aran_eng', en],
].map(([role, voiceId, text]) => Object.freeze({ phraseId: `cym_sv2_for_eng:${id}`, role, voiceId, text,
  pinReason: SV2_922_REASON, pinnedAt: '2026-12-15' })))
/**
 * SV2 S0090L01U01 ffilm -> llyfr (Aran 2026-12-15, cs #1274; Deborah approved 19:52Z): 'ffilm' is feminine, so 'wnest ti
 * joio'r llyfr 'na? do, joies i fe'. Both sides' spoken words changed, the old Welsh take was unlinked, so the Welsh goes
 * on 'Record these first' for Dan (target1) and Eleri (target2) and the English on Aran's English card (known).
 */
const SV2_1274_ID = 'cym_sv2_for_eng:S0090L01U01'
const SV2_1274_CY = "wnest ti joio'r llyfr 'na? do, joies i fe"
const SV2_1274_EN = 'did you enjoy that book? yes, I enjoyed it'
const SV2_1274_PINS = [['target1', 'human_dan_cym_s', SV2_1274_CY], ['target2', 'human_eleri_cym_s', SV2_1274_CY], ['known', 'human_aran_eng', SV2_1274_EN]]
  .map(([role, voiceId, text]) => Object.freeze({ phraseId: SV2_1274_ID, role, voiceId, text,
    pinReason: 'ffilm is feminine, now llyfr (Deborah, 15 Dec)', pinnedAt: '2026-12-15' }))
/**
 * SV2 S0098L01 NEW PRACTICE (Aran 2026-12-15, cs #941): #933's 8 rows under "I’m happy | dw i’n hapus", approved verbatim
 * by Deborah 20:24Z (tool tools/course-optimization/sv2-941-s0098l01-2026-12-15.cjs; event in ops/941-sv2-s0098l01/).
 * No clip in the course holds these words, so every Welsh line goes on 'Record these first' for Dan (target1) and Eleri
 * (target2), and every English line on Aran's English booth card (known). Fill-empty only; lapses if the words change.
 */
const SV2_941_PINS = require('./booth-pins-sv2-941.json').phrases.flatMap(([id, , en, cy]) => [
  ['target1', 'human_dan_cym_s', cy], ['target2', 'human_eleri_cym_s', cy], ['known', 'human_aran_eng', en],
].map(([role, voiceId, text]) => Object.freeze({ phraseId: `cym_sv2_for_eng:${id}`, role, voiceId, text,
  pinReason: 'S0098L01 new practice (Deborah, 15 Dec)', pinnedAt: '2026-12-15' })))
/**
 * SV2 S0113L01U05 English 'Sunday afternoon' -> 'Sunday afternoons' (Aran 2026-12-15, cs #949; Deborah 15 Dec): habitual. Welsh
 * and its clips unchanged; only the English known clip was unlinked, so the new English goes on Aran's English card (known).
 */
const SV2_949_PINS = [Object.freeze({ phraseId: 'cym_sv2_for_eng:S0113L01U05', role: 'known', voiceId: 'human_aran_eng',
  text: 'my mother doesn’t like to relax on Sunday afternoons', pinReason: 'habitual: Sunday afternoons (Deborah, 15 Dec)', pinnedAt: '2026-12-15' })]
/**
 * SV2 four South edits (Aran 2026-12-16, cs #175; Deborah): S0090L01U05 watch -> read (both sides re-record);
 * S0114L01B03 / S0115L01B06 drop the "y" (Welsh only; the English keeps its clip). Edit event 9086fd31.
 */
const SV2_175_PINS = [
  ['S0090L01U05', 'yes, I enjoyed it, but I\'d like to read it again', 'do, joies i fe, ond hoffen i ei ddarllen e eto', 'watch -> read (Deborah, 16 Dec)'],
  ['S0114L01B03', null, 'ddwedodd dy fam wrtha i byddai hi’n hoffi dy helpu di', 'dropped the "y" (Deborah, 16 Dec)'],
  ['S0115L01B06', null, 'ddwedodd pawb wrtha i byddai fe’n hoffi siarad Cymraeg weithiau', 'dropped the "y" (Deborah, 16 Dec)'],
].flatMap(([id, en, cy, pinReason]) => [['target1', 'human_dan_cym_s', cy], ['target2', 'human_eleri_cym_s', cy], ['known', 'human_aran_eng', en]]
  .filter(([, , text]) => text).map(([role, voiceId, text]) => Object.freeze({ phraseId: `cym_sv2_for_eng:${id}`, role, voiceId, text, pinReason, pinnedAt: '2026-12-16' })))
/**
 * SV2 SOUTH FULL BUILD (Aran 2026-12-16, cs #209 onward): every belt applied by tools/course-optimization/sv2-fullbuild-apply.cjs
 * writes its section of booth-pins-sv2-fullbuild.json ([phraseId suffix, role, voiceId, text] per pin). New phrases only:
 * Welsh for Dan/Eleri unless the words already have a clip in that slot; English for Aran only when no North/South clip says it.
 * Fill-empty only; lapses if the words change; delete a belt's section to undo.
 */
const SV2_FULLBUILD_PINS = Object.values(require('./booth-pins-sv2-fullbuild.json').belts).flatMap((b) => b.pins.map(([id, role, voiceId, text]) =>
  Object.freeze({ phraseId: `cym_sv2_for_eng:${id}`, role, voiceId, text, pinReason: b.reason, pinnedAt: b.pinnedAt })))
/**
 * NV2 NORTH FULL BUILD (Aran 2026-12-16, cs #260 onward): sv2-fullbuild-apply.cjs --course cym_nv2_for_eng writes its
 * belt sections to booth-pins-nv2-fullbuild.json. New phrases only: Welsh for Catrin (target1) / Aran (target2) unless
 * the words already have a clip in that slot; English for human_aran_eng only when no North/South clip says it.
 * Fill-empty only; lapses if the words change; delete a belt's section to undo.
 */
const NV2_FULLBUILD_PINS = Object.values(require('./booth-pins-nv2-fullbuild.json').belts).flatMap((b) => b.pins.map(([id, role, voiceId, text]) =>
  Object.freeze({ phraseId: `cym_nv2_for_eng:${id}`, role, voiceId, text, pinReason: b.reason, pinnedAt: b.pinnedAt })))
/**
 * SV2 S0116L02B01 (Aran 2026-12-16, cs #235; Deborah): "fy nhad i dy helpu di" -> "fy nhad dy helpu di" (second 'i' heard as 'to').
 * Welsh only; the English keeps its clip. Edit event baa44876.
 */
const SV2_235_PINS = [['target1', 'human_dan_cym_s'], ['target2', 'human_eleri_cym_s']].map(([role, voiceId]) => Object.freeze({
  phraseId: 'cym_sv2_for_eng:S0116L02B01', role, voiceId, text: 'does neb yn moyn gofyn i fy nhad dy helpu di',
  pinReason: 'Record these first', pinnedAt: '2026-12-16' }))
// cs #585 (Aran 2026-12-28): 'unrhyw le' has no Welsh in either course; its 10 practice phrases per course, both voices.
const PINS_585 = require('./booth-pins-585.json')
const PHRASE_585_PINS = PINS_585.phrases.map(([phraseId, role, voiceId, text]) => Object.freeze({
  phraseId, role, voiceId, text, pinReason: 'unrhyw le: not recorded yet, so learners never meet it', pinnedAt: '2026-12-28' }))
// cs #877 (Aran 2026-12-31): the 46 North rounds whose practice phrases have no Welsh voice at all, so the app introduces
// the LEGO and has nothing to practise it with. Four phrases a round per voice, a different four where the round has
// them (one voice is enough for the app). Array order = card order (FIRST_ON_CARD): two per round, then two more.
const PINS_877 = require('./booth-pins-nv2-877.json')
// The one `lego:` entry ('unrhyw le') is already pinned as a LEGO: it gets only its place here, just before its own phrases.
const LINES_877 = Object.entries(PINS_877.voices).flatMap(([voiceId, { role, lines }]) => lines.map(([id, text]) => Object.freeze({
  id, role, voiceId, text, pinReason: PINS_877.reason, pinnedAt: PINS_877.pinnedAt })))
const NV2_877_PINS = LINES_877.filter((l) => !l.id.startsWith('lego:')).map(({ id, ...pin }) => Object.freeze({ phraseId: id, ...pin }))
// cs #42 (Aran 2026-12-29): the 41 South phrases changing sgrifennu -> sgwennu, both voices (phrase-text-swaps.cjs).
// cs #195 (Tom 2027-01-02): the one orange-belt North line not pinned yet, so it can stand with the other 57 (ORANGE).
const NV2_195_PINS = [['target1', 'human_catrinlliar_cym_n'], ['target2', 'human_aran_cym_n']].map(([role, voiceId]) => Object.freeze({
  phraseId: 'cym_nv2_for_eng:S0036L01U05', role, voiceId, text: 'ti angen ymarfer mwy', pinReason: 'North full build 16 Dec', pinnedAt: '2026-12-16' }))
PINNED_PHRASE_LINES.push(...require('./phrase-text-swaps.cjs').SWAP_PINS, ...NV2_195_PINS, ...NV2_877_PINS, ...PHRASE_585_PINS, ...NV2_364_PINS, ...NV2_384_PINS, ...NV2_658_PINS, ...NV2_834_PINS, ...SV2_624_PINS, ...SV2_634_PINS, ...NV2_679_PINS, ...SV2_638_PINS, ...SV2_743_PINS, ...SV2_759_PINS, ...SV2_922_PINS, ...SV2_1274_PINS, ...SV2_941_PINS, ...SV2_949_PINS, ...SV2_175_PINS, ...SV2_235_PINS, ...SV2_FULLBUILD_PINS, ...NV2_FULLBUILD_PINS)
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
  // cs #658·AR (Aran 12-08, events 1d6238b7 + ca90b581): S0097L01 'I had' -> 'yes, I had'; S0174L02 'we need' ->
  // 'that we need'. Both intros emptied by the text change.
  Object.freeze({ lineId: 'introsentence:46ed4a24-0b3d-46bf-8e81-1951890a1b68', voiceId: 'human_aran_eng', text: 'The Welsh for <src>yes, I had</src> is <tgt>do, ges i</tgt>.' }),
  Object.freeze({ lineId: 'introsentence:e64b7244-9c3d-4b79-a275-4eacdb15e6ab', voiceId: 'human_aran_eng', text: 'The Welsh for <src>that we need</src> is <tgt>bo’ ni angen</tgt>.' }),
  // cs #572·AT (Aran 2026-12-10 via his Watson, ww-d199a4da msg 108; Kai YES 11:34Z): nv2 S0137L01 'chest ti ddim' is
  // written 'you didn't get' but its intro is the OLD cym_n take c6cb22fd saying 'didn't have' — right for cym_n_for_eng,
  // whose LEGO says 'you didn't have', so that clip is never touched. `replaces` lets this one pin take over ONLY this
  // LEGO row's slot while it still holds that clip (expectCurrent); the old course keeps its clip.
  Object.freeze({ lineId: 'introsentence:a7261ca9-3174-46bb-9fe6-49c748221515', voiceId: 'human_aran_eng', text: 'The Welsh for <src>you didn’t get</src> is <tgt>chest ti ddim</tgt>.',
    replaces: 'c6cb22fd-7768-41fa-952c-880d05bdf04f', pinReason: "North v2: say 'didn't get', not 'didn't have' (your call)", pinnedAt: '2026-12-10' }),
  // cs #585: live rounds with no whole introduction. The twin line of the other course (same words) is filled by the same take.
  ...PINS_585.intros.map(([lineId, text]) => Object.freeze({
    lineId, voiceId: 'human_aran_eng', text, pinReason: 'This round has no recorded introduction yet', pinnedAt: '2026-12-28' })),
])

/**
 * The held clip a pinned intro may replace, by LEGO row id (cs #572·AT): `replaces` on a PINNED_INTRO_LINES entry. Only
 * that clip, only in that row's slot; any other held clip stays "another voice's" and is left alone.
 */
function introReplaceableByRow(pins = PINNED_INTRO_LINES) {
  const m = new Map()
  for (const p of pins) if (p.replaces) m.set(String(p.lineId).replace(/^introsentence:/, ''), String(p.replaces))
  return m
}

/** The pin entry for this line, or null (isPinnedIntroLine, returning the entry so its pinReason can be drawn). */
function pinnedIntroFor(line, spellings, pins = PINNED_INTRO_LINES) {
  if (!line || line.kind !== 'introsentence') return null
  return pins.find((p) => (spellings || []).includes(p.voiceId) && line.id === p.lineId && spokenWordsKey(line.text) === spokenWordsKey(p.text)) || null
}

/** Is this Introductions line (`{id, kind:'introsentence', text}`) pinned for this reader? */
function isPinnedIntroLine(line, spellings, pins = PINNED_INTRO_LINES) {
  if (!line || line.kind !== 'introsentence') return false
  return pins.some((p) => (spellings || []).includes(p.voiceId) && line.id === p.lineId && spokenWordsKey(line.text) === spokenWordsKey(p.text))
}

/**
 * THE PHRASE PINS BY PHRASE AND ROLE (cs #948, Aran's takes at 25-38 s, 31 Dec 2026). A booth build asks "is this
 * pinned?" of every unread phrase of the voice; each question used to walk the whole list, and at 5,363 pins one build
 * froze the API for 3.5 s — no take could be answered meanwhile. A frozen list is indexed once and kept; any other
 * list (a test's) is indexed per call, so an edit to it is never missed. Keep pins a lookup: this list only grows.
 */
const PHRASE_PIN_INDEX = new WeakMap()
function phrasePinIndex(pins) {
  const kept = PHRASE_PIN_INDEX.get(pins)
  if (kept) return kept
  const index = new Map()
  for (const p of pins) {
    const key = `${p.phraseId}|${p.role}`
    if (index.has(key)) index.get(key).push(p)
    else index.set(key, [p])
  }
  if (Object.isFrozen(pins)) PHRASE_PIN_INDEX.set(pins, index)
  return index
}

/** Is this phrase-plan line (`{role, text, copies:[{phraseId}]}`; one line may carry several same-words rows) pinned for this reader? */
function isPinnedPhraseLine(line, spellings, pins = PINNED_PHRASE_LINES) {
  if (!line || !Array.isArray(line.copies)) return false
  const index = phrasePinIndex(pins)
  return line.copies.some((c) => (index.get(`${c.phraseId}|${line.role}`) || []).some((p) =>
    (spellings || []).includes(p.voiceId) && spokenWordsKey(line.text) === spokenWordsKey(p.text)))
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

/**
 * PINNED LEGO LINES (cs #759): a LEGO line (`{id:'lego:<row id>:<role>', kind:'lego', text}`) drawn on 'Record these
 * first' while UNRECORDED, for the named voice and role only. Same id, so the take still files through recordLegoTake
 * (fill rules unchanged). Lapses by itself if the LEGO's words change. Reversible: delete the entry.
 */
const PINNED_LEGO_LINES = Object.freeze(require('./booth-pins-sv2-759.json').legos.flatMap(([rowId, cy]) =>
  [['target1', 'human_dan_cym_s'], ['target2', 'human_eleri_cym_s']].map(([role, voiceId]) => Object.freeze({
    lineId: `lego:${rowId}:${role}`, role, voiceId, text: cy, pinReason: SV2_759_REASON, pinnedAt: '2026-12-15' }))).concat(
  // cs #786 (Kai's lane; Tom 18 Dec: Welsh target audio is human-recorded only): sv2 LEGO Welsh slots with no clip, per
  // GET /api/production/cym_sv2_for_eng/welsh-woven-audio-slots. One pin per [row id, role, voice, words]; delete to undo.
  require('./booth-pins-sv2-786.json').legos.map(([rowId, role, voiceId, cy]) => Object.freeze({
    lineId: `lego:${rowId}:${role}`, role, voiceId, text: cy, pinReason: 'No Welsh clip yet (18 Dec)', pinnedAt: '2026-12-18' }))).concat(
  // cs #108 (Aran 19 Dec): the five nv2 LEGO Welsh slots with no clip, on Aran's / Catrin's 'Record these first'.
  require('./booth-pins-nv2-108.json').legos.map(([rowId, role, voiceId, cy]) => Object.freeze({
    lineId: `lego:${rowId}:${role}`, role, voiceId, text: cy, pinReason: 'No recording yet: live course line', pinnedAt: '2026-12-19' }))).concat(
  // cs #585: the one LEGO Welsh slot with no clip that no earlier pin covers (Eleri, sv2 S0117L03).
  PINS_585.legos.map(([rowId, role, voiceId, cy]) => Object.freeze({
    lineId: `lego:${rowId}:${role}`, role, voiceId, text: cy, pinReason: 'No recording yet: live course line', pinnedAt: '2026-12-28' }))))

/** The pin entry for this LEGO line, or null. */
function pinnedLegoFor(line, spellings, pins = PINNED_LEGO_LINES) {
  if (!line || line.kind !== 'lego') return null
  return pins.find((p) => (spellings || []).includes(p.voiceId) && line.id === p.lineId && spokenWordsKey(line.text) === spokenWordsKey(p.text)) || null
}

/**
 * FIRST ON THE CARD (cs #850, Aran 31 Dec): the North lines of the free section (cym_nv2_for_eng seeds 1-19) with no
 * recording open 'Record these first', in course order, each with a reason. `lines` = [line id without role, words, roles?];
 * no roles = both Welsh voices. The practice phrases are already pinned (NV2_FULLBUILD_PINS): this gives them only place
 * and reason. A seed sentence is pinned by this list alone; its line id is the older North course's row, because one
 * take fills the same words in both courses (linkSeedSlotsByWords). Unrecorded lines only; delete an entry to undo.
 */
const FREE_SECTION = require('./booth-pins-nv2-free-section.json')
/**
 * THE ORDER (cs #195, Tom 2 Jan 2027: "move the 58 orange-belt lines ahead of green and blue ... white and yellow stay
 * first"): the free section (#850), the last 3 yellow lines and the 58 orange ones (ORANGE), then #877's green and blue.
 * Until then #877 stood ahead of the free section (Aran 31 Dec) and the orange lines came after both, in the plain
 * pinned order. ORANGE gives place only, so its lines show the reason they already had. Revert this commit to put it back.
 */
const ORANGE = require('./booth-pins-nv2-orange.json')
const placed = ({ voices, lines, reason, pinnedAt }, from) => lines.flatMap(([id, text, roles], i) =>
  Object.entries(voices).filter(([role]) => !roles || roles.includes(role)).map(([role, voiceId]) => Object.freeze({
    lineId: `${id}:${role}`, role, voiceId, text, rank: from + i, pinReason: reason, pinnedAt })))
const ORANGE_FROM = FREE_SECTION.lines.length
const NO_PRACTICE_FROM = ORANGE_FROM + ORANGE.lines.length
const NO_PRACTICE_NEXT = LINES_877.map(({ id, ...pin }, i) => Object.freeze({
  ...pin, lineId: `${id.startsWith('lego:') ? id : `phrase:${id}`}:${pin.role}`, rank: NO_PRACTICE_FROM + i }))
const FIRST_ON_CARD = Object.freeze([...placed(FREE_SECTION, 0), ...placed(ORANGE, ORANGE_FROM), ...NO_PRACTICE_NEXT])

/** The FIRST_ON_CARD entry for this line of this reader, while its words still match, or null. */
function firstOnCardFor(line, spellings, pins = FIRST_ON_CARD) {
  if (!line) return null
  return pins.find((p) => (spellings || []).includes(p.voiceId) && line.id === p.lineId && spokenWordsKey(line.text) === spokenWordsKey(p.text)) || null
}

/** The pin entry for this seed-sentence line, or null. */
function pinnedSeedFor(line, spellings, pins = FIRST_ON_CARD) {
  return line && line.kind === 'seed' ? firstOnCardFor(line, spellings, pins) : null
}

/** Put the FIRST_ON_CARD lines ahead of the other pinned lines, by rank. Every other line keeps its place and order. */
function putFirstOnCard(lines, spellings, pins = FIRST_ON_CARD) {
  const at = []
  lines.forEach((l, i) => { if (l.kind === PINNED_KIND) at.push(i) })
  const ranked = at.map((i) => ({ line: lines[i], pin: firstOnCardFor(lines[i], spellings, pins) }))
  const top = ranked.filter((x) => x.pin).sort((a, b) => a.pin.rank - b.pin.rank)
  if (!top.length) return lines
  const out = lines.slice()
  const order = [...top.map((x) => ({ ...x.line, pinReason: x.pin.pinReason || x.line.pinReason, pinnedAt: x.pin.pinnedAt || x.line.pinnedAt })), ...ranked.filter((x) => !x.pin).map((x) => x.line)]
  at.forEach((i, n) => { out[i] = order[n] })
  return out
}

module.exports = { FIRST_ON_CARD, firstOnCardFor, pinnedSeedFor, putFirstOnCard, PINNED_LEGO_LINES, pinnedLegoFor, PINNED_PHRASE_LINES, isPinnedPhraseLine, PINNED_INTRO_LINES, isPinnedIntroLine, introReplaceableByRow, pinnedIntroFor, WANTED_KIND, WANTED_PHRASE_SLOTS, wantedFor, wantsForVoice, wantedPhraseLinesFor }
