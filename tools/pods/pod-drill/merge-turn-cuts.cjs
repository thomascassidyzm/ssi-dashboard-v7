#!/usr/bin/env node
// Replace the span pieces of the turns named in a cuts file, and nothing else, in ops/pod-drill/spans/<course>.json (job #963).
//   node tools/pods/pod-drill/merge-turn-cuts.cjs <course> <cuts.json>
// cuts.json: { "<row id>": [[target, known, targetClip, knownClip, targetSpan, knownSpan, {kFor}], ...] }
// human-take-pieces.cjs --write replaces a whole pod; this is the door for a handful of turns whose take was revised or
// that were never cut. A turn re-cut on the line's own English clip no longer has a piece clip to recast, so its entries
// leave spans/known-voice.json with it (wire-staging.cjs refuses the run otherwise). Refuses a span that runs backwards.
const fs = require('fs'), path = require('path');
const [course, file] = process.argv.slice(2);
if (!course || !file) { console.error('usage: merge-turn-cuts.cjs <course> <cuts.json>'); process.exit(2); }
const SPANS = path.join(__dirname, '../../../ops/pod-drill/spans');
const { piecesJson } = require('./pieces/pieces-format.cjs');
const cuts = JSON.parse(fs.readFileSync(file, 'utf8'));
const f = path.join(SPANS, `${course}.json`), { turns, ...head } = JSON.parse(fs.readFileSync(f, 'utf8'));
// A side with no span is a clip of its own: it stays exactly as the file already holds it (cs #876).
const ownClip = (id, i, side, p) => { const was = (turns[id] || [])[i]; return !p[side] && !!was && !was[side] && was[side - 2] === p[side - 2] && was[side - 4] === p[side - 4]; };
for (const [id, ps] of Object.entries(cuts)) {
  if (!id.startsWith(`${course}:`) || ps.length < 2) throw new Error(`${id}: not a split turn of ${course}`);
  for (const side of [4, 5]) ps.forEach((p, i) => {
    if (ps.length === (turns[id] || []).length && ownClip(id, i, side, p)) return;
    if (!p[side] || p[side][0] >= p[side][1] || (i && ps[i - 1][side] && p[side][0] < ps[i - 1][side][0])) throw new Error(`${id} piece ${i}: bad span ${p[side]}`);
  });
}
const merged = Object.fromEntries(Object.entries({ ...turns, ...cuts }).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
fs.writeFileSync(f, piecesJson(head, merged));
const kv = path.join(SPANS, 'known-voice.json'), voice = JSON.parse(fs.readFileSync(kv, 'utf8'));
const kept = voice.pieces.filter((e) => !(cuts[e.turn] && cuts[e.turn].every((p) => p[5])));
const dropped = voice.pieces.length - kept.length;
if (dropped) fs.writeFileSync(kv, JSON.stringify({ ...voice, pieces: kept }, null, 1) + '\n');
console.log(`${course}: ${Object.keys(cuts).length} turns written, ${Object.keys(merged).length} in the file, ${dropped} recast entries retired`);
