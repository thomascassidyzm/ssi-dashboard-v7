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

// BEFORE ANYTHING IS RECORDED (Tom's Watson 2026-12-29: "make your recorder refuse to record or save any split where the two
// languages do not have the same pieces in the same order, or a piece has no clear partner"). Two checks on a plan's turn,
// pieces [[target, known, why?]]:
//   by machine: every piece has words on both sides;
//   by an independent reader: a machine cannot tell that piece 2 of one side means piece 3 of the other, so someone who did
//   not write the cut must have passed exactly these pieces, in exactly this order. Their verdict is kept against the
//   sha of the pieces (ops/pod-drill/small-pieces-read/<course>.json, written by read-record.cjs), so changing, swapping or
//   adding one piece afterwards makes the turn unread again.
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const flat = (t) => String(t || '').replace(/\s+/g, '');
const piecesSha = (pieces) => crypto.createHash('sha256').update(JSON.stringify(pieces.map((p) => [flat(p[0]), flat(p[1])]))).digest('hex').slice(0, 16);
const PASSES = ['ok', 'wording', 'approved']; // approved: Tom heard the twelve pilot turns and said yes. // wording: right cuts of two sentences that are themselves worded a little differently
const READ_DIR = path.join(require('./paths.cjs').DATA, 'small-pieces-read');
const readOf = (course) => { const f = path.join(READ_DIR, `${course}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).turns || {} : {}; };

/** Why this plan turn may not be recorded or wired; [] when it may. */
function planFaults(id, pieces, read) {
  const n = [0, 1].map((side) => pieces.filter((p) => letters(p[side])).length);
  if (n[0] !== n[1]) return [`${id}: ${n[0]} pieces with target words, ${n[1]} with known words: a piece has no partner`];
  if (n[0] !== pieces.length) return [`${id}: a piece with no words`];
  const seen = (read[id] || []).filter((r) => r.sha === piecesSha(pieces)), last = seen[seen.length - 1];
  if (!last) return [`${id}: no independent reader has passed these pieces in this order`];
  return PASSES.includes(last.verdict) ? [] : [`${id}: the independent reader found a mismatch: ${last.note || last.verdict}`]; // the latest reading stands; every reading stays on file
}
module.exports = { turnFaults, splitFaults, planFaults, piecesSha, readOf, READ_DIR };
