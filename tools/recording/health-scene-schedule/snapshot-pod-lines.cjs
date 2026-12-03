#!/usr/bin/env node
// snapshot-pod-lines.cjs: read the North health pod live through Popty's own route and write sceneN-pod-lines.json
// for each scene asked for, the same shape as scene2-pod-lines.json. Text only, read only (GET), no database code.
//   node snapshot-pod-lines.cjs 3-23            (default 3-23; scenes 1 and 2 are never overwritten)
// Scene boundaries are the pod's own scene_number (a scene is a situation), as scenes 1 and 2 were.
// THE RECAST: the live text still carries pre-recast wording on a few lines until #917's make-before-break swaps are
// taken. Each line therefore also gets `recast_text`: the approved #917 wording (POD_TEXT_SWAPS, side target, Aran Y
// 2026-12-02) where a swap exists and the live text is still its `from`; otherwise the live text. Authors build from
// recast_text and the review page names every swapped line.
"use strict";
const fs = require("fs");
const path = require("path");
const { POD_TEXT_SWAPS } = require("../../../services/voice-engine/pod-text-swaps.cjs");

const POD = "cym_n_for_eng:health";
const URL = "http://localhost:3470/api/pods/cym_n_for_eng/health";

async function main() {
  const arg = process.argv[2] || "3-23";
  const [lo, hi] = arg.split("-").map(Number);
  if (!(lo >= 3) || !(hi >= lo)) throw new Error("scenes 3 onward only (1 and 2 are kept as read)");
  const res = await fetch(URL);
  if (!res.ok) throw new Error(`${URL} -> ${res.status}`);
  const d = await res.json();
  const swaps = new Map(POD_TEXT_SWAPS.filter((s) => s.side === "target" && s.sentenceId.startsWith(POD + ":")).map((s) => [s.sentenceId, s]));
  const day = new Date().toISOString().slice(0, 10);
  for (let n = lo; n <= hi; n++) {
    const lines = d.sentences.filter((l) => l.scene_number === n).sort((a, b) => a.global_order - b.global_order).map((l) => {
      const sw = swaps.get(l.id);
      const out = { id: l.id, global_order: l.global_order, speaker: l.speaker, target_text: l.target_text, known_text: l.known_text };
      if (sw && l.target_text.trim() === sw.from.trim()) { out.recast_text = sw.to; out.recast = "#917 approved swap (pending on the pod)"; }
      else out.recast_text = l.target_text;
      return out;
    });
    if (!lines.length) throw new Error(`scene ${n}: no lines`);
    const file = path.join(__dirname, `scene${n}-pod-lines.json`);
    fs.writeFileSync(file, JSON.stringify({
      readFrom: `GET ${URL}, ${day}: speakers already recast (Nyrs Rhys / Gwen Hughes / Doctor / GP Patient); recast_text = the live text with #917's approved, still-pending wording swap applied where one exists`,
      scene: n, lines,
    }, null, 1) + "\n");
    console.log(`scene ${n}: ${lines.length} lines, ${lines.filter((l) => l.recast).length} read through a #917 swap`);
  }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
