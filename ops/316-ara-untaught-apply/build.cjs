#!/usr/bin/env node
'use strict'
// cs #316: build ara_for_eng card-6 batches (plan: cs #309·AO, plan-309.md). PURE: reads JSON files here, writes batch files; no network, no DB.
// donors.dry.json = the edit door's dry run of phrase.delete for the 6 rows that move (undo_ops = full live rows).
// live-compare.json = compare.cjs over live script-view (texts + clip ids, re-read before writing).
const fs = require('fs'), path = require('path'), D = __dirname
const C = 'ara_for_eng', WHY = "cs #316 card 6 untaught words (plan cs #309·AO d/c919d35c, Kai YES 3 Dec 10:40Z)"
const dry = JSON.parse(fs.readFileSync(path.join(D, 'donors.dry.json'), 'utf8'))
const live = JSON.parse(fs.readFileSync(path.join(D, 'live-compare.json'), 'utf8'))
const full = Object.fromEntries(dry.undo_ops.map((o) => [o.row.id.split(':')[1], o.row]))
for (const [id, r] of Object.entries(live.rows)) if (r.st !== 'MATCH') throw new Error(`${id} ${r.st}: hold`)
function move(from, to, pos) {
  const r = full[from]; if (!r) throw new Error(`no live row for ${from}`)
  const m = to.match(/^S(\d{4})L(\d{2})([BU])\d{2}$/)
  if (+m[1] !== r.seed_number) throw new Error(`${from}: seed differs`)
  const row = { ...r, id: `${C}:${to}`, lego_index: +m[2], position: pos,
    ...(r.lego_id ? { lego_id: `S${m[1]}L${m[2]}` } : {}),
    metadata: { ...(r.metadata || {}), moved_from: from, moved_by: WHY } }
  delete row.created_at
  return [{ op: 'phrase.delete', phrase_id: r.id, expect: { known_text: r.known_text, target_text: r.target_text, lego_index: r.lego_index } },
    { op: 'phrase.insert', row }]
}
const write = (f, ops, reason) => { fs.writeFileSync(path.join(D, f), JSON.stringify({ ops, reason: `${WHY}: ${reason}` }, null, 1)); console.log(f, ops.length, 'ops') }

// A: five same-seed rehomes, 0 chars
write('A.batch.json', [
  ...move('S0025L02U06', 'S0025L03U06', 9), ...move('S0268L01U06', 'S0268L02U06', 9), ...move('S0277L01U06', 'S0277L02U06', 11),
  ...move('S0521L02U06', 'S0521L03U06', 12), ...move('S0603L01U07', 'S0603L02U07', 12)], 'A five same-seed rehomes')

// C: fifteen rewordings; changed sides' clips unlinked in the same op (re-recorded and linked after), unchanged known clip kept.
const REWORD = [
 ['S0211L01U07', 'they told us that they want him to come back later', 'أَخْبَرونا أَنَّهُمْ يُريدونَ أَنْ يَعودَ لاحِقاً'],
 ['S0410L01U02', 'she was right that they are with each other', 'كانَتْ عَلى حَقٍّ أَنَّهُمْ مَعَ بَعْضِهِمْ'],
 ['S0454L04U04', 'she knows he came at about six o\'clock', 'تَعْرِفُ أَنَّهُ جاءَ حَوالَيِ السّاعَةِ السّادِسَةِ'],
 ['S0462L02U02', 'she said my grandfather fought in Italy', 'قالَتْ إِنَّ جَدّي حارَبَ في إِيطاليا'],
 ['S0470L02U02', 'she asked how high you want to climb', 'سَأَلَتْ إِلى أَيِّ ارْتِفاعٍ تُريدُ أَنْ تَتَسَلَّقَ'],
 ['S0499L02U05', 'maybe we need to open the door now', 'رُبَّما نَحْتاجُ أَنْ نَفْتَحَ البابَ الآنَ'],
 ['S0589L01U05', 'she told me she wanted us to stay here', 'أَخْبَرَتْني أَنَّها تُريدُ أَنْ نَبْقى هُنا'],
 ['S0595L01U04', 'do I need to lie down now?', 'هَلْ أَحْتاجُ أَنْ أَسْتَلْقِيَ الآنَ؟'],
 ['S0661L02U03', 'you\'re all doing something for me', 'أَنْتُمْ تَفْعَلونَ شَيْئاً لي'],
 ['S0661L02U05', 'are you all doing that?', 'هَلْ تَفْعَلونَ ذلِكَ؟'],
 ['S0662L01B03', 'do you all speak it?', 'هَلْ تَتَكَلَّمونَهُ؟'],
 ['S0662L01U02', 'do you all speak it well?', 'هَلْ تَتَكَلَّمونَهُ جَيِّداً؟'],
 ['S0662L01U03', 'you all speak it very well', 'تَتَكَلَّمونَهُ جَيِّداً جِدّاً'],
 ['S0662L01U04', 'she asked if you all speak it', 'سَأَلَتْ هَلْ تَتَكَلَّمونَهُ'],
 ['S0664L01U05', 'I hope you all are ready', 'أَرْجو أَنَّكُمْ مُسْتَعِدّونَ'],
]
// Romanisation in the course's own style (aa/ee/oo long vowels, ' for ayn/hamza, hh for ha), hand-read from the vowelled target (roman-sync ROMAN_STALE).
const ROMAN = {
 "S0211L01U07": "akhbaroonaa annahum yureedoona an ya'ooda laahhiqan",
 "S0410L01U02": "kaanat 'alaa hhaqqin annahum ma'a ba'dihim",
 "S0454L04U04": "ta'rifu annahu jaa'a hhawaalayi as-saa'ati as-saadisati",
 "S0462L02U02": "qaalat inna jaddee hhaaraba fee eetaalyaa",
 "S0470L02U02": "sa'alat ilaa ayyi irtifaa'in tureedu an tatasallaqa",
 "S0499L02U05": "rubbamaa nahtaaju an naftaha al-baaba al-aana",
 "S0589L01U05": "akhbaratnee annahaa tureedu an nabqaa hunaa",
 "S0595L01U04": "hal ahtaaju an astalqiya al-aana?",
 "S0661L02U03": "antum taf'aloona shay'an lee",
 "S0661L02U05": "hal taf'aloona dhaalika?",
 "S0662L01B03": "hal tatakallamoonahu?",
 "S0662L01U02": "hal tatakallamoonahu jayyidan?",
 "S0662L01U03": "tatakallamoonahu jayyidan jiddan",
 "S0662L01U04": "sa'alat hal tatakallamoonahu",
 "S0664L01U05": "arjoo annakum musta'iddoona"
}
const cOps = [], needs = []
for (const [id, k, t] of REWORD) {
  const l = live.rows[id].live, set = { target_text: t, target_text_roman: ROMAN[id], target1_audio_id: null, target2_audio_id: null }
  if (!ROMAN[id]) throw new Error(`${id}: no romanisation`)
  const expect = { known_text: l.k, target_text: l.t, known_audio_id: l.a[0], target1_audio_id: l.a[1], target2_audio_id: l.a[2] }
  if (k !== l.k) { set.known_text = k; set.known_audio_id = null; needs.push({ phrase_id: id, slot: 'known', role: 'known', text: k }) }
  needs.push({ phrase_id: id, slot: 'target1', role: 'target1', text: t, known: k }, { phrase_id: id, slot: 'target2', role: 'target2', text: t, known: k })
  cOps.push({ op: 'phrase.update', phrase_id: `${C}:${id}`, set, expect })
}
write('C.batch.json', cOps, 'C fifteen rewordings with taught words only')

// B: seed 228 يمارس — S0228L02 debut, seed sentence moved under it, one new L01 USE row keeps L01 at floor 5.
const tmpl = full['S0228L01U05']
const NEW_K = 'that man has just started here', NEW_T = 'ذٰلِكَ الرَّجُلُ بَدَأَ لِلتَّوِّ هُنا'
write('B.batch.json', [
  { op: 'lego.update', lego_id: 'S0228L02', set: { is_new: true }, expect: { is_new: false, target_text: 'يمارس', known_text: 'he practises' } },
  ...move('S0228L01U05', 'S0228L02U05', 8),
  { op: 'phrase.insert', row: { id: `${C}:S0228L01U06`, course_code: C, seed_number: 228, lego_index: 1, lego_id: 'S0228L01', position: 10,
    known_text: NEW_K, target_text: NEW_T, target_text_roman: "dhaalika ar-rajulu bada'a lit-tawwi hunaa", phrase_role: 'use', status: tmpl.status, introduce: true,
    metadata: { format: 'build_use', source: WHY, keeps_floor_of: 'S0228L01 after S0228L01U05 moved to S0228L02' },
    connected_lego_ids: [], lego_position: 'start', word_count: NEW_T.length, lego_count: 1 } },
], 'B seed 228 debut of S0228L02 + seed-sentence move + one L01 row')
needs.push({ phrase_id: 'S0228L01U06', slot: 'known', role: 'known', text: NEW_K },
  { phrase_id: 'S0228L01U06', slot: 'target1', role: 'target1', text: NEW_T, known: NEW_K },
  { phrase_id: 'S0228L01U06', slot: 'target2', role: 'target2', text: NEW_T, known: NEW_K },
  { lego_id: 'S0228L02', slot: 'presentation', role: 'presentation', text: "The Arabic for: 'he practises', is: <break time=\"300ms\"/> <break time=\"10ms\"/>" })
fs.writeFileSync(path.join(D, 'needs.json'), JSON.stringify(needs, null, 1))
console.log('needs', needs.length, 'slots,', needs.reduce((s, n) => s + n.text.length, 0), 'chars upper bound')
