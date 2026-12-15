#!/usr/bin/env node
'use strict';
// tools/course-optimization/sv2-922-s0079l01-2026-12-15.cjs — cs #922, applying #919's draft (Deborah approved all, 15 Dec 19:45Z).
//
// S0079L01 "he said that he | ddwedodd e fod e" had ONE basket row, U01 "he didn't tell me anything else | ddwedodd e
// ddim unrhyw beth arall wrtha i" (#1130), which does not contain "fod e". Two steps, each its own edit event:
//   (both steps are ONE edit event, mode 'both': see main())
//   rehome  S0079L01U01 -> S0265L01 he didn't tell me|ddwedodd e ddim wrtha i (use). Same text, same clips (all three).
//   add     #919's 9 rows under S0079L01, exactly as drafted (3 build + 6 use; tools/phrase-gate PASS 15 Dec).
//           Use ids start at U02 so the retired S0079L01U01 id is never reused for different words.
// Writes go through POST /api/production/cym_sv2_for_eng/edit-batch only (dry run unless APPLY_CONFIRM=1).
//   curl -s "http://localhost:3470/api/production/cym_sv2_for_eng/seeds" > seeds.json
//   node tools/course-optimization/sv2-922-s0079l01-2026-12-15.cjs both seeds.json        # dry run
//   APPLY_CONFIRM=1 RESULT_FILE=ops/922-sv2-s0079l01/<step>.result.json node … <step> seeds.json
const fs = require('fs');
const { contains } = require('./sv2-753-rehome-s1474-2026-12-15.cjs');
const COURSE = 'cym_sv2_for_eng';
const AGENT = 'sv2-s0079l01 (cs #922)';
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '');
const LEGO = 'S0079L01';
const REHOME = ['S0079L01U01', 'S0265L01', 'use'];
const ADD = [ // [id, role, known, target] — #919 draft lines 1-9, verbatim
  ['S0079L01B01', 'build', 'he said that he wants', 'ddwedodd e fod e’n moyn'],
  ['S0079L01B02', 'build', 'he said that he’s trying', 'ddwedodd e fod e’n trio'],
  ['S0079L01B03', 'build', 'he said that he’s going to', 'ddwedodd e fod e’n mynd i'],
  ['S0079L01U02', 'use', 'he said that he wants to learn Welsh', 'ddwedodd e fod e’n moyn dysgu Cymraeg'],
  ['S0079L01U03', 'use', 'he said that he’s trying to speak Welsh', 'ddwedodd e fod e’n trio siarad Cymraeg'],
  ['S0079L01U04', 'use', 'he said that he wants to practise speaking', 'ddwedodd e fod e’n moyn ymarfer siarad'],
  ['S0079L01U05', 'use', 'he said that he knows your sister', 'ddwedodd e fod e’n nabod dy chwaer di'],
  ['S0079L01U06', 'use', 'he said that he’s going to practise more', 'ddwedodd e fod e’n mynd i ymarfer mwy'],
  ['S0079L01U07', 'use', 'he said that he wants to ask you', 'ddwedodd e fod e’n moyn gofyn i ti'],
];
const sid = (id) => String(id).split(':').pop();

function legosOf(api) { const out = []; for (const s of api.seeds) for (const l of s.legos || []) out.push({ ...l, seed_number: l.seed_number ?? s.seed_number }); return out; }

/** Re-home: the #753 planner, pointed at this one move. */
function planRehome(api) {
  const legos = legosOf(api), lego = legos.find((l) => l.lego_id === LEGO);
  const basket = (lego && lego.basket_phrases) || [];
  const p = basket.find((q) => sid(q.id) === REHOME[0]);
  if (!p) return { ops: [], problems: [`${REHOME[0]} gone (already re-homed?)`], notes: [] };
  const to = legos.find((l) => l.lego_id === REHOME[1]);
  const problems = [], notes = [];
  if (!to || !to.is_new) problems.push(`${REHOME[1]} is not a new LEGO`);
  if (!contains(p.known_text, to.known_text) || !contains(p.target_text, to.target_text)) problems.push(`${REHOME[0]} would not contain ${REHOME[1]}`);
  const dz = require('../../services/phrase-decomposer.cjs');
  const tb = to.basket_phrases || [];
  const n = Math.max(0, ...tb.filter((q) => /U\d+$/.test(sid(q.id))).map((q) => Number(sid(q.id).slice(9)))) + 1;
  const newId = `${REHOME[1]}U${String(n).padStart(2, '0')}`;
  const vocab = legos.filter((l) => l.seed_number <= to.seed_number).map((l) => ({ lego_id: l.lego_id, target_text: l.target_text, known_text: l.known_text, seed_number: l.seed_number }));
  const dec = dz.decomposeAnchored(p.target_text, vocab, { lego_id: to.lego_id, target_text: to.target_text, known_text: to.known_text }, COURSE);
  if (!(dec && dec.kind !== 'error' && dec.blocks)) problems.push(`decomposer could not tile ${REHOME[0]} under ${REHOME[1]}`);
  const row = { id: `${COURSE}:${newId}`, course_code: COURSE, seed_number: to.seed_number, lego_index: to.lego_index, known_text: p.known_text, target_text: p.target_text,
    position: Math.max(0, ...tb.map((q) => q.position || 0)) + 1, lego_position: 'start', phrase_role: REHOME[2] };
  for (const c of ['introduce', 'status', 'register', 'difficulty', 'connected_lego_ids', 'target_text_roman', 'metadata', 'known_gloss_segments', 'word_count', 'target_syllable_count',
    'known_audio_id', 'target1_audio_id', 'target2_audio_id', 'target1_duration_ms', 'target2_duration_ms', 'lego_count']) if (p[c] !== undefined) row[c] = p[c];
  if (dec && dec.blocks) row.decomposition = dec.blocks;
  notes.push(`${REHOME[0]} → ${newId}: ${p.known_text} | ${p.target_text}  clips known ${p.known_audio_id} t1 ${p.target1_audio_id} t2 ${p.target2_audio_id}`);
  return { problems, notes, ops: [{ op: 'phrase.insert', row }, { op: 'phrase.delete', phrase_id: p.id, expect: { known_text: p.known_text, target_text: p.target_text } }] };
}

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
    // every row OPENS with the LEGO (Welsh 'fod e’n' glues ’n on, so #753's word-multiset test is too strict here)
    if (!known.startsWith(lego.known_text) || !target.startsWith(lego.target_text)) problems.push(`${id} does not contain ${LEGO}`);
    const dec = dz.decomposeAnchored(target, vocab, { lego_id: lego.lego_id, target_text: lego.target_text, known_text: lego.known_text }, COURSE);
    const row = { id: `${COURSE}:${id}`, course_code: COURSE, seed_number: lego.seed_number, lego_index: lego.lego_index, known_text: known, target_text: target,
      position: ++pos, lego_position: 'start', phrase_role: role, status: 'released', introduce: true, version: 1,
      word_count: target.split(/\s+/).length, lego_count: 1, connected_lego_ids: [],
      metadata: { source: 'cs #919 draft, Deborah approved 2026-12-15', job: '922' } };
    if (dec && dec.kind !== 'error' && dec.blocks) { row.decomposition = dec.blocks; row.connected_lego_ids = [...new Set(dec.blocks.map((b) => b.legoId).filter((x) => x && x !== LEGO))]; }
    else problems.push(`${id}: decomposer could not tile it (${dec && dec.kind})`);
    ops.push({ op: 'phrase.insert', row });
    notes.push(`${id} ${role} ${known} | ${target}${row.decomposition ? '  [' + row.decomposition.map((b) => b.legoId || '·').join(' ') + ']' : ''}`);
  }
  return { ops, problems, notes };
}

async function main() {
  const [step, file] = process.argv.slice(2);
  if (!['rehome', 'add', 'both'].includes(step) || !file) throw new Error('usage: rehome|add|both <fresh seeds.json>');
  const api = JSON.parse(fs.readFileSync(file, 'utf8'));
  // 'both' (the applied form): the edit door refuses leaving S0079L01 with no practice (DEBUT_WITHOUT_PRACTICE), so
  // the move and the adds land as ONE event.
  const parts = step === 'rehome' ? [planRehome(api)] : step === 'add' ? [planAdd(api)] : [planRehome(api), planAdd(api)];
  const p = { ops: parts.flatMap((x) => x.ops), problems: parts.flatMap((x) => x.problems), notes: parts.flatMap((x) => x.notes) };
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
module.exports = { planRehome, planAdd, ADD, REHOME };
