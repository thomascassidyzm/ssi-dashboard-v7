#!/usr/bin/env node
// review-items-scene2.cjs: scene2-proposed.json -> review-page items (POST /api/review-page), ACCEPT = KEEP.
// Order (Aran's page): read-me with the counts, the gloss calls for him to word, the new pieces with their intros,
// the builds, then every scene 1 revisit as one compact item, then pod-text notes.
// The count is the booth's own: health-card.cjs sceneLinesOf (every piece, chain step and build; revisit builds
// skipped; identical spoken words folded, LEGO = sentence), scene 2 minus what scene 1 already asks for.
//   node review-items-scene2.cjs [out.json]
"use strict";
const fs = require("fs");
const path = require("path");
const here = (f) => path.join(__dirname, f);
const { sceneLinesOf } = require("../../../services/voice-engine/health-card.cjs");
const s1 = JSON.parse(fs.readFileSync(here("scene1-approved.json"), "utf8"));
const s2 = JSON.parse(fs.readFileSync(here("scene2-proposed.json"), "utf8"));

const welshOf = (p) => p.introCy || p.cy;
const r1 = sceneLinesOf(s1), r2 = sceneLinesOf(s2);
const k1 = new Set(r1.welsh.map((r) => r.key)), i1 = new Set(r1.intros.map((r) => r.key));
const count = {
  scene1Welsh: r1.welsh.length, scene2Welsh: r2.welsh.length,
  scene2New: r2.welsh.filter((r) => !k1.has(r.key)).length, scene2InScene1: r2.welsh.filter((r) => k1.has(r.key)).length,
  scene2NewIntros: r2.intros.filter((r) => !i1.has(r.key)).length,
};
const all = s2.sentences.flatMap((s) => s.builds.map((b) => ({ s, b })));
const builds = all.filter(({ b }) => !b.duplicateOf);
const pieces = builds.flatMap(({ b }) => b.pieces.map((p) => ({ b, p })));
const newPieces = [], seenNew = new Set();
for (const x of pieces) if (!x.p.revisitOf && !seenNew.has(`${x.p.en}|${welshOf(x.p)}`)) { seenNew.add(`${x.p.en}|${welshOf(x.p)}`); newPieces.push(x); }
const revisits = new Map();
for (const { b, p } of pieces) if (p.revisitOf) { const k = `${welshOf(p)} = ${p.en}`; (revisits.get(k) || revisits.set(k, { of: p.revisitOf, in: [] }).get(k)).in.push(b.id); }

const items = [];
items.push({
  id: "readme",
  source: `Health scene 2 (North), Nurse Siân's 9 lines, cut into pieces the same way as scene 1.\n\nFOR THE RECORDING ESTIMATE: scene 2 needs ${count.scene2Welsh} unique Welsh recordings, of which ${count.scene2New} are NEW and ${count.scene2InScene1} are already on scene 1's list; plus ${count.scene2NewIntros} new English intros for your card. (Scene 1, counted the same way: ${count.scene1Welsh} Welsh.) Counted as the booth counts: every piece, chain step and build, word-for-word repeat builds skipped, identical words folded into one recording.\n\n${builds.length} builds (+${all.length - builds.length} repeat builds that become revisits), ${newPieces.length} new pieces, ${revisits.size} scene 1 pieces revisited (never re-introduced).\n\nWritten against the pod text live today, BEFORE the recast lands: the nurse is still 'Siân' in it. Only the 'Siân dw i' piece changes to 'Rhys dw i'; the patient's name is left out of every build.`,
  proposed: "ONE WORD APPROVES THE LOT: reply 'Y' (or 'all OK') in chat and every item below is kept as proposed. You never need to tap each item. Only mark an item you want changed (own wording), or reject one to have it proposed again. Accept = keep.",
});
for (const { b, p } of pieces) {
  const gc = p.glossCall; if (!gc || items.some((i) => i.id === "gloss-" + welshOf(p).replace(/\W+/g, "")));
  else items.push({ id: "gloss-" + welshOf(p).replace(/\W+/g, "").slice(0, 40), source: `GLOSS CALL, for you to word: '${welshOf(p)}' = ${p.en} (first in ${b.id}: ${b.cy})\nWhy: ${gc.why}`, proposed: `Keep this intro: ${gc.proposed}` + (gc.offered ? `\n(Or, with a gloss: ${gc.offered})` : ""), note: "Own wording = your exact words for the intro, as with scene 1's seven." });
}
const chunk = 20;
for (let i = 0; i < newPieces.length; i += chunk) {
  const part = newPieces.slice(i, i + chunk);
  items.push({ id: `new-${1 + i / chunk}`, source: `NEW PIECES ${i + 1}-${i + part.length} of ${newPieces.length}, in the order the learner meets them`, proposed: "Keep these pieces and intros:\n" + part.map(({ b, p }) => `${b.id}: ${p.cy} = ${p.en}${p.introCy ? ` [introduced unmutated as '${p.introCy}']` : ""}\n   ${p.intro}`).join("\n") });
}
for (const s of s2.sentences) {
  const parts = s.builds.map((b) => {
    if (b.duplicateOf) return `BUILD ${b.id}: ${b.cy} = ${b.en}\n   word for word ${b.duplicateOf}: a revisit, not a rebuild`;
    const ps = b.pieces.map((p, i) => `${i + 1}. ${p.cy} = ${p.en}${p.revisitOf ? ` (scene 1, ${p.revisitOf})` : ""}`);
    return [`BUILD ${b.id}: ${b.cy} = ${b.en}`, ...ps, b.chains.length ? "Chains: " + b.chains.map((c, i) => `C${i + 2} ${c}`).join(" · ") : "Chains: none (one piece)"].join("\n");
  });
  const flags = [...new Set(s.builds.flatMap((b) => b.duplicateOf ? [] : b.pieces.filter((p) => p.note && !p.revisitOf).map((p) => `'${p.cy}': ${p.note}`)))];
  items.push({ id: s.id, source: `${s.cy}\n(${s.line}, ${s.speaker})`, proposed: "Keep:\n" + parts.join("\n\n"), note: "• " + [...s.notes, ...flags].join("\n• ") });
}
items.push({ id: "revisits", source: `SCENE 1 PIECES MET AGAIN (${revisits.size}): revisits, never re-introduced. Plus 3 repeat builds (t07a, t14a = t01a; t19a = t06).`, proposed: "Keep as revisits:\n" + [...revisits].map(([k, v]) => `${k} (scene 1 ${v.of}; here ${[...new Set(v.in)].join(", ")})`).join("\n") });
items.push({ id: "pod-text", source: "POD TEXT NOTES (nothing here edits the pod)", proposed: "Keep the pod text as it is; the builds already work round these:\n• SC02-F01-S05 says 'jyst'; the build says 'jesd' (your ruling), as scene 1's s17.\n• 'Siân' in SC02-F01-S01, F02-S01, F02-S03, F03-S01 and 'Wil' in F01-S03 are pre-recast; the recast (#864) changes them, and only the 'Siân dw i' piece follows.\n• Patient line SC02-F02-S04 'Mae fy wyres i'n Siân' (granddaughter's a Siân) will need rewording for a nurse called Rhys; that is the recast's line, not practised here.", note: "Reject = you want a pod line changed; say which." });

for (const i of items) for (const f of ["source", "proposed", "note"]) if ((i[f] || "").length > 4000) throw new Error(`${i.id}.${f} is ${i[f].length} chars`);
const page = { title: "Health scene 2: pieces and intros (accept = keep)", count, items };
if (require.main === module) {
  fs.writeFileSync(process.argv[2] || "/dev/stdout", JSON.stringify(page, null, 1));
  console.error(JSON.stringify(count), items.length, "items");
}
module.exports = { page };
