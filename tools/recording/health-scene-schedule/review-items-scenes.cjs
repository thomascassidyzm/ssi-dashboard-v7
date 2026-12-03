#!/usr/bin/env node
// review-items-scenes.cjs: scenes 3..23 proposed -> ONE SHORT review page (POST /api/review-page), ACCEPT = KEEP.
// Aran, 2026-12-03: the full list (every piece and build, ~500 items) was too long. This page shows only the genuine
// calls: the gloss calls (his wording for an intro), the real Welsh doubts the authors flagged, and a handful of
// English-wording choices where the prompt leaves the pod's English. Grouped Health (nurse) first, then Health
// (doctor), the two separate speaking-mode options. Everything NOT shown is approved in bulk (the readme says so).
// Gender references were fixed without review (flags of kind 'gender-fixed'): they are listed in the readme as done.
// Counts per track are schedule.cjs --track's own (sceneCounts, generateAll), each track from its own block 1.
//   node review-items-scenes.cjs [out.json] [--links nurseUrl doctorUrl]
"use strict";
const fs = require("fs");
const { loadAll, sceneCounts, generateAll } = require("./schedule.cjs");
const { welshOf, keyOf, TRACKS, trackOf } = require("./scene-lib.cjs");

// English-wording choices put to Aran (sentence id -> why it is a call, not mechanical): the prompt leaves the pod's
// English for a reason he may word differently. Every other English note follows the Welsh and is approved in bulk.
const ENGLISH_CALLS = ["3.12", "4.15", "7.02", "9.15", "9.18", "12.14", "13.05", "13.17"];
// pod-text / other flags that are notes, not calls (approved in bulk with everything else)
const NOT_A_CALL = new Set(["SC21-F02-S03"]);

function build({ links = {} } = {}) {
  const tracks = Object.entries(TRACKS).map(([name, t]) => {
    const all = loadAll(23, { track: name }), counts = sceneCounts(all), g = generateAll(all);
    const later = all.filter((x) => x.n >= 3);
    if (later.some((x) => /approved/.test(x.file))) throw new Error(`track ${name}: a scene from 3 on is already approved: this page is for proposals`);
    const builds = g.scenes.flat().reduce((a, L) => a + L.builds.filter((b) => !b.revisitOf).length, 0);
    return { name, t, later, builds, newWelsh: counts.reduce((a, c) => a + c.newWelsh, 0), newIntros: counts.reduce((a, c) => a + c.newIntros, 0), lastDrop: Math.max(...g.drop.values()) };
  });
  const later = tracks.flatMap((x) => x.later);
  if (later.length !== 21) throw new Error(`expected scenes 3-23 proposed, found ${later.map((x) => x.n).join(",")}`);
  const sentenceOf = new Map(later.flatMap((x) => x.data.sentences.map((s) => [s.id, { s, x }])));
  const podOf = new Map(later.flatMap((x) => x.podLines.map((l) => [l.id.split(":").pop(), l])));

  const fixed = later.flatMap((x) => (x.data.flags || []).filter((f) => f.kind === "gender-fixed").map((f) => `• ${f.line}: ${f.text}`));
  const calls = { nurse: [], doctor: [] };
  const push = (n, item) => calls[trackOf(n)].push(item);

  // 1. gloss calls (one per piece)
  const gseen = new Set();
  for (const x of later) for (const s of x.data.sentences) for (const b of s.builds) if (!b.duplicateOf) for (const p of b.pieces) {
    const gc = p.glossCall; if (!gc || gseen.has(keyOf(p))) continue; gseen.add(keyOf(p));
    push(x.n, { id: `gloss-${x.n}-` + welshOf(p).replace(/\W+/g, "").slice(0, 40), source: `GLOSS CALL (scene ${x.n}): '${welshOf(p)}' = ${p.en}\nFirst met in ${b.id}: ${b.cy} = ${b.en}\nWhy: ${gc.why}`, proposed: `Keep this intro: ${gc.proposed}` + (gc.offered ? `\n(Or, with a gloss: ${gc.offered})` : ""), note: "Own wording = your exact words for the intro." });
  }
  // 2. Welsh doubts the authors flagged; the 'gadwch' ones as one item per track
  for (const tr of tracks) {
    const gad = [];
    for (const x of tr.later) for (const [i, f] of (x.data.flags || []).entries()) {
      if (f.kind === "gender-fixed" || NOT_A_CALL.has(f.line)) continue;
      const l = podOf.get(f.line), ctx = l ? `\n${l.speaker}: ${l.recast_text}\n(${l.known_text})` : "";
      if (/gadwch/i.test(f.text)) { gad.push(`• scene ${x.n}, ${f.line}: ${f.text}`); continue; }
      push(x.n, { id: `flag-${x.n}-${i + 1}`, source: `${f.kind === "pod-text" ? "WELSH / POD TEXT" : "NOTE"} (scene ${x.n}, ${f.line}): ${f.text}${ctx}`,
        proposed: f.kind === "pod-text" ? "Keep the pod as it is; the builds already work round it." : "Keep as proposed.",
        note: f.kind === "pod-text" ? "Own wording = the pod text you want (a change to the spoken Welsh is a re-record)." : "Own wording = what you want instead." });
    }
    if (gad.length) calls[tr.name].push({ id: `gadwch-${tr.name}`, source: `'GADWCH' (${gad.length} line${gad.length > 1 ? "s" : ""}): the pod says the clipped 'gadwch'; your scene 1 ruling teaches 'gadewch'.\n${gad.join("\n")}`,
      proposed: "Keep 'gadwch' as the pod says it (no re-record).", note: "Reject = change these lines to 'gadewch' (each is a re-record in the booth)." });
  }
  // 3. English-wording choices
  for (const id of ENGLISH_CALLS) {
    const e = sentenceOf.get(id); if (!e) throw new Error(`ENGLISH_CALLS ${id}: no such sentence`);
    const notes = (e.s.notes || []).filter((t) => /english|pod/i.test(t));
    if (!notes.length) throw new Error(`ENGLISH_CALLS ${id}: no English note`);
    push(e.x.n, { id: `en-${id}`, source: `ENGLISH WORDING (scene ${e.x.n}, ${e.s.line}): ${e.s.cy}\nPrompt: ${e.s.en}\n${notes.join("\n")}`, proposed: `Keep the prompt: ${e.s.en}`, note: "Own wording = the English prompt you want (one English, one Welsh: it must not be another piece's English)." });
  }

  const per = (tr) => `${tr.t.label}, scenes ${tr.t.first}-${tr.t.last}: ${tr.builds} builds, ${tr.newWelsh} new Welsh recordings, ${tr.newIntros} new intros, the last scene drops out in block ${tr.lastDrop}${links[tr.name] ? ` (schedule: ${links[tr.name]})` : ""}.`;
  const items = [{
    id: "readme",
    source: `Health scenes 3 to 23 (North), the short list.\n\nEVERYTHING NOT SHOWN HERE IS APPROVED IN BULK: every piece, intro, build, chain and revisit of scenes 3 to 23 as proposed, and every English prompt that simply follows the Welsh. Only the genuine calls are below: ${calls.nurse.length + calls.doctor.length} of them, nurse first, then doctor.\n\nTWO SEPARATE SPEAKING OPTIONS, each its own helix from block 1:\n• ${per(tracks[0])}\n• ${per(tracks[1])}\nThe doctor track stands alone: a piece the nurse scenes taught is introduced fresh there with the same English, Welsh and intro.\n\nGENDER, already fixed to your cast (Nyrs Rhys m, Gwen Hughes f, the Doctor f, the GP patient m), no action needed:\n${fixed.join("\n")}`,
    proposed: "Accept = keep. One 'Y' in chat keeps every item below as proposed; only mark what you want changed.",
  }, ...calls.nurse.map((i) => ({ ...i, source: "HEALTH (NURSE) · " + i.source })), ...calls.doctor.map((i) => ({ ...i, source: "HEALTH (DOCTOR) · " + i.source }))];
  for (const i of items) for (const f of ["source", "proposed", "note"]) if ((i[f] || "").length > 4000) throw new Error(`${i.id}.${f} is ${i[f].length} chars`);
  const ids = new Set(); for (const i of items) { if (ids.has(i.id)) throw new Error(`duplicate item id ${i.id}`); ids.add(i.id); }
  return { title: "Health scenes 3 to 23: the short list (accept = keep; the rest approved in bulk)", items, count: { nurse: calls.nurse.length, doctor: calls.doctor.length, genderFixed: fixed.length, tracks: tracks.map(({ name, builds, newWelsh, newIntros, lastDrop }) => ({ name, builds, newWelsh, newIntros, lastDrop })) } };
}

if (require.main === module) {
  const a = process.argv.slice(2), li = a.indexOf("--links");
  const links = li >= 0 ? { nurse: a[li + 1], doctor: a[li + 2] } : {};
  const out = a.find((x, i) => !x.startsWith("--") && (li < 0 || i < li || i > li + 2));
  const page = build({ links });
  fs.writeFileSync(out || "/dev/stdout", JSON.stringify({ title: page.title, items: page.items }, null, 1));
  console.error(JSON.stringify(page.count), page.items.length, "items");
}
module.exports = { build, ENGLISH_CALLS };
