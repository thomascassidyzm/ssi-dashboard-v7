#!/usr/bin/env node
// cs #237 (Aran 16 Dec, REPORT ONLY): South (cym_sv2_for_eng) duplicate check, no DB, no writes beyond out.json.
//  A) rows ADDED by the #209 applies (ops/209-sv2-*/apply.result.json, phrase.insert without metadata.moved_from)
//     vs every other row in the seeds export (export 09:56 is after the 09:28-ish applies, so the added rows are in it
//     — matched rows with the same id are ignored).
//  B) pending South drafts (ops/cs197/drafts/sv2 from cs/205) for belts not yet applied.
// usage: node sv2-dups.cjs <sv2-seeds.json> <drafts dir> <out.json>
const fs = require('fs'), path = require('path');
const { exact, near, tokens } = require('./norm.cjs');
const [seedsP, dir, outP] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(seedsP, 'utf8'));
const ex = new Map(), nr = new Map();
const add = (kind, id, t, k, extra = {}) => { if (!t) return; const r = { kind, id, target: t, known: k, ...extra };
  for (const [m, key] of [[ex, exact(t)], [nr, near(t)]]) { if (!m.has(key)) m.set(key, []); m.get(key).push(r); } };
for (const s of d.seeds) { add('seed', `S${String(s.seed_number).padStart(4, '0')}`, s.target_text, s.known_text);
  for (const l of s.legos || []) { add('lego', l.lego_id, l.target_text, l.known_text);
    for (const c of l.components || []) add('component', `${l.lego_id}/c`, c.target, c.known);
    for (const p of l.basket_phrases || []) add(p.phrase_role, p.id.split(':')[1], p.target_text, p.known_text); } }
const look = (t, selfId) => { const e = (ex.get(exact(t)) || []).filter((x) => x.id !== selfId);
  const n = (nr.get(near(t)) || []).filter((x) => x.id !== selfId && !e.includes(x)); return { e, n }; };
const brief = (xs) => xs.map((x) => `${x.kind} ${x.id} "${x.target}"`);
const BELT = (s) => s <= 7 ? 'White' : s <= 19 ? 'Yellow' : s <= 39 ? 'Orange' : s <= 79 ? 'Green' : s <= 149 ? 'Blue' : s <= 279 ? 'Purple' : s <= 399 ? 'Brown' : 'Black';
// A) applied
const applied = { per: {}, rows: [] };
for (const b of ['white', 'yellow', 'orange']) {
  const base = path.join(__dirname, `../209-sv2-${b}`), res = JSON.parse(fs.readFileSync(path.join(base, 'apply.result.json')));
  const ev = JSON.parse(fs.readFileSync(path.join(base, 'cym_sv2_for_eng.undo.json'))).event_id;
  const P = applied.per[b] = { event: ev.slice(0, 8), inserted: 0, moved: 0, new: 0, exact: 0, near: 0, dal: 0 };
  for (const o of res.ops || []) { if (o.op !== 'phrase.insert') continue; P.inserted++;
    if (o.row.metadata && o.row.metadata.moved_from) { P.moved++; continue; } P.new++;
    const id = o.row.id.split(':')[1], { e, n } = look(o.row.target_text, id), dal = tokens(o.row.target_text).includes('dal');
    if (e.length) P.exact++; else if (n.length) P.near++; if (dal) P.dal++;
    if (e.length || n.length || dal) applied.rows.push({ event: P.event, id, role: o.row.phrase_role, target: o.row.target_text, known: o.row.known_text, exact: brief(e), near: brief(n), dal }); } }
// B) pending drafts
const pending = { per: {}, rows: [] }, seenD = new Map();
const recs = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f))))
  .filter((r) => !['White', 'Yellow', 'Orange'].includes(r.belt)).sort((a, b) => a.seed - b.seed || a.lego_id.localeCompare(b.lego_id));
for (const r of recs) { const b = r.belt || BELT(r.seed), P = pending.per[b] = pending.per[b] || { drafts: 0, exact: 0, near: 0, internal: 0, dal: 0 };
  let nb = 0, nu = 0;
  for (const dr of r.drafts || []) { P.drafts++; const id = `${r.lego_id}${dr.role === 'build' ? 'B' + ++nb : 'U' + ++nu}`;
    const { e, n } = look(dr.target, null), k = near(dr.target), internal = seenD.get(k) || null, dal = tokens(dr.target).includes('dal');
    if (!internal) seenD.set(k, `${id} "${dr.target}"`);
    if (e.length) P.exact++; else if (n.length) P.near++; if (internal) P.internal++; if (dal) P.dal++;
    if (e.length || n.length || internal || dal) pending.rows.push({ belt: b, id, target: dr.target, known: dr.known, exact: brief(e), near: brief(n), internal, dal }); } }
fs.writeFileSync(outP, JSON.stringify({ applied, pending }, null, 1));
console.table(applied.per); console.table(pending.per);
