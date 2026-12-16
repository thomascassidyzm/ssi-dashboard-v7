#!/usr/bin/env node
// cs #245 (Aran 16 Dec): South (cym_sv2_for_eng) refill drafts for the LEGOs the duplicate removal (event d252fedd) left
// short. Adapted from ops/cs206/draft-nv2.cjs (cs #237 fixed gate). DRAFTS ONLY: no DB, no course writes, no TTS.
// Author = the agent; this file only shows context (sheet) and machine-checks each draft (check):
//   containment of the LEGO; taught vocab (committed checkVocabViolations, vocab = prior seeds + LEGOs/components to this seed);
//   not exact/near (mutation/contraction-insensitive, norm.cjs) any Welsh row in the course (seeds, LEGOs, components,
//   baskets), any pending South draft (cs/205 ops/cs197/drafts/sv2), any removed row, or any other refill draft;
//   English not already in the basket or another draft; no 'dal'/'ddal'.
// usage: node refill.cjs sheet <sv2.json> <need.json>
//        node refill.cjs check <sv2.json> <need.json> <drafts.json {lego:[[b|u,Welsh,English],…]}> <cs197 drafts dir> > report
const fs = require('fs'), path = require('path');
const { normalizeForContainment: N, checkWordContainment } = require('../../services/course-builder/lib/text-normalization.cjs');
const { checkVocabViolations } = require('../../services/course-builder/lib/validation.cjs');
const NORM = require('./norm.cjs');
const [mode, sP, nP, dP, sdDir] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(sP, 'utf8')), need = JSON.parse(fs.readFileSync(nP, 'utf8'));
const L = new Map(); for (const s of d.seeds) for (const l of s.legos || []) L.set(l.lego_id, { ...l, seed_number: l.seed_number ?? s.seed_number });
function vocabFor(n) { const v = new Set(); for (const s of d.seeds) { if (s.seed_number < n) v.add(s.target_text.trim());
  if (s.seed_number <= n) for (const l of s.legos || []) { v.add(l.target_text.trim()); for (const c of l.components || []) if (c.target) v.add(c.target.trim()); } } return v; }
if (mode === 'sheet') {
  for (const q of need) { const x = L.get(q.lego);
    console.log(`\n## ${q.lego} s${x.seed_number} "${x.target_text}" = "${x.known_text}" NEED b${q.build} u${q.use}`);
    for (const p of x.basket_phrases) if (p.phrase_role !== 'component') console.log(`  [${p.phrase_role[0]}] ${p.target_text} = ${p.known_text}`); }
  const seen = new Set(); console.log('\n## taught LEGOs by seed');
  for (const s of d.seeds.filter((s) => s.seed_number <= 39)) console.log(`s${s.seed_number}: ${s.target_text} | ` + (s.legos || []).map((l) => `${l.target_text}=${l.known_text}`).join('; '));
  process.exit(0);
}
const ex = new Map(), nr = new Map();
const add = (t, id) => { if (!t) return; if (!ex.has(NORM.exact(t))) ex.set(NORM.exact(t), id); if (!nr.has(NORM.near(t))) nr.set(NORM.near(t), id); };
for (const s of d.seeds) { add(s.target_text, `seed ${s.seed_number}`); for (const l of s.legos || []) { add(l.target_text, `LEGO ${l.lego_id}`);
  for (const c of l.components || []) add(c.target, `component ${l.lego_id}`); for (const p of l.basket_phrases || []) add(p.target_text, p.id.split(':')[1]); } }
for (const f of fs.readdirSync(sdDir)) { const r = JSON.parse(fs.readFileSync(path.join(sdDir, f), 'utf8')); if (['White', 'Yellow', 'Orange'].includes(r.belt)) continue;
  for (const x of r.drafts || []) add(x.target, `pending South draft ${r.lego_id}`); }
for (const r of require('./rows.json')) add(r.target, `removed row ${r.id}`);
const drafts = JSON.parse(fs.readFileSync(dP, 'utf8')), mine = new Map(), out = { legos: [], fails: 0, dal: 0 };
for (const q of need) {
  const x = L.get(q.lego), list = drafts[q.lego] || [], seenK = new Set(x.basket_phrases.map((p) => N(p.known_text))), kept = [];
  for (const [r0, t, k] of list) {
    const role = r0 === 'b' ? 'build' : 'use', fails = [];
    if (!checkWordContainment(x.target_text, t)) fails.push('LEGO not contained');
    const v = checkVocabViolations([{ target: t }], vocabFor(x.seed_number), 'cym_sv2_for_eng', { seedNumber: x.seed_number });
    if (v.length) fails.push(`untaught: ${v.map((e) => e.unknown).join(', ')}`);
    const hit = ex.get(NORM.exact(t)) ? `exact ${ex.get(NORM.exact(t))}` : nr.get(NORM.near(t)) ? `near ${nr.get(NORM.near(t))}` : mine.get(NORM.near(t)) ? `internal ${mine.get(NORM.near(t))}` : null;
    if (hit) fails.push(hit);
    if (NORM.tokens(t).some((w) => w === 'dal' || w === 'ddal')) { fails.push('dal'); out.dal++; }
    if (seenK.has(N(k))) fails.push('English already in basket');
    if (fails.length) { out.fails++; console.log(`${q.lego} REJECT "${t}" = "${k}": ${fails.join('; ')}`); continue; }
    mine.set(NORM.near(t), q.lego); seenK.add(N(k)); kept.push({ role, target: t, known: k });
  }
  const b = kept.filter((z) => z.role === 'build').length, u = kept.length - b;
  if (b !== q.build || u !== q.use) console.log(`${q.lego} has b${b} u${u}, needs b${q.build} u${q.use}`);
  out.legos.push({ lego_id: q.lego, target: x.target_text, known: x.known_text, seed: x.seed_number, need: q, drafts: kept });
}
fs.writeFileSync(path.join(path.dirname(dP), 'drafts.checked.json'), JSON.stringify(out, null, 1));
console.log(`checked: ${out.legos.reduce((a, l) => a + l.drafts.length, 0)} kept, ${out.fails} rejected, ${out.dal} dal`);
