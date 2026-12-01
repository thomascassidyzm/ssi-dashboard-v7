#!/usr/bin/env node
// cs #223: plan.json -> edit-batch ops (no database: reads the live API dumps passed in).
// usage: node mkops.cjs <seed-baskets dir> <lego-baskets dir> > ops.json
const fs = require('fs'), path = require('path');
const { planRecompute } = require('../../services/shared/decomposition-refresh.cjs');
const [sbDir, lbDir] = process.argv.slice(2);
const P = JSON.parse(fs.readFileSync(path.join(__dirname, 'plan.json'), 'utf8'));
const C = 'fra_for_eng';
const legos = [], legoNow = new Map();
for (const f of fs.readdirSync(sbDir)) {
  const d = JSON.parse(fs.readFileSync(path.join(sbDir, f), 'utf8'));
  for (const [id, b] of Object.entries(d.baskets || {})) {
    const l = { seed_number: +id.slice(1, 5), lego_index: +id.slice(6, 8), known_text: b.lego.known, target_text: b.lego.target, components: b.components };
    legos.push(l); legoNow.set(id, l);
  }
}
for (const l of P.legos) { const x = legoNow.get(l.id); if (l.target) x.target_text = l.target; if (l.known) x.known_text = l.known; }
const rows = new Map();
for (const f of fs.readdirSync(lbDir)) for (const p of JSON.parse(fs.readFileSync(path.join(lbDir, f), 'utf8')).phrases) rows.set(p.id, p);
const ops = [], problems = [];
const orig = new Map();
for (const f of fs.readdirSync(sbDir)) { const d = JSON.parse(fs.readFileSync(path.join(sbDir, f), 'utf8')); for (const [id, b] of Object.entries(d.baskets || {})) orig.set(id, b); }
for (const l of P.legos) {
  const b = orig.get(l.id); const set = {}, expect = { known_text: b.lego.known, target_text: b.lego.target };
  if (l.known) set.known_text = l.known; if (l.target) set.target_text = l.target;
  if (l.components) set.components = l.components.map(([known, target]) => ({ known, target }));
  ops.push({ op: 'lego.update', lego_id: l.id, set, expect });
}
for (const p of P.phrases) {
  const r = rows.get(`${C}:${p.id}`); if (!r) { problems.push(`${p.id} not read`); continue; }
  const set = {}, expect = { known_text: r.known_text, target_text: r.target_text };
  if (p.known) set.known_text = p.known;
  if (p.target) {
    set.target_text = p.target;
    const plan = planRecompute({ courseCode: C, legos, phrases: [{ ...r, target_text: p.target }], forceIds: new Set([r.id]) });
    if (!plan.ops.length && p.target.startsWith(r.target_text + ' ') && Array.isArray(r.decomposition)) {
      // the door's planner cannot anchor a row whose LEGO it never contained (S0448L02 'ils sont …'): keep the
      // row's own hand tiles and add the seed's ' d'aider' as a ghost tile, which is all the expansion added.
      set.decomposition = [...r.decomposition, { known: '', legoId: null, target: p.target.slice(r.target_text.length), isGhost: true }];
      set.decomposition_course_version = null;
    } else if (!plan.ops.length) problems.push(`${p.id}: tiles not recomputed (${(plan.rows[0] || {}).status})`);
    else { set.decomposition = plan.ops[0].set.decomposition; set.decomposition_course_version = null; }
  }
  ops.push({ op: 'phrase.update', phrase_id: r.id, set, expect });
}
for (const d of P.deletes) {
  const r = rows.get(`${C}:${d.id}`); if (!r) { problems.push(`${d.id} not read`); continue; }
  ops.push({ op: 'phrase.delete', phrase_id: r.id, expect: { known_text: r.known_text, target_text: r.target_text } });
}
for (const g of P.gender) {
  if (g.insert) ops.push({ op: 'gender.insert', row: { course_code: C, ...g.insert } });
  else ops.push({ op: 'gender.update', id: g.update, set: g.set });
}
if (problems.length) console.error('PROBLEMS:\n ' + problems.join('\n '));
process.stdout.write(JSON.stringify(ops, null, 1) + '\n');
console.error(`${ops.length} ops`);
