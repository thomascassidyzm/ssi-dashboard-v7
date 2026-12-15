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
const AGENT = 'sv2-rebasket-s0100-s0101 (cs #935)';
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '');


const MOVES = [ // [from LEGO, exact Welsh text (normalised), new LEGO]
  ['S0100L01', "sut wyt ti'n teimlo heddiw?", 'S0101L01'],
  ['S0101L01', "dw i'n teimlo bo' fi 'di gwneud yn dda iawn mewn amser byr", 'S0100L01'],
  // REFUSED, not forced: "dw i'n teimlo'n dda iawn" has teimlo'n, not the word teimlo, so the gate says it does not contain S0100L01.
];
const norm0 = (s) => String(s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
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
  // Played rows: every row under a NEW LEGO (P25 mirror).
  const played = phrases.filter((q) => L.get(q._lego)?.is_new && q.phrase_role !== 'component');
  const nextPos = new Map(), nextU = new Map();
  for (const [fromLego, wtext, legoId] of MOVES) {
    const p = phrases.find((q) => q._lego === fromLego && norm0(q.target_text) === norm0(wtext));
    const to = L.get(legoId);
    if (!p) { problems.push(`'${wtext}' not under ${fromLego}`); continue; }
    const oldId = sid(p.id), role = p.phrase_role;
    if (!to || !to.is_new) { problems.push(`${legoId} is not a new LEGO`); continue; }
    if (!contains(p.known_text, to.known_text) || !contains(p.target_text, to.target_text)) { problems.push(`${oldId} would not contain ${legoId}`); continue; }
    const twin = played.find((q) => q._lego !== fromLego && q._lego !== legoId && norm(q.known_text) === norm(p.known_text));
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
  const stay = [];
  for (const id of ['S0100L01', 'S0101L01']) {
    const moved = MOVES.filter((m) => m[0] === id).map((m) => norm0(m[1]));
    let b = 0, u = 0;
    for (const q of phrases.filter((x) => x._lego === id && !moved.includes(norm0(x.target_text)))) q.phrase_role === 'build' ? b++ : u++;
    for (const op of ops) if (op.op === 'phrase.insert' && op.row.id.split(':').pop().startsWith(id)) op.row.phrase_role === 'build' ? b++ : u++;
    notes.push(`${id} would have ${b} build + ${u} use`);
  }
  return { ops, problems, notes, stay };
}

async function main() {
  const file = process.argv[2]; if (!file) throw new Error('usage: <fresh seeds.json>');
  const p = plan(JSON.parse(fs.readFileSync(file, 'utf8')));
  for (const n of p.notes) console.log('  ', n);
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
