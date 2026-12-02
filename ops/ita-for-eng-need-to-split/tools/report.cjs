#!/usr/bin/env node
'use strict';
// cs #498: OFFLINE. ZUT probe of the proposed English against the whole course dump, person x form x row-type counts,
// downstream (seed edits, LEGOs, intros, audio slots) and a character estimate. Reads files only.
// usage: node report.cjs <dump.json> <plan/rows.json> <out-dir>
const fs = require('fs');
const path = require('path');
const [dumpPath, rowsPath, outDir] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(dumpPath, 'utf8'));
const rows = JSON.parse(fs.readFileSync(rowsPath, 'utf8'));
const norm = (s) => (s || '').toLowerCase().replace(/[.,!?;:"]/g, '').replace(/[’]/g, "'").replace(/\s+/g, ' ').trim();
const changeById = new Map(rows.filter((r) => r.action === 'change').map((r) => [r.id, r]));
// every promptable row: seeds, LEGOs, phrases (components included)
const all = [
  ...d.seeds.map((s) => ({ id: `seed${s.seed_number}`, type: 'seed', seed: s.seed_number, k: s.known_text, t: s.target_text })),
  ...d.legos.map((l) => ({ id: l.lego_id, type: 'lego', seed: l.seed_number, k: l.known_text, t: l.target_text })),
  ...d.phrases.map((p) => ({ id: p.target_phrase_id || p.id, type: p.phrase_role, seed: p.seed_number, k: p.known_text, t: p.target_text })),
];
function clashes(useNew) {
  const m = new Map();
  for (const r of all) { const c = useNew && changeById.get(r.id); const k = norm(c ? c.known_new : r.k); if (!m.has(k)) m.set(k, new Map()); const tm = m.get(k); const t = norm(r.t); if (!tm.has(t)) tm.set(t, []); tm.get(t).push(r.id); }
  return m;
}
const before = clashes(false), after = clashes(true);
const touched = new Set(); for (const r of changeById.values()) { touched.add(norm(r.known_old)); touched.add(norm(r.known_new)); }
const report = { newClashes: [], removedClashes: [] };
for (const k of touched) {
  const a = after.get(k), b = before.get(k);
  const multiA = a && a.size > 1, multiB = b && b.size > 1;
  if (multiA) report.newClashes.push({ known: k, targets: Object.fromEntries([...a].map(([t, ids]) => [t, ids])), wasAlready: !!multiB });
  if (multiB && !multiA) report.removedClashes.push({ known: k, targets: Object.fromEntries([...b].map(([t, ids]) => [t, ids])) });
}
// person x form x type table over the in-scope rows
const PERSON = (en) => {
  const e = ' ' + en.toLowerCase() + ' ';
  const m = e.match(/\b(i|we|you|he|she|it|they)\b(?:\s+(?:just|really|definitely|still|only|all|'ll|will|would|don't|doesn't|didn't|do|does|did))*\s+(?:need|needs|needed|have|has|had|must)\b/) || e.match(/\b(?:do|does|did|don't|doesn't|didn't)\s+(i|we|you|he|she|it|they)\s+(?:need|have)\b/);
  if (m) return m[1] === 'i' ? 'I' : m[1] === 'it' ? 'he/she/it' : (m[1] === 'he' || m[1] === 'she') ? 'he/she' : m[1];
  if (/\b(needs|has to)\b/.test(e)) return 'he/she (noun subject)';
  return '(no subject in the English)';
};
const FORM = (en) => {
  const e = en.toLowerCase(); const neg = /\b(don't|doesn't|didn't|not|never)\b[^,]*\b(need|have|has|had)\b/.test(e); const q = /\?\s*$/.test(en) || /^(do|does|did)\b/.test(e) || /\b(do|does|did) (i|we|you|he|she|they) (need|have)\b/.test(e);
  const past = /\b(needed|had to|didn't need|did (i|we|you|he|she|they) (need|have))\b/.test(e); const fut = /\b('ll|will) (need|have)\b/.test(e);
  return `${past ? 'past' : fut ? 'future' : 'present'}${neg ? ' negative' : ''}${q ? ' question' : ''}`;
};
const tbl = {}; const typeOf = (t) => (t === 'build' || t === 'use' || t === 'component' || t === 'seed' || t === 'lego' || t === 'intro' ? t : 'other');
for (const r of rows) {
  if (!['need/dovere', 'need/bisogno', 'have/bisogno', 'need/both', 'intro need/dovere'].includes(r.cls) && !(r.cls === 'intro unresolved' && r.action === 'change')) continue;
  const it = r.cls.includes('bisogno') && !r.cls.includes('dovere') ? 'bisogno di' : r.cls === 'need/both' ? (r.action === 'change' ? 'dovere (+bisogno in same row)' : 'bisogno (+dovere=should)') : 'dovere';
  const en = r.type === 'intro' ? ((r.known_old.match(/'([^']*need[^']*)'/i) || [])[1] || r.known_old) : r.known_old;
  const key = [r.cls.startsWith('have') ? 'have to → ' + it : 'need → ' + it, PERSON(en), FORM(en)].join(' | ');
  tbl[key] = tbl[key] || { seed: 0, lego: 0, component: 0, build: 0, use: 0, intro: 0, other: 0, action: r.action };
  tbl[key][typeOf(r.type)]++;
}
// downstream and characters
const ch = [...changeById.values()];
const seedEdits = ch.filter((r) => r.type === 'seed').map((r) => r.seed);
const legoEdits = ch.filter((r) => r.type === 'lego').map((r) => r.id);
const legoById = new Map(d.legos.map((l) => [l.lego_id, l]));
const introByLego = new Map(d.intros.map((c) => [c.lego_id, c]));
const strip = (s) => (s || '').replace(/<[^>]+>/g, '').trim();
let chars = { phrases: 0, legos: 0, seeds: 0, intros: 0 }; let slots = { phrases: 0, legos: 0, seeds: 0, intros: 0 };
for (const r of ch) {
  const n = strip(r.known_new).length;
  if (r.type === 'seed') { chars.seeds += n; slots.seeds++; } else if (r.type === 'lego') { chars.legos += n; slots.legos++; } else if (r.type === 'intro') { chars.intros += n; slots.intros++; } else { chars.phrases += n; slots.phrases++; }
}
// LEGOs re-glossed whose intro was not already counted (intro text contains the gloss -> must be re-recorded too)
const introsMissing = legoEdits.filter((id) => introByLego.has(id) && !changeById.has(`intro:${id}`));
const approval = d.seeds.filter((s) => seedEdits.includes(s.seed_number)).map((s) => ({ seed: s.seed_number }));
const out = { counts: tbl, zut: report, downstream: { seedEdits, legoEdits, introsMissing, changedRows: ch.length }, chars, slots, totalChars: Object.values(chars).reduce((a, b) => a + b, 0) };
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, counts: undefined, zut: { newClashes: report.newClashes.length, preExistingStill: report.newClashes.filter((c) => c.wasAlready).length, removed: report.removedClashes.length } }, null, 1));
