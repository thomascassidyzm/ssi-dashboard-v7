// mutation-guard.cjs: A MUTATED WORD NEEDS ITS TRIGGER IN THE SAME ITEM (Aran, standing ruling; restated 2026-12-04, cs #973):
//   "in health scene 1 I'm being asked to record Ofyn as a single item - this breaks the no mutations in
//    introductions/single items rule - it should be Gofyn ... Mutations should only happen when the previous word
//    causing the mutation is present."
// So a standalone piece, an intro, or ANY item whose FIRST word is a soft / nasal / aspirate mutated form stays
// UNMUTATED (gofyn, not ofyn; blasus alone, yn flasus fine) unless the trigger is in the same item. Welsh side only.
//
// Two jobs:
//  - standaloneCy(piece): the form a piece is said in ON ITS OWN (practised alone, recorded alone, introduced). A piece
//    met mutated in its sentence carries introCy, its radical; that is the standalone form. The in-sentence form (cy)
//    is used only inside a chain or build, where the trigger is the piece before it.
//  - mutatedOpener(text, lexicon): the detector. The first word of an item, if it reads as a mutated form of a word
//    the lexicon knows as a radical, and is not on KEEP_AS_SPOKEN. Used by the sweep (sweep.cjs) and by scene-lib's
//    MUTATED-STANDALONE stop-check, so scenes 3..23 and later scenes cannot bring the fault back.
//
// Soft mutation reuses the course-builder's table (services/course-builder/lib/welsh-mutation.cjs softRadicals). Nasal
// and aspirate are read from their unambiguous digraphs only (ngh/mh/nh/ng, ch/ph/th): bare m-/n- and h- before a vowel
// collide with too many radical words (mae, ni, na, hi) to call without a person, so they are not detected here.
"use strict";
const path = require("path");
const { softRadicals } = require(path.join(__dirname, "..", "..", "..", "services", "course-builder", "lib", "welsh-mutation.cjs"));

/** Mutated-looking openers that are the spoken word itself, never said in a radical form in this position.
 *  Each is Aran's ruling or plain Welsh grammar, never an auto-fix candidate. */
const KEEP_AS_SPOKEN = new Map([
  ["ddim", "negative 'ddim' is always said mutated"],
  ["faint", "'faint' = how much / how many, a fixed question word"],
  ["fel", "'fel' = like / as, a radical word"],
  ["ga", "'ga i' = may I, the question form is always mutated (dropped trigger)"],
  ["gawn", "'gawn ni' = may we, the question form is always mutated (dropped trigger)"],
  ["dan", "'dan ni = we are, not a mutated 'tan'"],
  ["da", "'da = good, not a mutated 'ta"],
  ["dach", "'dach chi = you are"],
  ["a", "'a' = and, radical"],
  ["o", "'o' = of / from / he, radical"],
  ["awn", "'awn ni' = we'll go (mynd), radical"],
  ["ewch", "'ewch' = go (mynd), radical"],
  ["ola", "'ola' = last (olaf), radical"],
  ["deg", "'deg' = ten, radical"],
  ["fan", "'fan'na' = there, a fixed spoken form"],
  ["beth", "'beth' = what, radical ('beth bynnag' = anyway, fixed)"],
]);

/** Radicals the health texts may not contain but a mutated opener points to (irregular verb forms mostly), so the
 *  detector still sees 'wneith' as gwneith. Added to every lexicon. */
const KNOWN_RADICALS = ["gwneith", "gwnaiff", "gwnes", "gwnaeth", "gwnewch", "gwnawn", "gwna", "gwneud", "bydd", "byddwch",
  "medra", "medrwch", "medrith", "daw", "caiff", "cewch", "cawn", "cael", "basach", "basa", "glas", "gwyn", "dwfn", "galla", "gallwch"];

/**
 * ARAN'S 2026-12-04 RULING on the cs #973 review page (/d/6d5bfbd9), his "Y" to: "Keep 'bob amser' and 'ddwywaith y
 * dydd' mutated, change 'fwya un' and 'ddofn', and take the worker's advice on the rest?" These openers are the
 * spoken form itself when said alone: dropped-trigger questions ('Fedrwch chi?', 'Wnewch chi', 'Fasach chi') and
 * negatives ('Wna i ddim', 'Fydd o ddim', 'Chewch chi mo...'), 'Gynta,' with 'yn' dropped, and adverbial mutations
 * ('bob amser', 'Bob cam', 'ddwywaith y dydd', 'ddydd neu nos'). The MUTATED-STANDALONE stop-check lets them through.
 * NOT on it, so refused alone: 'fwya' (22.06b says 'mwya un' alone) and 'ddofn' (17.02a says 'dofn' alone).
 * (Was PENDING_ARAN until the ruling; cs #987.)
 */
const ARAN_KEPT_1204 = new Set(["wna", "wnewch", "wnawn", "wneith", "fydd", "fasach", "fedra", "fedrwch", "chewch", "gynta",
  "bob", "ddwywaith", "ddydd"]);

// nasal / aspirate digraphs -> radical initial
const NASAL = [["ngh", "c"], ["mh", "p"], ["nh", "t"], ["ng", "g"]];
const ASPIRATE = [["ch", "c"], ["ph", "p"], ["th", "t"]];

const normWord = (w) => String(w || "").toLowerCase().replace(/[’‘`´]/g, "'").replace(/^[^\p{L}']+|[^\p{L}']+$/gu, "").replace(/'.*$/, "");
const firstWord = (text) => normWord(String(text || "").trim().split(/\s+/)[0]);

/** Every radical this word could be a mutation of, with the mutation's kind. The word itself is not included. */
function radicalCandidates(word) {
  const w = normWord(word), out = [];
  if (!w) return out;
  for (const r of softRadicals(w)) if (r !== w) out.push({ radical: r, kind: "soft" });
  if (/^[lr]/.test(w) && !/^(ll|rh)/.test(w)) out.push({ radical: "g" + w, kind: "soft" }); // (g)las, (g)ras: g- drops

  for (const [m, r] of NASAL) if (w.startsWith(m)) { out.push({ radical: r + w.slice(m.length), kind: "nasal" }); break; }
  for (const [m, r] of ASPIRATE) if (w.startsWith(m)) { out.push({ radical: r + w.slice(m.length), kind: "aspirate" }); break; }
  return out;
}

/** Every word in a set of Welsh texts, normalised: the lexicon a radical must be found in. */
function lexiconOf(texts) {
  const lex = new Set(KNOWN_RADICALS);
  for (const t of texts) for (const w of String(t || "").split(/[\s—–,.;:?!"()]+/)) { const n = normWord(w); if (n) lex.add(n); }
  return lex;
}

/**
 * The item's opener, if it is a mutated form with no trigger before it in the item: {word, radical, kind}; else null.
 * A word that is itself in KEEP_AS_SPOKEN is never flagged. A radical must be a word the lexicon knows.
 */
function mutatedOpener(text, lexicon) {
  const w = firstWord(text);
  if (!w || KEEP_AS_SPOKEN.has(w)) return null;
  for (const c of radicalCandidates(w)) if (lexicon.has(c.radical)) return { word: w, ...c };
  return null;
}

const squash = (x) => String(x || "").toLowerCase().replace(/[^\p{L}' ]/gu, " ").replace(/\s+/g, " ").trim();

/**
 * The form a piece is said in ON ITS OWN — practised alone (schedule.cjs) and recorded alone (health-card.cjs).
 * Its in-sentence form `cy`, EXCEPT when that form opens on a mutation whose trigger is the piece before it and the
 * author gave the standalone form as introCy: then introCy. Exactly two shapes count, so introCy's other uses
 * (a contraction undone, a pronoun added for the intro) never change what is recorded:
 *   - introCy's first word is a radical of cy's first word, the rest the same ('ofyn' -> 'gofyn', 'bob dydd' -> 'pob dydd')
 *   - introCy is cy with its trigger put in front ('fedra i' -> 'mi fedra i')
 */
function standaloneCy(p) {
  if (!p) return "";
  if (!p.introCy) return p.cy || "";
  const a = squash(p.cy).split(" "), b = squash(p.introCy).split(" ");
  const restSame = a.slice(1).join(" ") === b.slice(1).join(" ");
  const tail = a[0].slice(normWord(a[0]).length); // a clitic kept on both: dorchi'ch -> torchi'ch
  if (restSame && radicalCandidates(a[0]).some((c) => c.radical + tail === b[0])) return p.introCy;
  if (b.length > a.length && b.slice(b.length - a.length).join(" ") === a.join(" ")) return p.introCy;
  return p.cy;
}

/**
 * The MUTATED-STANDALONE stop-check (scene-lib finish): every item of these sentences that would be SAID ALONE and
 * opens on a mutated word with no trigger — a new piece of a build of two or more pieces (said alone in its
 * standaloneCy form), and a build. Refuses rather than guesses: the author gives the piece its radical as introCy.
 * A word Aran has yet to rule on (PENDING_ARAN) passes, so the review page decides it, not this check.
 * sentences: [{builds: [{id, cy, duplicateOf?, pieces: [{cy, introCy?, revisitOf?}]}]}]; lexTexts: Welsh texts whose
 * words count as radicals. Returns error strings.
 */
function mutatedStandaloneErrors(sentences, lexTexts) {
  const lex = lexiconOf(lexTexts), errs = [];
  const hit = (text) => { const m = mutatedOpener(text, lex); return m && !ARAN_KEPT_1204.has(m.word) ? m : null; };
  for (const s of sentences) for (const b of s.builds) {
    if (b.duplicateOf) continue;
    const mb = hit(b.cy);
    if (mb) errs.push(`MUTATED-STANDALONE ${b.id} build opens '${mb.word}' (${mb.kind} of '${mb.radical}') with no trigger: '${b.cy}'`);
    if (b.pieces.length < 2) continue; // a one-piece build is said as the build
    b.pieces.forEach((p, i) => {
      if (p.revisitOf) return;
      const m = hit(standaloneCy(p));
      if (m) errs.push(`MUTATED-STANDALONE ${b.id}#${i + 1} piece said alone as '${standaloneCy(p)}' opens on ${m.kind} '${m.word}': give it introCy '${m.radical}…'`);
    });
  }
  return errs;
}

module.exports = { mutatedStandaloneErrors, KEEP_AS_SPOKEN, KNOWN_RADICALS, ARAN_KEPT_1204, radicalCandidates, lexiconOf, mutatedOpener, standaloneCy, firstWord, normWord };
