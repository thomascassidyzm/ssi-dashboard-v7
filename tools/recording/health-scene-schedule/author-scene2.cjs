#!/usr/bin/env node
// author-scene2.cjs: the hand-authored scene 2 proposal (North health pod, cym_n_for_eng, pod "health"), same shape
// as author-scene1.cjs. Only the health professional's lines are practised (scene 2: Nurse Siân's 9 lines; the patient's
// 9 are listened to). Text only.   node author-scene2.cjs [scene2-proposed.json]
//
// Built ON scene 1, never beside it (Aran's rules for scene 1, 2026-12-02, applied here unchanged):
//  - A piece scene 1 already introduced is a REVISIT (S1(...) below): it is taken from scene1-approved.json as Aran
//    approved it, its spoken intro included, and marked revisitOf. It is never introduced again.
//  - ZUT across both scenes: one English prompt -> one Welsh form. The check at the bottom reads scene 1 and scene 2
//    together and fails the run on a clash.
//  - Intros plain ("The Welsh for X is Y. Y."), via plain-intros.cjs. A short gloss only for the few in GLOSS below,
//    which go to the top of the review page for Aran to word himself (his wording wins, as with scene 1's seven).
//  - Standalone pieces unmutated: a piece met mutated in the sentence carries introCy (its standalone form).
"use strict";
const fs = require("fs");
const path = require("path");
const { plainIntro } = require("./plain-intros.cjs");

const here = (f) => path.join(__dirname, f);
const scene1 = JSON.parse(fs.readFileSync(here("scene1-approved.json"), "utf8"));
const lines2 = JSON.parse(fs.readFileSync(here("scene2-pod-lines.json"), "utf8"));
// RECAST (#864, Aran Y): the nurse is now Nyrs Rhys, but the live line text still says Siân until #893's wording pass
// applies. The nurse's lines are therefore read through recast(): her name Siân -> Rhys (patient lines are not practised).
const recast = (t) => t.replace(/Siân/g, "Rhys");
const lineText = Object.fromEntries(lines2.lines.map((l) => [l.id.split(":").pop(), { ...l, target_text: recast(l.target_text) }]));

const welshOf = (p) => p.introCy || p.cy;
const keyOf = (p) => `${p.en}|${welshOf(p)}`;

// scene 1's approved pieces, by English (ZUT means one English names one piece)
const s1ByEn = new Map();
const s1BuildOf = new Map();
for (const s of scene1.sentences) for (const b of s.builds) for (const p of b.pieces) {
  if (!s1ByEn.has(p.en)) { s1ByEn.set(p.en, p); s1BuildOf.set(p.en, b.id); }
}

// piece: (cy as in the sentence, en, introCy? standalone form if it differs, note?)
const P = (cy, en, introCy, note) => ({ cy, en, ...(introCy ? { introCy } : {}), ...(note ? { note } : {}) });
// a scene 1 piece met again: Aran's approved piece, optionally met in a different (mutated / contracted) form here
const S1 = (en, cyHere, note) => {
  const p = s1ByEn.get(en);
  if (!p) throw new Error(`no scene 1 piece for '${en}'`);
  const out = { cy: cyHere || p.cy, en: p.en, introCy: welshOf(p), intro: p.intro, revisitOf: s1BuildOf.get(en) };
  if (out.introCy === out.cy) delete out.introCy;
  if (note) out.note = note;
  return out;
};
const B = (id, cy, en, pieces, chains, extra = {}) => ({ id, cy, en, pieces, chains, ...extra });
const dupe = (b, of) => ({ ...b, id: null, duplicateOf: of });

// The few intros where the plain form would leave the meaning unclear (or might). key = "<en>|<Welsh as introduced>".
// [proposed gloss or null, why]. null = borderline: the default stays PLAIN and the gloss is only offered.
// Aran words these himself; his wording then goes into EXACT_INTROS like scene 1's seven.
const GLOSS = {
  "can|mi fedar": ["when you're saying someone else can", "'can' alone could be heard as 'I can' (mi fedra i) or 'can you' (fedrwch chi); this is the form for anyone else"],
  "that it's you|mai chi": ["when you're putting 'you' first to stress it", "'mai' only appears when you put something first for emphasis, like 'Dim Cymraeg ydy'"],
  "who's on|sy 'mlaen": ["as in on duty, on shift", "'who's on' alone could mean anything; here it is being at work today"],
  "look|ylwch": [null, "borderline: 'look' as in 'see?', pointing at something. Left plain; gloss offered"],
  "then|'ta": [null, "borderline: 'then' as in 'well then', not 'after that'. Left plain; gloss offered"],
};
const glossOffer = { "look|ylwch": "as in see? when you're pointing something out", "then|'ta": "tagged on the end, as in well then" };

// Aran's own spoken intros for four of the GLOSS pieces (review /d/7a6febf9, 2026-12-02), verbatim, spoken for every
// occurrence of the piece. Same mechanism as plain-intros.cjs EXACT_INTROS (scene 1). "that it's you|mai chi" is NOT here:
// Aran accepted the proposed gloss, so it keeps GLOSS's output. sy 'mlaen: his typed text lacked the opening quote before
// "is on duty"; restored here (commission #915). His intro says "is on" while the piece's English stays "who's on".
const EXACT_INTROS = {
  "who's on|sy 'mlaen": "The Welsh for is on, as in 'is on duty', is sydd ymlaen, which you'll often hear as sy 'mlaen. Sy 'mlaen. If you hear this in the middle of a sentence, it works like the English 'who's on'.",
  "look|ylwch": "The Welsh for look, as in order, as in 'look at that!', is ylwch. Ylwch.",
  "then|'ta": "The Welsh for then, if you're just tagging it on the end of a sentence as a casual throwaway, as in well then, is 'ta. 'Ta.",
  "can|mi fedar": "The Welsh for can, as in someone can, is mi fedar. Mi fedar.",
};

// shared scene 2 pieces (ZUT: reuse the same object everywhere)
const X = {
  helo: P("helô", "hello"),
  sianDwI: P("Rhys dw i", "I'm Rhys", null, "recast #864: the nurse is Nyrs Rhys"),
  unONyrsys: P("un o'r nyrsys", "one of the nurses"),
  syEdrych: P("sy'n edrych", "who's looking"),
  arEichOl: P("ar eich ôl chi", "after you", null, "Welsh wraps you round it, eich before and chi after, like 'eich pwysau gwaed chi'"),
  heddiw: P("heddiw", "today"),
  be: P("be", "what"),
  liciechChi: P("liciech chi", "would you like"),
  iMichGalw: P("i mi'ch galw chi", "me to call you"),
  tsiecio: P("tsiecio", "check"),
  manylion: P("manylion chi", "details", null, "the chi at the end goes with eich, so it isn't said in English (as 'pwysau gwaed chi')"),
  ddeud: P("ddeud", "say", "deud", "met as 'ddeud' after 'fedrwch chi' in the chain; introduced unmutated as 'deud'"),
  dyddiadGeni: P("dyddiad geni", "date of birth"),
  wrthaI: P("wrtha i", "to me"),
  maeO: P("mae o", "it's"),
  iwCofio: P("i'w cofio", "to remember"),
  dachChiAngen: P("dach chi angen", "you need"),
};
const helloBuild = () => B(null, "Helô — Rhys dw i", "Hello, I'm Rhys", [X.helo, X.sianDwI], ["hello, I'm Rhys"]);
const dobBuild = () => B(null, "Fedrwch chi ddeud eich dyddiad geni wrtha i?", "Can you tell me your date of birth?",
  [S1("can you"), X.ddeud, S1("your"), X.dyddiadGeni, X.wrthaI],
  ["can you say", "can you say your", "can you say your date of birth", "can you tell me your date of birth?"]);

const S = [];
const add = (id, line, cy, en, builds, notes = []) => {
  const live = lineText[line];
  if (!live || live.target_text.indexOf(cy.replace(/[.?]$/, "")) === -1) throw new Error(`${id}: '${cy}' is not in live line ${line}`);
  S.push({ id, line, speaker: live.speaker, cy, en, builds: builds.map((b, i) => ({ ...b, id: b.id || (builds.length > 1 ? id + "abcdefg"[i] : id) })), notes });
};

add("t01", "SC02-F01-S01", "Helô — Rhys dw i, un o'r nyrsys sy'n edrych ar eich ôl chi heddiw.", "Hello, I'm Rhys, one of the nurses looking after you today.",
  [helloBuild(),
   B(null, "un o'r nyrsys sy'n edrych ar eich ôl chi heddiw", "one of the nurses looking after you today",
     [X.unONyrsys, X.syEdrych, X.arEichOl, X.heddiw],
     ["one of the nurses who's looking", "one of the nurses who's looking after you", "one of the nurses looking after you today"])],
  ["2 builds, split at the comma.", "Chain English says 'who's looking' for 'sy'n edrych', like scene 1's 'sy'n siarad' = 'who speaks'; the full build drops 'who's' as natural English.",
   "RECAST (#864): 'Siân dw i' is now 'Rhys dw i' (nurse is Nyrs Rhys). Only that piece and this build's first chain change."]);

add("t02", "SC02-F01-S01", "Be ydy'ch enw chi, a be liciech chi i mi'ch galw chi?", "What's your name, and what would you like me to call you?",
  [B(null, "Be ydy'ch enw chi?", "What's your name?", [P("be ydy'ch enw chi", "what's your name")], []),
   B(null, "a be liciech chi i mi'ch galw chi?", "and what would you like me to call you?",
     [P("a be", "and what"), X.liciechChi, X.iMichGalw], ["and what would you like", "and what would you like me to call you?"])],
  ["2 builds at the comma.", "'be ydy'ch enw chi' is kept whole: cut up, 'ydy'ch enw chi' would need the intro 'The Welsh for is your name …'.", "'galw' (call) was introduced in scene 1; here it sits inside 'i mi'ch galw chi', which is kept whole because the 'ch (your) and chi wrap round it."]);

add("t03", "SC02-F01-S03", "Braf eich cyfarfod chi, Wil.", "Lovely to meet you, Wil.",
  [B(null, "Braf eich cyfarfod chi", "Lovely to meet you", [P("braf eich cyfarfod chi", "lovely to meet you")], [])],
  ["One piece, kept whole: 'braf' alone would be a third Welsh word for an English already taken ('lovely' = 'yn hyfryd', 'nice' = 'yn glên' in scene 1).",
   "The patient's name 'Wil' is left out of the build (a name needs no practice, and the recast makes him Gwen). The pod line keeps it."]);

add("t04", "SC02-F01-S03", "Mae gen i chydig o jobsys bach i'w gneud efo chi bore 'ma, os ydy hynny'n iawn.", "I've got a few little jobs to do with you this morning, if that's okay.",
  [B(null, "Mae gen i chydig o jobsys bach i'w gneud", "I've got a few little jobs to do",
     [P("mae gen i", "I've got"), S1("a few"), P("jobsys", "jobs"), P("bach", "little"), P("i'w gneud", "to do")],
     ["I've got a few", "I've got a few jobs", "I've got a few little jobs", "I've got a few little jobs to do"]),
   B(null, "efo chi bore 'ma, os ydy hynny'n iawn", "with you this morning, if that's okay",
     [P("efo chi", "with you"), P("bore 'ma", "this morning"), S1("if that's okay")],
     ["with you this morning", "with you this morning, if that's okay"])],
  ["2 builds, split after 'i'w gneud'. One build would be 8 pieces.", "Welsh puts 'bach' after 'jobsys', so C3 is 'a few jobs' and C4 'a few little jobs' (as scene 1's 'tsiecs sydyn').",
   "Chain English 'if that's okay' (pod English 'if that's alright'), as in scene 1."]);

add("t05", "SC02-F01-S05", "Gynta, dw i jyst angen tsiecio'ch manylion chi.", "First, I just need to check your details.",
  [B(null, "Gynta, dw i jesd angen tsiecio'ch manylion chi", "First, I just need to check your details",
     [S1("first", "gynta"), S1("I just need"), X.tsiecio, S1("your", null, "said 'tsiecio'ch' (vowel + eich contracts)"), X.manylion],
     ["first, I just need", "first, I just need to check", "first, I just need to check your", "first, I just need to check your details"])],
  ["POD TEXT, for you: the pod line says 'jyst'. The build uses 'jesd' (your ruling), as scene 1's s17 did; the pod line and its recording are not touched here.",
   "Same opening as scene 1's s17 ('Gynta, dw i jesd angen …'): every piece but two is a revisit."]);

add("t06", "SC02-F01-S05", "Fedrwch chi ddeud eich dyddiad geni wrtha i?", "Can you tell me your date of birth?",
  [dobBuild()],
  ["Welsh says 'say your date of birth to me', so the chain says 'can you say …' and the last step is 'can you tell me your date of birth?'.",
   "'deud' (say) is new as a piece of its own; scene 1 met it only inside 'dw i'n deud', 'deudwch wrtha i' and 'ac mi ddeuda i'."]);

add("t07", "SC02-F02-S01", "Helô — Rhys dw i, un o'r nyrsys sy 'mlaen heddiw.", "Hello, I'm Rhys, one of the nurses on today.",
  [dupe(helloBuild(), "t01a"),
   B(null, "un o'r nyrsys sy 'mlaen heddiw", "one of the nurses on today",
     [X.unONyrsys, P("sy 'mlaen", "who's on"), X.heddiw], ["one of the nurses who's on", "one of the nurses on today"])],
  ["t07a is word for word t01a: a revisit of t01a, not a rebuild (your scene 1 rule)."]);

add("t08", "SC02-F02-S01", "A chithau?", "And you?",
  [B(null, "A chithau?", "And you?", [P("a chithau", "and you", null, "contains its trigger: 'a' changes chithau's c to ch")], [])],
  ["One piece. Pod English 'And you are?'; the build says 'And you?', which is what the Welsh says."]);

add("t09", "SC02-F02-S03", "Mae o ar fy mathodyn i, ylwch.", "It's on my badge, look.",
  [B(null, "Mae o ar fy mathodyn i, ylwch", "It's on my badge, look",
     [X.maeO, P("ar", "on"), P("fy mathodyn i", "my badge", null, "contains its trigger: 'fy' nasalises bathodyn to mathodyn inside the piece"), P("ylwch", "look")],
     ["it's on", "it's on my badge", "it's on my badge, look"])],
  ["The pod line starts with the name on its own ('Siân.'); a name alone is not built. It reads 'Rhys.' with the recast."]);

add("t10", "SC02-F02-S03", "Peidiwch â phoeni — mae 'na lot ohonan ni i'w cofio.", "Don't worry, there's a lot of us to remember.",
  [B(null, "Peidiwch â phoeni", "Don't worry",
     [P("peidiwch â", "don't"), P("phoeni", "worry", "poeni", "met as 'phoeni' after 'â' in the chain; introduced unmutated as 'poeni'")], ["don't worry"]),
   B(null, "mae 'na lot ohonan ni i'w cofio", "there's a lot of us to remember",
     [P("mae 'na", "there's"), P("lot", "a lot"), P("ohonan ni", "of us"), X.iwCofio],
     ["there's a lot", "there's a lot of us", "there's a lot of us to remember"])],
  ["2 builds at the dash.", "'peidiwch â' is introduced as 'don't' (it carries on to 'peidiwch â poeni', 'peidiwch â symud' …); own wording could keep 'peidiwch â phoeni' whole as 'don't worry'."]);

add("t11", "SC02-F02-S05", "Enw da i'w gofio, 'ta.", "A good name to remember, then.",
  [B(null, "Enw da i'w gofio, 'ta", "A good name to remember, then",
     [P("enw", "name"), S1("good"), P("i'w gofio", "to remember", "i'w cofio", "met as 'i'w gofio' (its, after a masculine word like enw, softens cofio); introduced as 'i'w cofio' in t10"), P("'ta", "then")],
     ["a good name", "a good name to remember", "a good name to remember, then"])],
  ["ZUT: 'to remember' is 'i'w cofio' in t10 and 'i'w gofio' here (their / its). Proposed as one piece met in two forms, like scene 1's 'pob dim' / 'bob dim'. Own wording if you'd rather they were two pieces with different English."]);

add("t12", "SC02-F02-S05", "Cyn i ni ddechra — oes 'na rywbeth dach chi angen?", "Before we start, is there something you need?",
  [B(null, "Cyn i ni ddechra", "Before we start", [P("cyn i ni", "before we"), S1("start", "ddechra")], ["before we start"]),
   B(null, "oes 'na rywbeth dach chi angen?", "is there something you need?",
     [P("oes 'na", "is there"), S1("something", "rywbeth", "met as 'rywbeth' after 'oes 'na'; introduced in scene 1 as 'rhywbeth'"), X.dachChiAngen],
     ["is there something", "is there something you need?"])],
  ["2 builds at the dash.", "English says 'something' (pod 'anything') because 'rhywbeth' is 'something' in scene 1 and 'any' is 'unrhyw'."]);

add("t13", "SC02-F02-S05", "Dŵr, clustog arall?", "Water, another pillow?",
  [B(null, "Dŵr, clustog arall?", "Water, another pillow?", [P("dŵr", "water"), P("clustog", "pillow"), P("arall", "another")], ["water, a pillow", "water, another pillow?"])],
  ["Welsh puts 'arall' after 'clustog', so C2 is 'a pillow' and C3 'another pillow'."]);

add("t14", "SC02-F03-S01", "Helô — Rhys dw i, a fi sy'n edrych ar eich ôl chi heddiw.", "Hello, I'm Rhys, and I'm the one looking after you today.",
  [dupe(helloBuild(), "t01a"),
   B(null, "a fi sy'n edrych ar eich ôl chi heddiw", "and it's me who's looking after you today",
     [P("a fi", "and it's me"), X.syEdrych, X.arEichOl, X.heddiw],
     ["and it's me who's looking", "and it's me who's looking after you", "and it's me who's looking after you today"])],
  ["t14a is word for word t01a: a revisit, not a rebuild.", "Build English 'and it's me who's looking after you today' (pod 'I'm looking after you today'), so the English carries the Welsh 'fi' put first."]);

add("t15", "SC02-F03-S01", "Be liciech chi i mi'ch galw chi?", "What would you like me to call you?",
  [B(null, "Be liciech chi i mi'ch galw chi?", "What would you like me to call you?", [X.be, X.liciechChi, X.iMichGalw], ["what would you like", "what would you like me to call you?"])],
  ["'liciech chi' and 'i mi'ch galw chi' met in t02; 'be' (what) is new here."]);

add("t16", "SC02-F03-S03", "Dw i yma tan wyth heno, felly dach chi'n sownd efo fi.", "I'm here till eight tonight, so you're stuck with me.",
  [B(null, "Dw i yma tan wyth heno", "I'm here till eight tonight",
     [S1("I am"), S1("here"), P("tan", "till"), P("wyth", "eight"), P("heno", "tonight")],
     ["I'm here", "I'm here till", "I'm here till eight", "I'm here till eight tonight"]),
   B(null, "felly dach chi'n sownd efo fi", "so you're stuck with me",
     [S1("so"), S1("you are"), P("yn sownd", "stuck", null, "said 'chi'n sownd' after 'dach chi' (vowel + yn contracts)"), P("efo fi", "with me")],
     ["so you're", "so you're stuck", "so you're stuck with me"])],
  ["2 builds at the comma."]);

add("t17", "SC02-F03-S03", "Ac os dydw i ddim o gwmpas, mi fedar unrhyw un o'r tîm eich helpu chi.", "And if I'm not around, any of the team can help you.",
  [B(null, "Ac os dydw i ddim o gwmpas", "And if I'm not around", [S1("and if"), P("dydw i ddim", "I'm not"), P("o gwmpas", "around")], ["and if I'm not", "and if I'm not around"]),
   B(null, "mi fedar unrhyw un o'r tîm eich helpu chi", "any one of the team can help you",
     [P("mi fedar", "can"), P("unrhyw un", "any one"), P("o'r tîm", "of the team"), P("eich helpu chi", "help you")],
     ["any one can", "any one of the team can", "any one of the team can help you"])],
  ["2 builds at the comma.", "Welsh says 'can any one of the team help you', so the chain is authored English ('any one can' …), not the pieces glued.",
   "English 'around' (pod 'about') for 'o gwmpas'.", "'mi fedar' is on the gloss list at the top."]);

add("t18", "SC02-F03-S05", "A, mae o'n hedfan.", "Ah, it's flying by.",
  [B(null, "Mae o'n hedfan", "It's flying by", [X.maeO, P("yn hedfan", "flying", null, "said 'o'n hedfan' after 'mae o' (vowel + yn contracts)")], ["it's flying by"])],
  ["The opening 'A,' (ah) is a sound, not a word: left out of the build."]);

add("t19", "SC02-F03-S05", "Reit — fedrwch chi ddeud eich dyddiad geni wrtha i, i mi fod yn siŵr mai chi ydy'r person iawn?", "Right, can you tell me your date of birth, so I can be sure you're the right person?",
  [dupe(dobBuild(), "t06"),
   B(null, "i mi fod yn siŵr mai chi ydy'r person iawn?", "so I can be sure you're the right person?",
     [P("i mi fod yn siŵr", "so I can be sure", null, "contains its trigger: 'i mi' softens bod to fod inside the piece"),
      P("mai chi", "that it's you"), S1("is", "ydy", "said 'ydy'r' before 'y person iawn'"), P("y person iawn", "the right person")],
     ["so I can be sure that it's you", "so I can be sure that it is you", "so I can be sure you're the right person?"])],
  ["t19a is t06 word for word once 'Reit —' (a scene 1 revisit) is left off: a revisit of t06, not a rebuild. Own wording could make it a 6-piece build with 'reit' first.",
   "'ydy' (is) is scene 1's, with your own intro; here it comes after 'mai chi' exactly as after 'Dim Cymraeg'.",
   "'y person iawn' is kept whole: 'iawn' alone is 'very' (scene 1), so 'right' never stands alone for it ('right' is 'reit')."]);

// ---- checks ---------------------------------------------------------------------------------------------------
// chains: C2..Cn, so one fewer than pieces
const errs = [];
for (const s of S) for (const b of s.builds) if (b.chains.length !== Math.max(0, b.pieces.length - 1)) errs.push(`${b.id} chains ${b.chains.length} pieces ${b.pieces.length}`);
// tiling: the pieces, in order, make the build (contractions 'n / 'ch / 'r undone on both sides)
const norm = (x) => x.toLowerCase().replace(/[—,:?.!]/g, " ").replace(/'n /g, " yn ").replace(/'ch /g, " eich ").replace(/(\S)'r /g, "$1 y ").replace(/\s+/g, " ").trim();
for (const s of S) for (const b of s.builds) {
  const j = norm(b.pieces.map((p) => p.cy).join(" ")), c = norm(b.cy);
  if (j !== c) errs.push(`TILE ${b.id} | ${j} | ${c}`);
  // the pod's 'jyst' is built as 'jesd' (Aran's ruling), so the two count as one word here
  if (!norm(s.cy).replace(/\bjyst\b/g, "jesd").includes(c)) errs.push(`BUILD-NOT-IN-SENTENCE ${b.id}`);
}
// ZUT across scenes 1 and 2: one English piece -> one Welsh form (as introduced)
const zut = new Map();
const addZ = (p, where) => { const k = p.en.toLowerCase(); (zut.get(k) || zut.set(k, new Map()).get(k)).set(welshOf(p), where); };
for (const s of scene1.sentences) for (const b of s.builds) for (const p of b.pieces) addZ(p, "scene 1 " + b.id);
for (const s of S) for (const b of s.builds) for (const p of b.pieces) addZ(p, b.id);
for (const [k, v] of zut) if (v.size > 1) errs.push(`ZUT '${k}' -> ${[...v].map(([w, at]) => `${w} (${at})`).join(" / ")}`);
// a new scene 2 piece whose English is already a scene 1 piece must be a revisit (no repeat intros)
for (const s of S) for (const b of s.builds) for (const p of b.pieces) if (!p.revisitOf && s1ByEn.has(p.en)) errs.push(`REPEAT-INTRO ${b.id} '${p.en}' is scene 1's: use S1()`);
for (const k of Object.keys(EXACT_INTROS)) if (!S.some((s) => s.builds.some((b) => b.pieces.some((p) => keyOf(p) === k)))) errs.push(`EXACT ${k} matches no piece`);
for (const k of Object.keys(GLOSS)) if (!S.some((s) => s.builds.some((b) => b.pieces.some((p) => keyOf(p) === k)))) errs.push(`GLOSS ${k} matches no piece`);
if (errs.length) { console.error(errs.join("\n")); process.exit(1); }

// intros: revisits keep scene 1's spoken intro (never spoken again in scene 2, the schedule replays nothing new);
// new pieces get the plain intro, or the proposed short gloss for GLOSS keys with a gloss
const cap = (x) => x.replace(/^./, (c) => c.toUpperCase());
for (const s of S) for (const b of s.builds) for (const p of b.pieces) {
  if (p.revisitOf) continue;
  const g = GLOSS[keyOf(p)];
  if (EXACT_INTROS[keyOf(p)]) { p.intro = EXACT_INTROS[keyOf(p)]; p.exactIntro = true; if (g) p.glossCall = { proposed: g[0], why: g[1], superseded: "Aran's exact intro" }; continue; }
  p.intro = g && g[0] ? `The Welsh for ${p.en}, ${g[0]}, is ${welshOf(p)}. ${cap(welshOf(p))}.` : plainIntro(p);
  if (g) { p.glossCall = { proposed: p.intro, why: g[1], ...(g[0] ? {} : { offered: `The Welsh for ${p.en}, ${glossOffer[keyOf(p)]}, is ${welshOf(p)}. ${cap(welshOf(p))}.` }) }; }
}

const out = {
  scene: 2, podId: "cym_n_for_eng:health",
  readFrom: lines2.readFrom,
  practisedSpeaker: [...new Set(S.map((s) => s.speaker))].join(", "),
  status: "proposed", sentences: S,
};
if (require.main === module) {
  fs.writeFileSync(process.argv[2] || here("scene2-proposed.json"), JSON.stringify(out, null, 1) + "\n");
  const all = S.flatMap((s) => s.builds), pcs = all.flatMap((b) => b.pieces);
  console.log("sentences", S.length, "builds", all.length, "(revisit builds", all.filter((b) => b.duplicateOf).length + ")", "pieces", pcs.length, "revisit pieces", pcs.filter((p) => p.revisitOf).length);
}
module.exports = { out };
