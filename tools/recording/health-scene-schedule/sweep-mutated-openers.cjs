// sweep-mutated-openers.cjs (cs #973): every Welsh ITEM of the health scenes whose first word is a mutated form with no
// trigger in the item (mutation-guard.cjs, Aran's rule). Text only: reads the scene files in this directory and, with
// --south <file.json>, a saved copy (route output as is: {sentences} or {lines}) of the South pod's lines (Popty GET /api/pods/cym_s_for_eng/health). No database.
//
//   node sweep-mutated-openers.cjs [--south south.json] [--json out.json]
//
// An ITEM is what the schedule plays and the booth asks for (schedule.cjs buildLines, health-card.cjs sceneLinesOf):
//   piece   a piece said on its own: its standalone form (standaloneCy: introCy when it has one)
//   build   a build, and every chain of it (each chain starts at the build's first word, so one opener per build)
//   intro   a piece's introduced form (welshOf)
//   pod     a pod line (North scene<N>-pod-lines.json recast_text; South from --south). Pods are never edited here.
// Each hit: {scene, file, where, kind, text, word, radical, mutation, hasIntroCy}.
"use strict";
const fs = require("fs");
const path = require("path");
const { lexiconOf, mutatedOpener, standaloneCy } = require("./mutation-guard.cjs");

const here = (f) => path.join(__dirname, f);

function sceneFiles() {
  const out = [];
  for (let n = 1; n <= 23; n++) for (const f of [`scene${n}-approved.json`, `scene${n}-proposed.json`])
    if (fs.existsSync(here(f))) out.push({ scene: n, file: f, data: JSON.parse(fs.readFileSync(here(f), "utf8")) });
  return out;
}
const podFiles = () => Array.from({ length: 23 }, (_, i) => `scene${i + 1}-pod-lines.json`).filter((f) => fs.existsSync(here(f)))
  .map((f) => JSON.parse(fs.readFileSync(here(f), "utf8")));
const podText = (l) => l.recast_text || l.target_text || "";

/** The lexicon a radical must be found in: every Welsh word of every scene, intro and pod line (North and South). */
function healthLexicon(scenes, podsN, podsS) {
  const t = [];
  for (const { data } of scenes) for (const s of data.sentences) { t.push(s.cy); for (const b of s.builds) for (const p of b.pieces) t.push(p.cy, p.introCy); }
  for (const f of podsN) for (const l of f.lines) t.push(podText(l));
  for (const l of podsS) t.push(podText(l));
  return lexiconOf(t);
}

function sweep({ south = [] } = {}) {
  const scenes = sceneFiles(), podsN = podFiles();
  const lex = healthLexicon(scenes, podsN, south);
  const hits = [];
  let items = 0;
  const check = (base, text) => { items++; const m = mutatedOpener(text, lex); if (m) hits.push({ ...base, text, word: m.word, radical: m.radical, mutation: m.kind }); };
  for (const { scene, file, data } of scenes) for (const s of data.sentences) for (const b of s.builds) {
    if (b.duplicateOf) continue;
    check({ scene, file, where: b.id, kind: "build", en: b.en }, b.cy);
    b.pieces.forEach((p, i) => {
      if (p.revisitOf) return; // its first introduction is checked where it was introduced
      // as the schedule and booth cut it before cs #973 (the piece's in-sentence form, said alone) ...
      check({ scene, file, where: `${b.id}#${i + 1}`, kind: "piece", en: p.en, hasIntroCy: !!p.introCy, introCy: p.introCy || null }, p.cy);
      // ... and its standalone form now (standaloneCy): a hit here is a piece whose introduced form is itself mutated
      if (p.introCy) check({ scene, file, where: `${b.id}#${i + 1}`, kind: "intro", en: p.en }, standaloneCy(p));
    });
  }
  for (const f of podsN) for (const l of f.lines) check({ scene: f.scene, file: `scene${f.scene}-pod-lines.json`, where: l.id, kind: "pod", track: "north", speaker: l.speaker, en: l.known_text }, podText(l));
  for (const l of south) check({ scene: null, file: "south pod", where: l.id, kind: "pod", track: "south", speaker: l.speaker, en: l.known_text }, podText(l));
  return { items, hits, lexiconSize: lex.size };
}

if (require.main === module) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const southFile = arg("--south");
  const linesOf = (f) => { const j = JSON.parse(fs.readFileSync(f, "utf8")); return j.lines || j.sentences || []; };
  const south = southFile ? linesOf(southFile) : [];
  const r = sweep({ south });
  const by = (k) => r.hits.filter((h) => h.kind === k).length;
  console.log(`items ${r.items}; hits ${r.hits.length} (build ${by("build")}, piece ${by("piece")} of which ${r.hits.filter((h) => h.kind === "piece" && h.hasIntroCy).length} carry introCy, intro ${by("intro")}, pod ${by("pod")})`);
  for (const h of r.hits) console.log(`${h.kind}\t${h.file}\t${h.where}\t${h.word}->${h.radical} (${h.mutation})\t${h.text}`);
  if (arg("--json")) fs.writeFileSync(arg("--json"), JSON.stringify(r, null, 1) + "\n");
}

module.exports = { sweep, healthLexicon, sceneFiles };
