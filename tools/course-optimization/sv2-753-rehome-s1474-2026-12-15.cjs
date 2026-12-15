#!/usr/bin/env node
'use strict';
// tools/course-optimization/sv2-753-rehome-s1474-2026-12-15.cjs — cs #753, follow-up to #750 (Aran approved, 15 Dec).
//
// Deborah's #743 rewrite made two S1474L01 ("I don't | sa i") rows say "dw i ddim", so they no longer contain their
// LEGO (P17). #750 found S0057L01 cannot own them (a phrase plays at its owner seed). Aran said Y to re-homing them
// under the LATER new LEGO each contains, keeping its role (P18: never move between build and use):
//   B02 I don't, unfortunately | dw i ddim, yn anffodus                     -> S1086L02 unfortunately|yn anffodus (build)
//   U02 she needs to sit down, but I don't, unfortunately | mae hi angen eistedd lawr, ond dw i ddim, yn anffodus
//                                                                          -> S1303L03 asked; HELD, see MOVES
// Same text, same clips (Aran's English known clips ride along; Welsh slots are empty and stay pinned for re-record
// under the new ids in services/voice-engine/booth-wanted-phrases.cjs). The decomposer proves every LEGO is taught at
// or before the new owner's seed. S1474L01 keeps 3 build + 5 use.
// Writes go through POST /api/production/cym_sv2_for_eng/edit-batch only (dry run unless APPLY_CONFIRM=1); undo file.
//   curl -s "http://localhost:3470/api/production/cym_sv2_for_eng/seeds" > seeds.json
//   node tools/course-optimization/sv2-753-rehome-s1474-2026-12-15.cjs seeds.json            # dry run
//   APPLY_CONFIRM=1 node tools/course-optimization/sv2-753-rehome-s1474-2026-12-15.cjs seeds.json
const fs = require('fs');
const COURSE = 'cym_sv2_for_eng';
const AGENT = 'sv2-s1474-rehome (cs #753)';
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '');
const DARK = 'S1474L01';

const MOVES = [ // [old id, new LEGO, role]
  // ['S1474L01B02', 'S1086L02', 'build'],  APPLIED by #753 (event 2bbf7b38) — now S1086L02B05.
  ['S1474L01U02', 'S1319L01', 'use'], // cs #759: Aran said Y (15 Dec 13:45Z)
  // WAS HELD: S1474L01U02 -> S1303L03 fails — 'mae hi angen' is first taught at S1319L01 (seed 1319, after 1303); the
  // decomposer leaves 'hi angen' untiled there. It tiles cleanly under S1319L01 she needs|mae hi angen (use); that home
  // waits for Aran's yes: ['S1474L01U02', 'S1319L01', 'use'].
];
const STAYS = { S1474L01B01: 'build', S1474L01B03: 'build', S1474L01B04: 'build', S1474L01U01: 'use', S1474L01U03: 'use',
  S1474L01U04: 'use', S1474L01U05: 'use', S1474L01U06: 'use', S1474L01U02: 'use' };
const COPY = ['introduce', 'status', 'register', 'difficulty', 'connected_lego_ids', 'target_text_roman', 'metadata', 'known_gloss_segments',
  'word_count', 'target_syllable_count', 'known_audio_id', 'target1_audio_id', 'target2_audio_id', 'target1_duration_ms', 'target2_duration_ms', 'lego_count'];

const sid = (id) => String(id).split(':').pop();
const norm = (s) => String(s || '').toLowerCase().replace(/’/g, "'").replace(/[.,!?;:"«»]+/g, ' ').replace(/\s+/g, ' ').trim();
const words = (s) => norm(s).split(' ').filter(Boolean);
/** The live gate's rule (word multiset), both sides. */
function contains(hay, needle) { const have = {}; for (const w of words(hay)) have[w] = (have[w] || 0) + 1; for (const w of words(needle)) { if (!have[w]) return false; have[w]--; } return true; }
function legoPosition(known, legoKnown) { const k = norm(known), l = norm(legoKnown); if (k === l || k.startsWith(l + ' ')) return 'start'; if (k.endsWith(' ' + l)) return 'end'; return 'middle'; }

function plan(api, dz = require('../../services/phrase-decomposer.cjs')) {
  const legos = [], phrases = [];
  for (const s of api.seeds) for (const l of s.legos || []) { legos.push({ ...l, seed_number: l.seed_number ?? s.seed_number }); for (const p of l.basket_phrases || []) phrases.push({ ...p, _lego: l.lego_id }); }
  const L = new Map(legos.map((l) => [l.lego_id, l])), P = new Map(phrases.map((p) => [sid(p.id), p]));
  const ops = [], problems = [], notes = [];
  const dark = L.get(DARK);
  if (!dark || !dark.is_new) problems.push(`${DARK} is not a new LEGO`);
  // Played rows: every row under a NEW LEGO (P25 mirror).
  const played = phrases.filter((q) => L.get(q._lego)?.is_new && q.phrase_role !== 'component');
  const nextPos = new Map(), nextU = new Map();
  for (const [oldId, legoId, role] of MOVES) {
    const p = P.get(oldId), to = L.get(legoId);
    if (!p) { problems.push(`${oldId} gone`); continue; }
    if (p._lego !== DARK) { problems.push(`${oldId} no longer under ${DARK}`); continue; }
    if (!to || !to.is_new) { problems.push(`${legoId} is not a new LEGO`); continue; }
    if (!contains(p.known_text, to.known_text) || !contains(p.target_text, to.target_text)) { problems.push(`${oldId} would not contain ${legoId}`); continue; }
    const twin = played.find((q) => q._lego !== DARK && norm(q.known_text) === norm(p.known_text));
    if (twin) { problems.push(`${oldId} known side already played as ${sid(twin.id)} (${twin.known_text} | ${twin.target_text})`); continue; }
    const basket = phrases.filter((q) => q._lego === legoId);
    if (!nextPos.has(legoId)) {
      nextPos.set(legoId, Math.max(0, ...basket.map((q) => q.position || 0)) + 1);
    }
    const L1 = role === 'build' ? 'B' : 'U';
    const nextN = Math.max(0, ...basket.filter((q) => new RegExp(L1 + '\\d+$').test(sid(q.id))).map((q) => Number(sid(q.id).slice(9)))) + 1;
    const newId = `${legoId}${L1}${String(nextN).padStart(2, '0')}`;
    const vocab = legos.filter((l) => l.seed_number <= to.seed_number).map((l) => ({ lego_id: l.lego_id, target_text: l.target_text, known_text: l.known_text, seed_number: l.seed_number }));
    const dec = dz.decomposeAnchored(p.target_text, vocab, { lego_id: to.lego_id, target_text: to.target_text, known_text: to.known_text }, COURSE);
    const row = { id: `${COURSE}:${newId}`, course_code: COURSE, seed_number: to.seed_number, lego_index: to.lego_index, known_text: p.known_text, target_text: p.target_text,
      position: nextPos.get(legoId), lego_position: legoPosition(p.known_text, to.known_text), phrase_role: role };
    nextPos.set(legoId, nextPos.get(legoId) + 1);
    for (const c of COPY) if (p[c] !== undefined) row[c] = p[c];
    if (dec && dec.kind !== 'error' && dec.blocks) row.decomposition = dec.blocks;
    else problems.push(`${oldId}: decomposer could not tile it under ${legoId} from LEGOs taught by seed ${to.seed_number} (${dec && dec.kind})`);
    ops.push({ op: 'phrase.insert', row });
    ops.push({ op: 'phrase.delete', phrase_id: p.id, expect: { known_text: p.known_text, target_text: p.target_text } });
    notes.push(`${oldId} → ${newId}: ${p.known_text} | ${p.target_text}${dec && dec.blocks ? '  [' + dec.blocks.map((b) => b.legoId || '·').join(' ') + ']' : ''}`);
  }
  const left = phrases.filter((q) => q._lego === DARK && !MOVES.some((m) => m[0] === sid(q.id)));
  const stay = left.map((q) => `${sid(q.id)} ${q.phrase_role} ${q.known_text} | ${q.target_text}${STAYS[sid(q.id)] === q.phrase_role ? '' : ' — NOT PLANNED'}`);
  const nb = left.filter((q) => q.phrase_role === 'build').length, nu = left.filter((q) => q.phrase_role === 'use').length;
  if (nb !== 3 || nu !== 5) problems.push(`${DARK} would keep ${nb} build + ${nu} use`);
  notes.push(`${DARK} keeps ${nb} build + ${nu} use`);
  return { ops, problems, notes, stay };
}

async function main() {
  const file = process.argv[2]; if (!file) throw new Error('usage: <fresh seeds.json>');
  const p = plan(JSON.parse(fs.readFileSync(file, 'utf8')));
  for (const n of p.notes) console.log('  ', n);
  console.log(`stays under ${DARK}:`); for (const s of p.stay) console.log('   ', s);
  if (p.problems.length) { console.log('STOP:', p.problems); process.exitCode = 1; return; }
  const post = async (body) => { const r = await fetch(`${POPTY}/api/production/${COURSE}/edit-batch`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
  const dry = await post({ ops: p.ops });
  console.log(`dry run ${dry.status} ${dry.body.error || ''} (${p.ops.length} ops)`);
  if (dry.status !== 200) { console.log(JSON.stringify(dry.body).slice(0, 2000)); return; }
  if (process.env.APPLY_CONFIRM !== '1') return;
  const ap = await post({ ops: p.ops, apply: true });
  fs.writeFileSync(process.env.RESULT_FILE || '/dev/null', JSON.stringify({ ops: p.ops, result: ap }, null, 1));
  console.log(`APPLIED ${ap.status} event ${ap.body.event_id} undo ${ap.body.undo_file} ${ap.body.error || ''}`);
}
if (require.main === module) main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
module.exports = { plan, contains };
