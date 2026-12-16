// cs #206: tap-to-mark review page body for one NORTH (nv2) belt from drafts/nv2/*.json (no DB).
// usage: node review-page.cjs <Belt> > body.json   (ACCEPT = keep the phrase / keep the move)
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, 'drafts/nv2'), belt = process.argv[2];
const recs = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f))))
  .filter((r) => r.belt === belt && (!process.env.SEEDS || (r.seed >= +process.env.SEEDS.split("-")[0] && r.seed <= +process.env.SEEDS.split("-")[1]))).sort((a, b) => a.lego_id.localeCompare(b.lego_id));
const items = [];
for (const r of recs) {
  const head = `${r.lego_id} ${r.target} / ${r.known}`;
  (r.moves || []).forEach((m, i) => items.push({ id: `${r.lego_id}M${i + 1}`,
    source: `${head} · move (from ${m.from})`, proposed: `${m.target} / ${m.known}` }));
  let nb = 0, nu = 0;
  for (const d of r.drafts || []) {
    const b = d.role === 'build', n = b ? ++nb : ++nu;
    items.push({ id: `${r.lego_id}${b ? 'B' : 'U'}${n}`,
      source: `${head} · ${b ? 'build' : 'use'}${d.adapted_from_south ? " · ADAPTED FROM SOUTH" : ""}`,
      proposed: `${d.target} / ${d.known}` });
  }
}
process.stdout.write(JSON.stringify({ title: `North v2 ${belt}${process.argv[3] ? " " + process.argv[3] : ""} drafts`, items }));
