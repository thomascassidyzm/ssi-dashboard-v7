#!/usr/bin/env node
// cs #197: build the review doc (markdown) for Deborah from the draft checkpoints. Reads only
// ops/cs197/drafts/sv2/*.json (no DB). usage: node review-doc.cjs "<title>" Belt [Belt...] > out.md
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, 'drafts/sv2');
const [title, ...belts] = process.argv.slice(2);
const recs = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f))))
  .filter((r) => belts.includes(r.belt)).sort((a, b) => a.lego_id.localeCompare(b.lego_id));
const esc = (s) => String(s).replace(/\|/g, '\\|');
let out = [`# ${title}`, '',
  'Drafts only: nothing here is in the course yet. Each LEGO gets at least 3 build and 5 use phrases.',
  '“Reuse” means an existing phrase from another LEGO that this LEGO would also count (taken only where the donor stays at its minimum). “New” means a phrase I wrote, checked against what is taught up to that seed (seed-number order).',
  '“From North” names the North v2 phrase it was adapted from. ✔ in “EN clip” means the English already has a recording.', ''];
let n = 0, tot = { moves: 0, drafts: 0, north: 0, gaps: [] };
for (const b of belts) {
  const rs = recs.filter((r) => r.belt === b);
  out.push(`## ${b} belt (${rs.length} LEGOs)`, '');
  for (const r of rs) {
    out.push(`### ${r.lego_id} — ${esc(r.target)} / ${esc(r.known)}`, `Already has ${r.build} build + ${r.use} use (seed ${r.seed}).`, '',
      '| # | Welsh | English | Role | Kind | From North | EN clip |', '|---|---|---|---|---|---|---|');
    for (const m of r.moves || []) { n++; tot.moves++; out.push(`| ${n} | ${esc(m.target)} | ${esc(m.known)} | use | reuse (from ${m.from}) | | |`); }
    for (const d of r.drafts || []) { n++; tot.drafts++; if (d.adapted_from_north) tot.north++;
      const nf = d.adapted_from_north ? `${d.adapted_from_north.id}: ${esc(d.adapted_from_north.target)}` : '';
      out.push(`| ${n} | ${esc(d.target)} | ${esc(d.known)} | ${d.role} | new | ${nf} | ${d.english_has_clip ? '✔' : ''} |`); }
    const uf = r.unfilled || {};
    if (r.exhausted || uf.build || uf.use) { const g = `${r.lego_id}: still short ${uf.build || 0} build / ${uf.use || 0} use${r.exhausted ? ' — ' + r.exhausted : ''}`; tot.gaps.push(g); out.push('', `**Gap:** ${esc(g)}`); }
    out.push('');
  }
}
out.splice(6, 0, `**Totals:** ${n} items — ${tot.moves} reused, ${tot.drafts} new (${tot.north} adapted from North). ${tot.gaps.length} LEGOs still short.`, '');
if (tot.gaps.length) out.push('## Still short', '', ...tot.gaps.map((g) => `- ${esc(g)}`), '');
process.stdout.write(out.join('\n'));
