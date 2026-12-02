#!/usr/bin/env node
// finalise-scene2.cjs: Aran's 2026-12-02 12:29Z approval of the rest of scene 2, applied to the authored proposal and
// written to scene2-approved.json (the way scene 1 went from proposed to approved). Text only.
//   node finalise-scene2.cjs [scene2-approved.json]
// Requires author-scene2.cjs, so its stop-checks (tiling, ZUT across scenes 1+2, no scene 1 piece introduced again)
// run first and fail this run too. Aran's four own-worded intros (EXACT_INTROS) and the Rhys recast live in
// author-scene2.cjs (#915) and arrive here through its output; they exist once.
// Settled by Aran (review /d/7a6febf9): all new pieces, builds t01-t19, the revisits, the earlier worker's calls
// ("i'w cofio"/"i'w gofio" one piece; "Reit" and "A," dropped; "Braf eich cyfarfod chi", "Be ydy'ch enw chi?",
// "y person iawn" whole; English 'something' and 'around'); recast kept (Nyrs Rhys, Gwen Hughes); 'mai chi' as proposed.
"use strict";
const fs = require("fs");
const path = require("path");
const { out } = require("./author-scene2.cjs");

const a = JSON.parse(JSON.stringify(out));
const exact = new Set();
for (const s of a.sentences) {
  s.speaker = "Nyrs Rhys";
  for (const b of s.builds) for (const p of b.pieces) {
    if (p.exactIntro) exact.add(`${p.en}|${p.introCy || p.cy}`);
    if (p.glossCall && !p.exactIntro) { delete p.glossCall.offered; p.glossCall.accepted = true; }
  }
}
if (exact.size !== 4) throw new Error(`expected Aran's 4 exact intros, found ${exact.size}`);
// built (spoken) fields must carry the recast (notes may still quote the pod's own Siân / Wil)
const spoken = a.sentences.flatMap((s) => [...s.builds.flatMap((b) => [b.cy, b.en, ...b.chains, ...b.pieces.flatMap((p) => [p.cy, p.en, p.intro])])]);
if (/Siân|\bWil\b/.test(spoken.join("\n"))) throw new Error("recast leftover in a spoken field");
a.practisedSpeaker = "Nyrs Rhys";
a.status = "approved";
a.approval = { by: "Aran", date: "2026-12-02", time: "12:29Z", reviewPage: "/d/7a6febf9",
  ruling: "the rest of scene 2 approved exactly as proposed (new pieces, builds t01-t19, revisits, the earlier worker's calls); recast kept: Nyrs Rhys (male), Gwen Hughes (female); 'mai chi' gloss accepted as proposed",
  ownWording: [...exact] };
fs.writeFileSync(process.argv[2] || path.join(__dirname, "scene2-approved.json"), JSON.stringify(a, null, 1) + "\n");
console.log("approved: sentences", a.sentences.length, "exact intros", exact.size);
