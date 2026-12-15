#!/usr/bin/env node
'use strict';
// tools/course-optimization/sv2-941-s0098l01-2026-12-15.cjs — cs #941, applying #933's draft (Deborah approved all 8, 15 Dec 20:24Z).
//
// S0098L01 "I’m happy | dw i’n hapus" had 1 build (B01 "I’m happy to go with you", kept as-is per Deborah: the checker's
// 'go' gloss flag on it is accepted). Adds #933's 8 rows verbatim: B02-B03 + one more build, U01-U05 use.
// tools/phrase-gate/check-generated.cjs PASS on all 8 together, 15 Dec. Same method as #922 (planAdd).
// Writes go through POST /api/production/cym_sv2_for_eng/edit-batch only (dry run unless APPLY_CONFIRM=1).
//   curl -s "http://localhost:3470/api/production/cym_sv2_for_eng/seeds" > seeds.json
//   node tools/course-optimization/sv2-941-s0098l01-2026-12-15.cjs seeds.json        # dry run
//   APPLY_CONFIRM=1 RESULT_FILE=ops/941-sv2-s0098l01/apply.result.json node … seeds.json
const fs = require('fs');
const COURSE = 'cym_sv2_for_eng';
const AGENT = 'sv2-s0098l01 (cs #941)';
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '');
const LEGO = 'S0098L01';
const ADD = [ // [id, role, known, target] — #933 draft lines 1-8, verbatim
  ['S0098L01B02', 'build', 'I’m happy to practise', 'dw i’n hapus i ymarfer'],
  ['S0098L01B03', 'build', 'I’m happy to speak', 'dw i’n hapus i siarad'],
  ['S0098L01B04', 'build', 'I’m happy to learn', 'dw i’n hapus i ddysgu'],
  ['S0098L01U01', 'use', 'I’m happy to speak Welsh with you', 'dw i’n hapus i siarad Cymraeg gyda ti'],
  ['S0098L01U02', 'use', 'I’m happy to practise speaking Welsh', 'dw i’n hapus i ymarfer siarad Cymraeg'],
  ['S0098L01U03', 'use', 'I’m happy to learn more', 'dw i’n hapus i ddysgu mwy'],
  ['S0098L01U04', 'use', 'I’m happy that he wants to learn Welsh', 'dw i’n hapus fod e’n moyn dysgu Cymraeg'],
  ['S0098L01U05', 'use', 'I’m happy to ask you', 'dw i’n hapus i ofyn i ti'],
];
const sid = (id) => String(id).split(':').pop();
function legosOf(api) { const out = []; for (const s of api.seeds) for (const l of s.legos || []) out.push({ ...l, seed_number: l.seed_number ?? s.seed_number }); return out; }

function planAdd(api) {
  const dz = require('../../services/phrase-decomposer.cjs');
  const legos = legosOf(api), lego = legos.find((l) => l.lego_id === LEGO);
  const problems = [], notes = [], ops = [];
  if (!lego || !lego.is_new) return { ops, problems: [`${LEGO} is not a new LEGO`], notes };
  const basket = lego.basket_phrases || [];
  const ids = new Set(basket.map((q) => sid(q.id)));
  const vocab = legos.filter((l) => l.seed_number <= lego.seed_number).map((l) => ({ lego_id: l.lego_id, target_text: l.target_text, known_text: l.known_text, seed_number: l.seed_number }));
  let pos = Math.max(0, ...basket.map((q) => q.position || 0));
  for (const [id, role, known, target] of ADD) {
    if (ids.has(id)) { problems.push(`${id} exists`); continue; }
    if (!known.startsWith(lego.known_text) || !target.startsWith(lego.target_text)) problems.push(`${id} does not contain ${LEGO}`);
    const dec = dz.decomposeAnchored(target, vocab, { lego_id: lego.lego_id, target_text: lego.target_text, known_text: lego.known_text }, COURSE);
    const row = { id: `${COURSE}:${id}`, course_code: COURSE, seed_number: lego.seed_number, lego_index: lego.lego_index, known_text: known, target_text: target,
      position: ++pos, lego_position: 'start', phrase_role: role, status: 'released', introduce: true, version: 1,
      word_count: target.split(/\s+/).length, lego_count: 1, connected_lego_ids: [],
      metadata: { source: 'cs #933 draft, Deborah approved 2026-12-15', job: '941' } };
    if (dec && dec.kind !== 'error' && dec.blocks) { row.decomposition = dec.blocks; row.connected_lego_ids = [...new Set(dec.blocks.map((b) => b.legoId).filter((x) => x && x !== LEGO))]; }
    else problems.push(`${id}: decomposer could not tile it (${dec && dec.kind})`);
    ops.push({ op: 'phrase.insert', row });
    notes.push(`${id} ${role} ${known} | ${target}${row.decomposition ? '  [' + row.decomposition.map((b) => b.legoId || '·').join(' ') + ']' : ''}`);
  }
  return { ops, problems, notes };
}

async function main() {
  const [file] = process.argv.slice(2);
  if (!file) throw new Error('usage: <fresh seeds.json>');
  const p = planAdd(JSON.parse(fs.readFileSync(file, 'utf8')));
  for (const n of p.notes) console.log('  ', n);
  if (p.problems.length) { console.log('STOP:', p.problems); process.exitCode = 1; return; }
  const post = async (body) => { const r = await fetch(`${POPTY}/api/production/${COURSE}/edit-batch`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  const dry = await post({ ops: p.ops });
  console.log(`dry run ${dry.status} ${dry.body.error || ''} (${p.ops.length} ops)`);
  if (dry.status !== 200) { console.log(JSON.stringify(dry.body).slice(0, 2000)); process.exitCode = 1; return; }
  if (process.env.APPLY_CONFIRM !== '1') return;
  const ap = await post({ ops: p.ops, apply: true });
  fs.writeFileSync(process.env.RESULT_FILE || '/dev/null', JSON.stringify({ ops: p.ops, result: ap }, null, 1));
  console.log(`APPLIED ${ap.status} event ${ap.body.event_id} undo ${ap.body.undo_file} ${ap.body.error || ''}`);
}
if (require.main === module) main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
module.exports = { planAdd, ADD };
