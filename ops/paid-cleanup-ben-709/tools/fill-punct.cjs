#!/usr/bin/env node
// cs #714·AM: the punctuation-only edits (family 5: "are you learning?" → "are you learning", etc.) were nulled by the phrase
// text trigger ("?" counts as a change) and the door refused re-linking the old "?" clips. The doc's fix: link the LEGO's own
// clips, which say exactly the new words. Reads live script-view (Popty) → C.changeset.jsonl for the governed applier.
//   node fill-punct.cjs <script-view jsonl> <out.changeset.jsonl>
const fs = require('fs'); const cs = require('../../../services/shared/changeset.cjs')
const sv = fs.readFileSync(process.argv[2], 'utf8').split('\n').filter(Boolean).map(JSON.parse).flatMap((x) => x.seeds)
const want = [['S0021L02', 'S0021L02B01'], ['S0033L02', 'S0033L02B01'], ['S0075L01', 'S0075L01B01']]
const ops = []
for (const [lid, pid] of want) {
  const s = sv.find((x) => x.seed_number === +lid.slice(1, 5)); const l = s.legos.find((x) => x.lego_id === lid)
  const deb = l.phrases.find((p) => p.type === 'lego_debut'); const row = l.phrases.find((p) => p.id === `eng_for_ben:${pid}`)
  if (row.target_text !== l.target_text) { console.log(`${pid}: text "${row.target_text}" ≠ LEGO "${l.target_text}" — skipped`); continue }
  for (const sl of ['target1', 'target2']) if (!row[`${sl}_audio_uuid`] && deb[`${sl}_audio_uuid`]) ops.push({ op: 'audio.link', target: 'phrase', phrase_id: `eng_for_ben:${pid}`, slot: sl, audio_id: deb[`${sl}_audio_uuid`] })
}
cs.write(process.argv[3], { course: 'eng_for_ben', id: 'eng_for_ben-709-C', job: '#714·AM (Kai #709)', why: 'fill slots nulled by the punctuation-only edits with the LEGO clips (doc type 5 fix)', source: 'live script-view' }, ops)
console.log(`${ops.length} op(s)`)
