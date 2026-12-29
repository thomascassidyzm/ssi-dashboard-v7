// THE SPLITS MATCH IN BOTH LANGUAGES, OR THE FILE IS NOT WRITTEN (Tom 2026-12-29: "The splits MUST MUST MUST match in both
// languages", cs #963). The app plays a turn whole when its pieces do not match (piecesMatchBothSides in its
// podDrillPieces.ts); this is the same rule at the builder, so such a turn never reaches the app's data at all.
// A piece is [target, known, targetClip, knownClip, targetSpan?, knownSpan?, { lineKnown }?]. In a turn of two or more pieces:
//   every piece has its own words and its own clip on BOTH sides, never the whole line's English standing in for a piece;
//   two pieces never play the same stretch of the same clip, unless they are the same words said twice.
const letters = (t) => String(t || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
const badSpan = (s) => s != null && !(Array.isArray(s) && Number.isFinite(s[0]) && Number.isFinite(s[1]) && s[0] < s[1]);
const overlap = (a, b) => !a || !b || (a[0] < b[1] && b[0] < a[1]);

/** What is wrong with one turn's pieces, in words; [] when they match. */
function turnFaults(pieces) {
  if (pieces.length < 2) return [];
  const out = [];
  pieces.forEach((p, i) => {
    if (!letters(p[0])) out.push(`piece ${i}: no target words`);
    if (!letters(p[1])) out.push(`piece ${i}: no known words`);
    if (!p[2]) out.push(`piece ${i}: no target clip`);
    if (!p[3]) out.push(`piece ${i}: no known clip`);
    if (p[6] && p[6].lineKnown) out.push(`piece ${i}: its known side is the whole line`);
    for (const [side, clip, span] of [['target', 2, 4], ['known', 3, 5]]) {
      if (badSpan(p[span])) out.push(`piece ${i}: ${side} span is not a stretch of time`);
      pieces.slice(0, i).forEach((q, j) => {
        const same = letters(q[0]) === letters(p[0]) && letters(q[1]) === letters(p[1]);
        if (p[clip] && q[clip] === p[clip] && !same && overlap(p[span], q[span])) out.push(`pieces ${j} and ${i}: different pieces over the same ${side} sound`);
      });
    }
  });
  return out;
}

/** Every fault in a course's turns, one line each. */
const splitFaults = (course, turns) => Object.entries(turns).flatMap(([id, ps]) => turnFaults(ps).map((f) => `${course} ${id} ${f}`));
module.exports = { turnFaults, splitFaults };
