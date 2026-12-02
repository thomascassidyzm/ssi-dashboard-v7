#!/usr/bin/env node
// plain-intros.cjs: Aran's 2026-12-02 ruling on the scene 1 intros, applied to scene1-approved.json in place.
//   "The intros look weird. They're overexplaining when it's not necessary ... that should just be
//    'the Welsh for but is ond. Ond.' Please simplify them all, apart from any where you think the
//    meaning genuinely won't be clear otherwise, and show those ones to me."
// Every intro becomes "The Welsh for <en> is <Welsh>. <Welsh>." except the few in EXCEPTIONS, which keep
// one short gloss. The old long "gloss" field is left in the file as history; only "intro" is spoken.
// Idempotent: run it again and nothing changes.   node plain-intros.cjs [scene1-approved.json]
"use strict";
const fs = require("fs");
const path = require("path");

// key = "<en>|<Welsh as introduced>" -> the short gloss, and why the plain form would mislead.
const EXCEPTIONS = {
  "you|i chi": ["as in ask you to", "i chi is 'to you'; plain 'the Welsh for you is i chi' would teach the wrong you"],
  "someone|ar rywun": ["after call", "ar is 'on' (Welsh calls on someone); plain would teach someone = ar rywun"],
  "blood pressure|pwysau gwaed chi": ["after your", "the chi belongs to eich (your); plain would put chi inside blood pressure"],
  "for|ers": ["counting time", "'for' is also i mi / iddi hi in this scene; only the time sense is ers"],
  "is|ydy": ["after the thing you've put first", "bare 'is' has many Welsh forms; ydy only fits this word order"],
  "I will|y gwna i": ["after maybe", "y gwna i only follows ella; elsewhere 'I'll' is mi ... i"],
  "two pairs|mae dau bâr": ["as in there are two pairs", "the piece carries mae (there are); plain would teach two pairs = mae dau bâr"],
};

const cap = (s) => s.replace(/^./, (c) => c.toUpperCase());
const welshOf = (p) => p.introCy || p.cy;
const keyOf = (p) => `${p.en}|${welshOf(p)}`;
const plainIntro = (p) => `The Welsh for ${p.en} is ${welshOf(p)}. ${cap(welshOf(p))}.`;
const introFor = (p) => {
  const ex = EXCEPTIONS[keyOf(p)];
  return ex ? `The Welsh for ${p.en}, ${ex[0]}, is ${welshOf(p)}. ${cap(welshOf(p))}.` : plainIntro(p);
};

if (require.main === module) {
  const file = process.argv[2] || path.join(__dirname, "scene1-approved.json");
  const a = JSON.parse(fs.readFileSync(file, "utf8"));
  const used = new Set();
  let changed = 0, total = 0;
  for (const s of a.sentences) for (const b of s.builds) for (const p of b.pieces) {
    total++;
    const intro = introFor(p);
    if (EXCEPTIONS[keyOf(p)]) used.add(keyOf(p));
    else if (intro !== plainIntro(p)) throw new Error(`${b.id} ${p.en}: not plain`);
    if (!intro.includes(` is ${welshOf(p)}. ${cap(welshOf(p))}.`)) throw new Error(`${b.id} ${p.en}: Welsh mismatch`);
    if (p.intro !== intro) { p.intro = intro; changed++; }
  }
  for (const k of Object.keys(EXCEPTIONS)) if (!used.has(k)) throw new Error(`exception ${k} matches no piece`);
  a.introRuling = { by: "Aran", date: "2026-12-02", rule: "plain intros: 'The Welsh for <en> is <Welsh>. <Welsh>.'; short gloss only for the exceptions in plain-intros.cjs; the gloss field is history, not spoken" };
  fs.writeFileSync(file, JSON.stringify(a, null, 1) + "\n");
  process.stderr.write(`${total} pieces, ${changed} intros changed, ${used.size} exceptions kept a short gloss\n`);
}
module.exports = { EXCEPTIONS, introFor, plainIntro };
