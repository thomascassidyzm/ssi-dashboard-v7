#!/usr/bin/env node
// cs #237: copy the #206 North drafts to ops/cs237/drafts/nv2 and take out every draft that is not genuinely new:
//  - same Welsh as an existing course row (exact or near, dups.cjs) -> a MOVE when the row is a recorded basket
//    phrase under a LATER-or-same-seed LEGO whose role count stays at minimum after the move (#179's rule);
//    otherwise dropped (slot reopens for a new draft)
//  - repeats another draft (first kept), or uses 'dal' -> dropped
// Each record keeps what was taken out in `cs237_removed` (reason), so the review page can show replacements.
// usage: node replan.cjs <nv2-seeds.json> <dups.json>
const fs = require('fs'), path = require('path');
const { near } = require('./norm.cjs');
const [seedsP, dupsP] = process.argv.slice(2);
const SRC = path.join(__dirname, '../cs206/drafts/nv2'), OUT = path.join(__dirname, 'drafts/nv2');
fs.mkdirSync(OUT, { recursive: true });
const d = JSON.parse(fs.readFileSync(seedsP, 'utf8')); const lego = new Map(); const phrase = new Map();
for (const s of d.seeds) for (const l of s.legos || []) { lego.set(l.lego_id, { ...l, seed_number: s.seed_number }); for (const p of l.basket_phrases || []) phrase.set(p.id.split(':')[1], { p, l }); }
const cnt = (l, r) => l.basket_phrases.filter((p) => p.phrase_role === r).length;
const drawn = new Map(), taken = new Set();
const dups = JSON.parse(fs.readFileSync(dupsP, 'utf8'));
const fBy = new Map(dups.findings.map((f) => [`${f.lego_id}|${f.target}`, f]));
const recs = fs.readdirSync(SRC).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(SRC, f))))
  .sort((a, b) => a.seed - b.seed || a.lego_id.localeCompare(b.lego_id));
// moves already on the records draw from donors too
for (const r of recs) for (const m of r.moves || []) { const pid = String(m.from).split(':').pop(); taken.add(pid); const x = phrase.get(pid); if (x) { const k = `${x.l.lego_id}|${x.p.phrase_role}`; drawn.set(k, (drawn.get(k) || 0) + 1); } }
const seen = new Set(); const sum = { moved: 0, dropped: 0 };
for (const r of recs) {
  r.moves = (r.moves || []).map((m) => ({ role: 'use', ...m })); r.cs237_removed = [];
  const keep = [];
  for (const dr of r.drafts || []) {
    const f = fBy.get(`${r.lego_id}|${dr.target}`), hit = [...(f?.exact || []), ...(f?.near || [])];
    let why = null, move = null;
    if (f?.dal) why = "uses 'dal'";
    else if (hit.length) {
      why = `already in the course: ${hit.map((h) => `${h.kind} ${h.id} "${h.target}"`).join('; ')}`;
      for (const h of hit) { if (!['build', 'use'].includes(h.kind) || taken.has(h.id)) continue; const x = phrase.get(h.id); if (!x) continue;
        const y = x.l, role = x.p.phrase_role, k = `${y.lego_id}|${role}`;
        if (y.lego_id === r.lego_id || y.seed_number < r.seed) continue;
        if (!(x.p.known_audio_id && x.p.target1_audio_id && x.p.target2_audio_id)) continue;
        if (cnt(y, role) - (drawn.get(k) || 0) - 1 < (role === 'build' ? 3 : 5)) continue;
        move = { from: `cym_nv2_for_eng:${h.id}`, target: x.p.target_text, known: x.p.known_text, role: dr.role, from_role: role, cs237: 'was a duplicate draft' };
        taken.add(h.id); drawn.set(k, (drawn.get(k) || 0) + 1); break; }
    } else if (seen.has(near(dr.target))) why = 'repeats another draft';
    if (why) { r.cs237_removed.push({ ...dr, why, moved: !!move }); if (move) { r.moves.push(move); sum.moved++; } else sum.dropped++; continue; }
    seen.add(near(dr.target)); keep.push(dr);
  }
  r.drafts = keep; if (r.cs237_removed.length) delete r.exhausted;
  fs.writeFileSync(path.join(OUT, `${r.lego_id}.json`), JSON.stringify(r, null, 1) + '\n');
}
console.log(sum);
