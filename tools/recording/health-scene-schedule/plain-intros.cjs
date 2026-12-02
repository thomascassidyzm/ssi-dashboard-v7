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

// key = "<en>|<Welsh as introduced>" -> Aran's own spoken intro, verbatim (Aran, 2026-12-02: he rewrote all seven
// short-gloss exceptions himself). These are his words, not formula output: spoken exactly as written,
// for every occurrence of the piece. #5 deliberately says "gwna i", not the piece's "y gwna i".
const EXACT_INTROS = {
  "you|i chi": "The Welsh for you, when you're going to be saying something like 'I want you to do something' - so it's a bit like 'for you to', is i chi. I chi.",
  "someone|ar rywun": "The Welsh for on someone, as in 'to call on someone', is ar rywun. Ar rywun.",
  "blood pressure|pwysau gwaed chi": "The Welsh for your blood pressure, speaking formally, is pwysau gwaed chi. Pwysau gwaed chi. You'll also hear 'eich pwysau gwaed chi'.",
  "for|ers": "The Welsh for since, or for, when you're talking about how long something's been happening, is ers. Ers.",
  "I will|y gwna i": "The Welsh for I will is gwna i. Gwna i. If you're saying 'maybe I will', you'll hear 'efallai y gwna i'. 'Efallai y gwna i'.",
  "two pairs|mae dau bâr": "The Welsh for there are two pairs is mae dau bâr. Mae dau bâr.",
  "is|ydy": "'Is' can be a bit complicated in Welsh - but don't worry, you'll get the hang of it just by hearing how other people use it, eventually. If you want to emphasise something in Welsh, you bring it to the front of the sentence, and you use ydy instead of mae for is - so for 'Welsh isn't' you'll say 'Dim Cymraeg ydy' - literally not Welsh is! Please don't worry about this - once you've heard it enough, it will seem normal, I promise. So for this bit of practice, the Welsh for is is ydy. Ydy.",
};

// key = "<en>|<Welsh as introduced>" -> the short gloss, and why the plain form would mislead.
// Empty since Aran wrote the last one (is|ydy) himself, 2026-12-02; the mechanism stays.
const EXCEPTIONS = {};

const cap = (s) => s.replace(/^./, (c) => c.toUpperCase());
const welshOf = (p) => p.introCy || p.cy;
const keyOf = (p) => `${p.en}|${welshOf(p)}`;
const plainIntro = (p) => `The Welsh for ${p.en} is ${welshOf(p)}. ${cap(welshOf(p))}.`;
const introFor = (p) => {
  if (EXACT_INTROS[keyOf(p)]) return EXACT_INTROS[keyOf(p)];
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
    if (EXACT_INTROS[keyOf(p)]) { used.add(keyOf(p)); if (p.intro !== intro) { p.intro = intro; changed++; } continue; }
    if (EXCEPTIONS[keyOf(p)]) used.add(keyOf(p));
    else if (intro !== plainIntro(p)) throw new Error(`${b.id} ${p.en}: not plain`);
    if (!intro.includes(` is ${welshOf(p)}. ${cap(welshOf(p))}.`)) throw new Error(`${b.id} ${p.en}: Welsh mismatch`);
    if (p.intro !== intro) { p.intro = intro; changed++; }
  }
  for (const k of [...Object.keys(EXCEPTIONS), ...Object.keys(EXACT_INTROS)]) if (!used.has(k)) throw new Error(`exception ${k} matches no piece`);
  a.introRuling = { by: "Aran", date: "2026-12-02", rule: "plain intros: 'The Welsh for <en> is <Welsh>. <Welsh>.'; Aran's exact words for the EXACT_INTROS in plain-intros.cjs; short gloss only for its EXCEPTIONS; the gloss field is history, not spoken" };
  fs.writeFileSync(file, JSON.stringify(a, null, 1) + "\n");
  process.stderr.write(`${total} pieces, ${changed} intros changed, ${used.size} kept Aran's exact intro or a short gloss\n`);
}
module.exports = { EXACT_INTROS, EXCEPTIONS, introFor, plainIntro };
