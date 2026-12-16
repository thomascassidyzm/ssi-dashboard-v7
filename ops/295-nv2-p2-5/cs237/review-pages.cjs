// cs #237: fewest North v2 review pages (<=500 items, split on belt boundaries) from ops/cs237/drafts/nv2 (no DB).
// Page 1 opens with "White (replacements)": only White drafts/moves not on the published White page (#206 drafts).
// usage: node review-pages.cjs <outdir>  → writes page-N.json bodies; ACCEPT = keep the phrase / keep the move.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, 'drafts/nv2'), old = path.join(__dirname, '../cs206/drafts/nv2'), out = process.argv[2];
const BELTS = ['White', 'Yellow', 'Orange', 'Green', 'Blue', 'Purple', 'Brown', 'Black'], MAX = 500;
const NOTE = 'Unmarked items count as accepted when you submit';
const recs = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f))))
  .sort((a, b) => a.lego_id.localeCompare(b.lego_id));
const oldKeys = (id) => { const p = path.join(old, id + '.json'); if (!fs.existsSync(p)) return new Set();
  const r = JSON.parse(fs.readFileSync(p)); return new Set([...(r.drafts || []), ...(r.moves || [])].map((d) => d.target)); };
function itemsOf(r, label, onlyNew) {
  const head = `${label} · ${r.lego_id} ${r.target} / ${r.known}`, seen = onlyNew ? oldKeys(r.lego_id) : null, items = [];
  (r.moves || []).forEach((m, i) => { if (!seen || !seen.has(m.target)) items.push({ id: `${r.lego_id}M${i + 1}`,
    source: `${head} · move (from ${m.from})`, proposed: `${m.target} / ${m.known}` }); });
  let nb = 0, nu = 0;
  for (const d of r.drafts || []) { const b = d.role === 'build', n = b ? ++nb : ++nu;
    if (seen && seen.has(d.target)) continue;
    items.push({ id: `${r.lego_id}${b ? 'B' : 'U'}${n}`, source: `${head} · ${b ? 'build' : 'use'}${d.adapted_from_south ? ' · ADAPTED FROM SOUTH' : ''}`,
      proposed: `${d.target} / ${d.known}` }); }
  return items;
}
const groups = BELTS.map((b) => ({ label: b === 'White' ? 'White (replacements)' : b,
  items: recs.filter((r) => r.belt === b).flatMap((r) => itemsOf(r, b === 'White' ? 'White (replacements)' : b, b === 'White')) }))
  .filter((g) => g.items.length);
// a belt over MAX is split into near-equal chunks; then whole groups are packed in order
const parts = groups.flatMap((g) => { const k = Math.ceil(g.items.length / MAX), sz = Math.ceil(g.items.length / k);
  return Array.from({ length: k }, (_, i) => ({ label: k > 1 ? `${g.label} ${i + 1}/${k}` : g.label, items: g.items.slice(i * sz, (i + 1) * sz) })); });
const pages = [];
for (const p of parts) { const last = pages[pages.length - 1];
  if (last && last.n + p.items.length <= MAX) { last.labels.push(p.label); last.items.push(...p.items); last.n += p.items.length; }
  else pages.push({ labels: [p.label], items: [...p.items], n: p.items.length }); }
fs.mkdirSync(out, { recursive: true });
pages.forEach((p, i) => { fs.writeFileSync(path.join(out, `page-${i + 1}.json`), JSON.stringify({
  title: `North v2 drafts ${i + 1}/${pages.length}: ${p.labels.join(', ')} — ${NOTE}`, items: p.items,
  parent: 'cec64d8a-b26d-4dcf-87d3-306c5723a32c' }));
  console.log(`page ${i + 1}: ${p.n} items · ${p.labels.join(', ')}`); });
