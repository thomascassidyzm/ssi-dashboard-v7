#!/usr/bin/env node
// cs #245: page-item ids of the PENDING South drafts (Green–Black, cs/205 ops/cs197/drafts/sv2) that duplicate the live
// course (after event d252fedd), the #245 refill drafts, or an earlier pending draft — so applying Deborah's marks skips
// them. Ids follow ops/cs197/review-page.cjs (<LEGO>M<n> moves, never flagged; <LEGO>B<n>/U<n> drafts). No writes but out.
// usage: node pending-dups.cjs <sv2.json> <cs197 drafts dir> <out.json>
const fs = require('fs'), path = require('path');
const NORM = require('./norm.cjs');
const [sP, dir, outP] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(sP, 'utf8'));
const ex = new Map(), nr = new Map();
const add = (t, id) => { if (!t) return; if (!ex.has(NORM.exact(t))) ex.set(NORM.exact(t), id); if (!nr.has(NORM.near(t))) nr.set(NORM.near(t), id); };
for (const s of d.seeds) { add(s.target_text, `seed S${String(s.seed_number).padStart(4, '0')}`); for (const l of s.legos || []) { add(l.target_text, `lego ${l.lego_id}`);
  for (const c of l.components || []) add(c.target, `component ${l.lego_id}`); for (const p of l.basket_phrases || []) add(p.target_text, `${p.phrase_role} ${p.id.split(':')[1]}`); } }
for (const r of require('./drafts.checked.json').legos) for (const x of r.drafts) add(x.target, `#245 refill draft ${r.lego_id}`);
const recs = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
  .filter((r) => !['White', 'Yellow', 'Orange'].includes(r.belt)).sort((a, b) => a.lego_id.localeCompare(b.lego_id));
const out = { generated: new Date().toISOString(), basis: 'live cym_sv2_for_eng seeds export after event d252fedd + cs/205 drafts', skip: [], byBelt: {}, items: [], dal_info: [] };
const mine = new Map();
for (const r of recs) {
  let nb = 0, nu = 0;
  for (const x of r.drafts || []) {
    const b = x.role === 'build', id = `${r.lego_id}${b ? 'B' : 'U'}${b ? ++nb : ++nu}`;
    const why = ex.get(NORM.exact(x.target)) ? `exact: ${ex.get(NORM.exact(x.target))}` : nr.get(NORM.near(x.target)) ? `near: ${nr.get(NORM.near(x.target))}` : mine.get(NORM.near(x.target)) ? `internal: ${mine.get(NORM.near(x.target))}` : null;
    if (NORM.tokens(x.target).some((w) => w === 'dal' || w === 'ddal')) out.dal_info.push(id);
    if (why) { out.skip.push(id); out.items.push({ id, belt: r.belt, text: `${x.target} / ${x.known}`, why }); out.byBelt[r.belt] = (out.byBelt[r.belt] || 0) + 1; }
    else mine.set(NORM.near(x.target), id);
  }
}
fs.mkdirSync(path.dirname(outP), { recursive: true });
fs.writeFileSync(outP, JSON.stringify(out, null, 1));
console.log(out.skip.length, out.byBelt, 'dal(info only):', out.dal_info.length);
