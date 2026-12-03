#!/usr/bin/env node
// review-items-scenes.cjs: scenes 3..23 proposed -> ONE review page (POST /api/review-page), ACCEPT = KEEP.
// review-items-scene2.cjs's page, for every remaining scene at once, so Aran approves the rest of the helix with one word.
// Order: read-me (one word approves the lot; per-scene counts and drop-out blocks), the names mapped and the #917
// swaps read through, every flag the authors raised (pod text, boundaries), every gloss call for him to word, then
// scene by scene: its new pieces with their intros, its builds sentence by sentence, its revisits.
// Counts are the booth's own (schedule.cjs sceneCounts = health-card.cjs sceneLinesOf, NEW = on no earlier scene's
// list); drop-out blocks are schedule.cjs --all's.
//   node review-items-scenes.cjs [out.json]
"use strict";
const fs = require("fs");
const path = require("path");
const here = (f) => path.join(__dirname, f);
const { loadAll, sceneCounts, generateAll } = require("./schedule.cjs");
const { welshOf, keyOf } = require("./scene-lib.cjs");

const all = loadAll();
const later = all.filter((x) => x.n >= 3);
if (later.some((x) => /approved/.test(x.file))) throw new Error("a scene from 3 on is already approved: this page is for proposals");
if (later.length !== 21) throw new Error(`expected scenes 3-23 proposed, found ${later.map((x) => x.n).join(",")}`);
const counts = sceneCounts(all), g = generateAll(all);
const cOf = (n) => counts.find((c) => c.n === n);

const items = [];
const sum = later.map((x) => {
  const bs = x.data.sentences.flatMap((s) => s.builds), c = cOf(x.n);
  return { n: x.n, speaker: x.data.practisedSpeaker, lines: new Set(x.data.sentences.map((s) => s.line)).size, builds: bs.filter((b) => !b.duplicateOf).length, reps: bs.filter((b) => b.duplicateOf).length, ...c, drop: g.drop.get(x.n) };
});
const tot = (k) => sum.reduce((a, s) => a + s[k], 0);
// one gloss call per piece (the same piece in a later build carries the same call): count as the gloss items are listed
const glossN = new Set(later.flatMap((x) => x.data.sentences.flatMap((s) => s.builds).filter((b) => !b.duplicateOf).flatMap((b) => b.pieces).filter((p) => p.glossCall).map(keyOf))).size;
items.push({
  id: "readme",
  source: `Health scenes 3 to 23 (North): the rest of the second helix, every professional line cut into pieces the same way as scenes 1 and 2. Only the professional's lines are practised (Nyrs Rhys in scenes 3-12, the Doctor in 13-23). Built on scenes 1 and 2 as you approved them and on each other in order: a piece met in any earlier scene is a revisit (never introduced again), one English prompt gives one Welsh form across all 23 scenes, and a word-for-word repeat build is a revisit, not a rebuild.\n\nIN TOTAL: ${tot("builds")} builds (+${tot("reps")} repeat builds that become revisits); ${tot("newWelsh")} NEW Welsh recordings and ${tot("newIntros")} NEW English intros for your card. The last scene drops out in block ${Math.max(...g.drop.values())} (scene 2 drops out in block ${g.drop.get(2)}). ${glossN} gloss call${glossN === 1 ? "" : "s"} for you to word, at the top.\n\nPER SCENE (builds / NEW Welsh / NEW intros / drop-out block):\n` + sum.map((s) => `Scene ${s.n} (${s.speaker}, ${s.lines} lines): ${s.builds}${s.reps ? ` +${s.reps} repeat` : ""} / ${s.newWelsh} / ${s.newIntros} / block ${s.drop}`).join("\n") + `\n\nCounted as the booth counts: every piece, chain step and build, repeat builds skipped, identical words folded into one recording; NEW = on no earlier scene's list.`,
  proposed: "ONE WORD APPROVES THE LOT: reply 'Y' (or 'all OK') in chat and every item below, all 21 scenes, is kept as proposed. You never need to tap each item. Only mark an item you want changed (own wording), or reject one to have it proposed again. Accept = keep.",
});

// names mapped (the pod's speakers, already recast) and the #917 wording swaps the builds were read through
const swapped = later.flatMap((x) => x.podLines.filter((l) => l.recast_text !== l.target_text).map((l) => ({ n: x.n, l })));
const speakers = [...new Set(later.flatMap((x) => x.podLines.map((l) => l.speaker)))];
items.push({
  id: "recast",
  source: `NAMES AND THE RECAST: the pod's speakers are already recast: ${speakers.join(", ")} (your cast: Nyrs Rhys male, Gwen Hughes female, the Doctor female, the GP patient male). ${swapped.length} lines still carry pre-recast wording on the pod until #917's approved swaps are taken; every build here is cut from the approved (#917) wording:\n` + swapped.map(({ l }) => `• ${l.id.split(":").pop()} (${l.speaker}): '${l.target_text}' → '${l.recast_text}'`).join("\n"),
  proposed: "Keep: the pieces follow the #917 wording you already approved; nothing here changes the pod.",
  note: "Reject = one of these should be built from the pod's current wording instead.",
});

// every flag the authors raised (the pod is never changed here)
for (const x of later) for (const [i, f] of (x.data.flags || []).entries()) {
  items.push({
    id: `flag-${x.n}-${i + 1}`,
    source: `${f.kind === "pod-text" ? "POD TEXT" : f.kind === "boundary" ? "SCENE BOUNDARY" : "NOTE"} (scene ${x.n}, ${f.line}): ${f.text}`,
    proposed: f.kind === "pod-text" ? "Keep the pod text as it is; the builds already work round it. (Nothing here edits the pod.)" : "Keep as proposed.",
    note: f.kind === "pod-text" ? "Reject = you want this pod line changed; say how." : "Reject = say what you want instead.",
  });
}

// gloss calls, every scene, at the top
const gseen = new Set();
for (const x of later) for (const s of x.data.sentences) for (const b of s.builds) if (!b.duplicateOf) for (const p of b.pieces) {
  const gc = p.glossCall; if (!gc || gseen.has(keyOf(p))) continue; gseen.add(keyOf(p));
  items.push({ id: `gloss-${x.n}-` + welshOf(p).replace(/\W+/g, "").slice(0, 40), source: `GLOSS CALL, for you to word (scene ${x.n}): '${welshOf(p)}' = ${p.en} (first in ${b.id}: ${b.cy})\nWhy: ${gc.why}`, proposed: `Keep this intro: ${gc.proposed}` + (gc.offered ? `\n(Or, with a gloss: ${gc.offered})` : ""), note: "Own wording = your exact words for the intro, as with scene 1's seven." });
}

// build ids: scene 1 s08a, scene 2 t01a, scene 3 on "3.01a"
const sceneOf = (id) => (/^\d+\./.test(id) ? id.split(".")[0] : id[0] === "s" ? "1" : "2");
for (const x of later) {
  const bs = x.data.sentences.flatMap((s) => s.builds.map((b) => ({ s, b }))).filter(({ b }) => !b.duplicateOf);
  const pieces = bs.flatMap(({ b }) => b.pieces.map((p) => ({ b, p })));
  const fresh = [], seen = new Set();
  for (const y of pieces) if (!y.p.revisitOf && !seen.has(keyOf(y.p))) { seen.add(keyOf(y.p)); fresh.push(y); }
  // packed by length, not by a fixed count: the review page holds at most 500 items, so each box takes as many
  // new pieces as fit under the 4000-character field cap
  const lineOf = ({ b, p }) => `${b.id}: ${p.cy} = ${p.en}${p.introCy ? ` [introduced unmutated as '${p.introCy}']` : ""}\n   ${p.intro}`;
  const head = "Keep these pieces and intros:\n", parts = [[]];
  for (const y of fresh) { const cur = parts[parts.length - 1]; if (cur.length && (head + [...cur, y].map(lineOf).join("\n")).length > 3900) parts.push([y]); else cur.push(y); }
  let at = 0;
  parts.forEach((part, k) => {
    if (!part.length) return;
    items.push({ id: `s${x.n}-new-${k + 1}`, source: `SCENE ${x.n}: NEW PIECES ${at + 1}-${at + part.length} of ${fresh.length}, in the order the learner meets them`, proposed: head + part.map(lineOf).join("\n") });
    at += part.length;
  });
  for (const s of x.data.sentences) {
    const parts = s.builds.map((b) => {
      if (b.duplicateOf) return `BUILD ${b.id}: ${b.cy} = ${b.en}\n   word for word ${b.duplicateOf}${sceneOf(b.duplicateOf) !== String(x.n) ? ` (scene ${sceneOf(b.duplicateOf)})` : ""}: a revisit, not a rebuild`;
      const ps = b.pieces.map((p, i) => `${i + 1}. ${p.cy} = ${p.en}${p.revisitOf ? ` (met in scene ${p.revisitScene}, ${p.revisitOf})` : ""}`);
      return [`BUILD ${b.id}: ${b.cy} = ${b.en}`, ...ps, b.chains.length ? "Chains: " + b.chains.map((c, i) => `C${i + 2} ${c}`).join(" · ") : "Chains: none (one piece)"].join("\n");
    });
    const notes = [...new Set([...(s.notes || []), ...s.builds.flatMap((b) => b.duplicateOf ? [] : b.pieces.filter((p) => p.note && !p.revisitOf).map((p) => `'${p.cy}': ${p.note}`))])];
    items.push({ id: s.id, source: `${s.cy}\n(scene ${x.n}, ${s.line}, ${s.speaker})`, proposed: "Keep:\n" + parts.join("\n\n"), ...(notes.length ? { note: "• " + notes.join("\n• ") } : {}) });
  }
  const rv = new Map();
  for (const { b, p } of pieces) if (p.revisitOf) { const k = `${welshOf(p)} = ${p.en}`; (rv.get(k) || rv.set(k, { sc: p.revisitScene, of: p.revisitOf, in: [] }).get(k)).in.push(b.id); }
  const reps = x.data.sentences.flatMap((s) => s.builds).filter((b) => b.duplicateOf);
  if (rv.size || reps.length) {
    const r = { id: `s${x.n}-revisits`, source: `SCENE ${x.n}: PIECES MET AGAIN (${rv.size}), never re-introduced${reps.length ? `; plus ${reps.length} repeat build${reps.length > 1 ? "s" : ""} (${reps.map((b) => `${b.id} = ${b.duplicateOf}`).join("; ")})` : ""}.`, proposed: "Keep as revisits:\n" + [...rv].map(([k, v]) => `${k} (scene ${v.sc} ${v.of}; here ${[...new Set(v.in)].join(", ")})`).join("\n") };
    // the 500-item cap: ride in the scene's last new-pieces box when both fit
    const last = items.filter((i) => i.id.startsWith(`s${x.n}-new-`)).pop();
    if (last && last.source.length + r.source.length < 3900 && last.proposed.length + r.proposed.length < 3900) { last.source += "\n" + r.source; last.proposed += "\n\n" + r.proposed; }
    else items.push(r);
  }
}

for (const i of items) for (const f of ["source", "proposed", "note"]) if ((i[f] || "").length > 4000) throw new Error(`${i.id}.${f} is ${i[f].length} chars`);
const ids = new Set(); for (const i of items) { if (ids.has(i.id)) throw new Error(`duplicate item id ${i.id}`); ids.add(i.id); }
const page = { title: "Health scenes 3 to 23: pieces and intros (accept = keep)", count: { scenes: sum, builds: tot("builds"), newWelsh: tot("newWelsh"), newIntros: tot("newIntros"), glossCalls: glossN, lastDrop: Math.max(...g.drop.values()) }, items };
if (require.main === module) {
  fs.writeFileSync(process.argv[2] || "/dev/stdout", JSON.stringify(page, null, 1));
  console.error(JSON.stringify(page.count.scenes.map((s) => [s.n, s.builds, s.newWelsh, s.newIntros, s.drop])), items.length, "items");
}
module.exports = { page };
