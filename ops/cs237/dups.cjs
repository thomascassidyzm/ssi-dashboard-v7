#!/usr/bin/env node
// cs #237 (Aran 16 Dec): READ-ONLY duplicate + 'dal' audit of the #206 North drafts against cym_nv2_for_eng
// (seeds export from Popty's GET /api/production/cym_nv2_for_eng/seeds). No DB, no writes beyond out.json.
// usage: node dups.cjs <nv2-seeds.json> <drafts dir> <out.json>
const fs = require('fs'), path = require('path');
const { exact, near, tokens } = require('./norm.cjs');
const [seedsP, dir, outP] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(seedsP, 'utf8'));
const ex = new Map(), nr = new Map(); const rows = [];
const add = (kind, id, t, k, extra = {}) => { if (!t) return; const r = { kind, id, target: t, known: k, ...extra }; rows.push(r);
  for (const [m, key] of [[ex, exact(t)], [nr, near(t)]]) { if (!m.has(key)) m.set(key, []); m.get(key).push(r); } };
for (const s of d.seeds) { add('seed', s.seed_id || `S${String(s.seed_number).padStart(4, '0')}`, s.target_text, s.known_text, { seed: s.seed_number });
  for (const l of s.legos || []) { add('lego', l.lego_id, l.target_text, l.known_text, { seed: s.seed_number, is_new: l.is_new });
    for (const c of l.components || []) add('component', `${l.lego_id}/c`, c.target, c.known, { seed: s.seed_number });
    for (const p of l.basket_phrases || []) add(p.phrase_role, p.id.split(':')[1], p.target_text, p.known_text, { seed: s.seed_number, lego: l.lego_id }); } }
const recs = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f))));
const BELTS = ['White', 'Yellow', 'Orange', 'Green', 'Blue', 'Purple', 'Brown', 'Black'];
const per = Object.fromEntries(BELTS.map((b) => [b, { drafts: 0, exact: 0, near: 0, internal: 0, dal: 0 }]));
const findings = []; const seenD = new Map();
recs.sort((a, b) => a.seed - b.seed || a.lego_id.localeCompare(b.lego_id));
for (const r of recs) (r.drafts || []).forEach((dr, i) => {
  const B = per[r.belt]; B.drafts++;
  const e = ex.get(exact(dr.target)) || [], n = (nr.get(near(dr.target)) || []).filter((x) => !e.includes(x));
  const f = { belt: r.belt, lego_id: r.lego_id, role: dr.role, target: dr.target, known: dr.known, exact: e, near: n, internal: null, dal: tokens(dr.target).includes('dal') };
  if (e.length) B.exact++; else if (n.length) B.near++;
  const k = near(dr.target); if (seenD.has(k)) { f.internal = seenD.get(k); B.internal++; } else seenD.set(k, `${r.lego_id} ${dr.target}`);
  if (f.dal) B.dal++;
  findings.push(f);
});
const dalRows = rows.filter((r) => tokens(r.target).includes('dal'));
fs.writeFileSync(outP, JSON.stringify({ per, findings, dalRows }, null, 1));
console.table(per); console.log('dal rows in course:', dalRows.length);
