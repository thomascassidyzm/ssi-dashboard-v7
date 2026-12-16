#!/usr/bin/env node
'use strict';
// cs #235 (Aran said Y 16 Dec; Deborah: the second 'i' can be heard as 'to'): S0116L02 one row, Welsh only; English keeps its clip.
// Writes only through POST /api/production/cym_sv2_for_eng/edit-batch (dry run unless APPLY_CONFIRM=1). After the plan it
// replays the phrase-gate build/use floor (services/course-builder/lib/phrase-structure.cjs checkBuildUsePhrases) per LEGO touched.
//   curl -s http://localhost:3470/api/production/cym_sv2_for_eng/seeds > seeds.json
//   node tools/course-optimization/sv2-235-fy-nhad-2026-12-16.cjs seeds.json
const fs = require('fs');
const COURSE = 'cym_sv2_for_eng';
const AGENT = 'sv2-s0116l02-fy-nhad (cs #235)';
const POPTY = (process.env.POPTY_URL || 'http://localhost:3470').replace(/\/$/, '');
const n = (s) => String(s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
const EDITS = [ // [lego, exact Welsh now, change]
  ['S0116L02', 'does neb yn moyn gofyn i fy nhad i dy helpu di', { target_text: 'does neb yn moyn gofyn i fy nhad dy helpu di' }],
];
function plan(api) {
  const { checkBuildUsePhrases } = require('../../services/course-builder/lib/phrase-structure.cjs');
  const legos = new Map(); const ops = [], problems = [], notes = [], gone = new Set(), changed = new Map();
  for (const s of api.seeds) for (const l of s.legos || []) legos.set(l.lego_id, { ...l, seed_number: l.seed_number ?? s.seed_number });
  for (const [lid, cy, set] of EDITS) {
    const hits = (legos.get(lid)?.basket_phrases || []).filter((p) => n(p.target_text) === n(cy));
    if (hits.length !== 1) { problems.push(`${lid} '${cy}': ${hits.length} rows`); continue; }
    const p = hits[0], expect = { known_text: p.known_text, target_text: p.target_text };
    if (set) { ops.push({ op: 'phrase.update', phrase_id: p.id, expect, set }); changed.set(p.id, set); }
    else { ops.push({ op: 'phrase.delete', phrase_id: p.id, expect }); gone.add(p.id); }
    notes.push(`${p.id.split(':').pop()} ${set ? 'update' : 'delete'}: ${p.known_text} | ${p.target_text}${set ? '  ->  ' + JSON.stringify(set) : ''}`);
  }
  const floors = [];
  for (const lid of new Set(EDITS.map((e) => e[0]))) {
    const l = legos.get(lid), rows = (l.basket_phrases || []).filter((p) => !gone.has(p.id)).map((p) => ({ ...p, ...(changed.get(p.id) || {}) }));
    const pick = (r) => rows.filter((p) => p.phrase_role === r).map((p) => ({ target: p.target_text, known: p.known_text }));
    const res = checkBuildUsePhrases({ idx: l.lego_index, build: pick('build'), use: pick('use'), target: l.target_text }, COURSE, l.seed_number);
    floors.push({ lego: lid, build: pick('build').length, use: pick('use').length, valid: res.valid, error: res.error || null });
  }
  return { ops, problems, notes, floors };
}
async function main() {
  const p = plan(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
  p.notes.forEach((x) => console.log('  ', x));
  p.floors.forEach((f) => console.log(`   floor ${f.lego}: ${f.build} build + ${f.use} use ${f.valid ? 'ok' : 'BELOW: ' + f.error}`));
  if (p.problems.length) { console.log('STOP:', p.problems); process.exitCode = 1; return; }
  const post = async (body) => { for (let i = 0; i < 40; i++) { const r = await fetch(`${POPTY}/api/production/${COURSE}/edit-batch`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-agent-id': AGENT }, body: JSON.stringify(body) }); if (r.status === 503) { await new Promise((ok) => setTimeout(ok, 15000)); continue; } return { status: r.status, body: await r.json().catch(() => ({})) }; } return { status: 503, body: { error: 'still draining after 10 min' } }; };
  const dry = await post({ ops: p.ops });
  console.log('dry run', dry.status, JSON.stringify(dry.body).slice(0, 2500));
  if (dry.status !== 200 || process.env.APPLY_CONFIRM !== '1') return;
  const ap = await post({ ops: p.ops, apply: true });
  fs.writeFileSync(process.env.RESULT_FILE || '/dev/null', JSON.stringify({ ops: p.ops, floors: p.floors, result: ap }, null, 1));
  console.log('APPLIED', ap.status, 'event', ap.body.event_id, 'undo', ap.body.undo_file, ap.body.error || '');
}
if (require.main === module) main().catch((e) => { console.error(e.stack || e.message); process.exit(1); });
module.exports = { plan };
