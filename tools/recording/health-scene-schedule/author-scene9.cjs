#!/usr/bin/env node
// author-scene9.cjs: the hand-authored scene 9 proposal (North health pod, cym_n_for_eng, pod "health"): Nyrs Rhys gets
// Gwen Hughes up for a little walk (dizziness, fear of falling). Only Nyrs Rhys's 9 lines are practised; Gwen's 9 are
// listened to. Built through scene-lib.cjs on every earlier scene that has a file. Scenes 5-8 had no proposal when this
// was written, so re-run this once they exist (their pieces may turn some new pieces here into revisits).
// Text only.   node author-scene9.cjs [scene9-proposed.json]
"use strict";
const A = require("./scene-lib.cjs").scene(9);
const { P, R, B, add, flag } = A;
// one object per new piece (so a piece met twice in this scene is the same piece, one Welsh per English)
const M = {};
const Q = (cy, en, introCy, note) => (M[`${en}|${introCy || cy}`] ||= P(cy, en, introCy, note));

const GLOSS = {};
const glossOffer = {};

const walk = () => B("Wnawn ni'ch codi chi am dro bach", "Shall we get you up for a little walk",
  [R("shall we"), Q("eich codi chi", "get you up", null, "said 'wnawn ni'ch codi chi'; eich … chi wraps round codi"),
   Q("am dro bach", "for a little walk", null, "kept whole; contains its trigger: am softens tro")],
  ["shall we get you up", "shall we get you up for a little walk"]);
const arm = () => B("Gafaelwch yn fy mraich i", "Hold onto my arm",
  [Q("gafaelwch yn", "hold onto"), Q("fy mraich i", "my arm", null, "contains its trigger: fy changes braich to mraich; fy … i wraps round, as 'fy mathodyn i'")],
  ["hold onto my arm"]);
const takeTime = () => Q("cymrwch eich amser", "take your time", null, "kept whole: 'take' alone is cymryd (scene 1), so the command form stays inside the idiom");
const door = () => B("At y drws ac yn ôl heddiw", "To the door and back today",
  [Q("at y drws", "to the door"), R("and"), R("back"), R("today")],
  ["to the door and", "to the door and back", "to the door and back today"]);
const noOverdo = () => B("dim gorwneud hi", "no overdoing it", [Q("dim gorwneud hi", "no overdoing it", null, "kept whole")], []);
const wont = () => Q("wna i ddim", "I won't", null, "the negative starts mutated, as 'ddeuda i ddim' (scene 3)");

add("01", "SC09-F01-S01", "Wnawn ni'ch codi chi am dro bach?", "Shall we get you up for a little walk?", [walk()]);

add("02", "SC09-F01-S01", "Cymrwch eich amser — dim brys.", "Take your time, no rush.",
  [B("Cymrwch eich amser — dim brys", "Take your time, no rush", [takeTime(), Q("dim brys", "no rush")], ["take your time, no rush"])]);

add("03", "SC09-F01-S01", "Gafaelwch yn fy mraich i.", "Hold onto my arm.", [arm()]);

add("04", "SC09-F01-S03", "Da iawn.", "Very good.",
  [B("Da iawn", "Very good", [R("good"), R("very")], ["very good"])],
  ["English 'very good' (pod 'Good'): it is what 'da iawn' says."]);

add("05", "SC09-F01-S03", "Yn ara deg rŵan — steddwch ar ochr y gwely gynta, ac mi adawn ni i'ch pen chi ddal i fyny efo chi.",
  "Nice and slow now, sit on the edge of the bed first, and we'll let your head catch up with you.",
  [B("Yn ara deg rŵan", "Slowly now", [Q("yn ara deg", "slowly", null, "kept whole"), R("now")], ["slowly now"]),
   B("steddwch ar ochr y gwely gynta", "sit on the edge of the bed first",
     [Q("steddwch", "sit"), Q("ar ochr y gwely", "on the edge of the bed", null, "kept whole"), R("first", "gynta")],
     ["sit on the edge of the bed", "sit on the edge of the bed first"]),
   B("ac mi adawn ni i'ch pen chi ddal i fyny efo chi", "and we'll let your head catch up with you",
     [R("and"), Q("mi adawn ni", "we'll let", null, "contains its trigger: mi softens gadawn"),
      Q("i'ch pen chi", "your head", null, "the 'i' belongs to 'let' (gadael i …)"),
      Q("ddal i fyny", "catch up", "dal i fyny", "met as 'ddal' after 'i'ch pen chi'; introduced unmutated"), R("with you")],
     ["and we'll let", "and we'll let your head", "and we'll let your head catch up", "and we'll let your head catch up with you"])],
  ["3 builds, at the dash and at 'ac'.", "English 'slowly now' (pod 'Nice and slow now')."]);

add("06", "SC09-F01-S05", "Cymrwch yr holl amser dach chi ei angen.", "Take all the time you need.",
  [B("Cymrwch yr holl amser dach chi ei angen", "Take all the time you need",
     [Q("cymrwch yr holl amser", "take all the time", null, "kept whole, as 'take your time'"),
      Q("dach chi ei angen", "that you need", null, "'you need' is 'dach chi angen' (scene 2); here ei (it) comes in")],
     ["take all the time you need"])]);

add("07", "SC09-F01-S05", "Does 'na ddim gwobr am ruthro.", "There's no prize for rushing.",
  [B("Does 'na ddim gwobr am ruthro", "There's no prize for rushing",
     [Q("does 'na ddim", "there's no"), Q("gwobr", "prize"), Q("am ruthro", "for rushing", null, "contains its trigger: am softens rhuthro")],
     ["there's no prize", "there's no prize for rushing"])]);

add("08", "SC09-F01-S05", "Barod? Ffwrdd â ni.", "Ready? Off we go.",
  [B("Barod", "Ready", [Q("barod", "ready")], []),
   B("Ffwrdd â ni", "Off we go", [Q("ffwrdd â ni", "off we go", null, "kept whole: an idiom")], [])],
  ["2 builds."]);

add("09", "SC09-F02-S01", "Wnawn ni'ch codi chi am dro bach?", "Shall we get you up for a little walk?", [walk()], ["Word for word 9.01: a revisit."]);
add("10", "SC09-F02-S01", "Gafaelwch yn fy mraich i.", "Hold onto my arm.", [arm()], ["Word for word 9.03: a revisit."]);

add("11", "SC09-F02-S03", "Mae hynna werth ei wybod.", "That's worth knowing.",
  [B("Mae hynna werth ei wybod", "That's worth knowing",
     [R("that's"), Q("werth ei wybod", "worth knowing", null, "kept whole: 'worth its knowing'; contains its trigger")], ["that's worth knowing"])]);

add("12", "SC09-F02-S03", "Steddwch yn ôl i lawr am funud.", "Sit back down a minute.",
  [B("Steddwch yn ôl i lawr am funud", "Sit back down for a minute",
     [Q("steddwch", "sit"), R("back"), R("down"), Q("am funud", "for a minute", null, "contains its trigger: am softens munud")],
     ["sit back", "sit back down", "sit back down for a minute"])]);

add("13", "SC09-F02-S03", "Mi fedar penysgafnder wrth sefyll fod yn sgil y tabledi, neu jyst gorwedd yn rhy hir — mi wna i tsiecio'ch pwysau gwaed chi'n eistedd ac yn sefyll.",
  "Dizziness when you stand can be because of the tablets, or just lying down too long, I'll check your blood pressure sitting and standing.",
  [B("Mi fedar penysgafnder wrth sefyll fod yn sgil y tabledi", "Dizziness when you stand can be because of the tablets",
     [R("can"), Q("penysgafnder", "dizziness"), Q("wrth sefyll", "when you stand", null, "wrth + verb: while standing"),
      Q("fod", "be", "bod", "met as 'fod' after the subject; introduced unmutated"), Q("yn sgil", "because of"), Q("y tabledi", "the tablets")],
     ["dizziness can", "dizziness when you stand can", "dizziness when you stand can be", "dizziness when you stand can be because of", "dizziness when you stand can be because of the tablets"]),
   B("neu jesd gorwedd yn rhy hir", "or just lying down too long",
     [R("or"), R("just"), Q("gorwedd", "lying down"), Q("yn rhy hir", "too long")],
     ["or just", "or just lying down", "or just lying down too long"]),
   B("mi wna i tsiecio'ch pwysau gwaed chi", "I'll check your blood pressure",
     [Q("mi wna i", "I'll", null, "scene 1's 'y gwna i' (I will) as a plain statement"), R("check"), R("your", "eich", "said 'tsiecio'ch'"), R("blood pressure")],
     ["I'll check", "I'll check your", "I'll check your blood pressure"]),
   B("yn eistedd ac yn sefyll", "sitting and standing",
     [Q("yn eistedd", "sitting", null, "said 'chi'n eistedd'"), R("and"), Q("yn sefyll", "standing")],
     ["sitting and", "sitting and standing"])],
  ["4 builds: at the comma, the dash, and before 'yn eistedd' (one build would be 7 pieces).",
   "POD TEXT: the pod says 'jyst'; the build uses 'jesd' (your ruling). Same in 9.19.",
   "Welsh says 'can dizziness when standing be': the chain starts 'dizziness can'."]);

add("14", "SC09-F02-S05", "Mi gymrwn ni hi'n ara deg iawn 'ta, a wna i ddim eich gollwng chi.", "We'll take it very slowly then, and I won't let go of you.",
  [B("Mi gymrwn ni hi'n ara deg iawn 'ta", "We'll take it very slowly then",
     [Q("mi gymrwn ni hi", "we'll take it", null, "kept whole: hi is 'it' here, as 'mi fedar hi' (scene 3); contains its trigger"),
      Q("yn ara deg", "slowly", null, "kept whole"), R("very"), R("then")],
     ["we'll take it slowly", "we'll take it very slowly", "we'll take it very slowly then"]),
   B("a wna i ddim eich gollwng chi", "and I won't let go of you",
     [R("and", "a", "'a' before a consonant"), wont(), Q("eich gollwng chi", "let go of you", null, "eich … chi wraps round gollwng")],
     ["and I won't", "and I won't let go of you"])],
  ["2 builds at the comma.", "English 'very slowly then' (pod 'Then we'll take it extra slow'), so the English follows the Welsh."]);

add("15", "SC09-F02-S05", "At y drws ac yn ôl heddiw, dim gorwneud hi.", "To the door and back today, no overdoing it.",
  [door(), noOverdo()],
  ["2 builds at the comma.", "English 'no overdoing it' (pod 'nothing heroic'): it is what the Welsh says."]);

add("16", "SC09-F03-S01", "Wnawn ni'ch codi chi am dro bach?", "Shall we get you up for a little walk?", [walk()], ["Word for word 9.01: a revisit."]);

add("17", "SC09-F03-S01", "Cymrwch eich amser.", "Take your time.",
  [B("Cymrwch eich amser", "Take your time", [takeTime()], [])]);

add("18", "SC09-F03-S03", "Dw i'n eich dal chi, dw i'n gaddo — wna i ddim gollwng.", "I'm holding you, I promise, I won't let go.",
  [B("Dw i'n eich dal chi, dw i'n gaddo", "I'm holding you, I promise",
     [R("I am"), Q("yn eich dal chi", "holding you", null, "said 'dw i'n eich dal chi'"), R("I promise")],
     ["I'm holding you", "I'm holding you, I promise"]),
   B("wna i ddim gollwng", "I won't let go", [wont(), Q("gollwng", "let go", null, "scene 4 met 'yn gollwng' (letting go)")], ["I won't let go"])],
  ["2 builds at the dash.", "English 'I'm holding you' (pod 'I've got you'): 'I've got' is 'mae gen i' (scene 1)."]);

add("19", "SC09-F03-S03", "Ac mi awn ni jyst at y drws ac yn ôl.", "And we'll just go to the door and back.",
  [B("Ac mi awn ni jesd at y drws ac yn ôl", "And we'll just go to the door and back",
     [R("and"), Q("mi awn ni", "we'll go"), R("just"), Q("at y drws", "to the door"), R("and"), R("back")],
     ["and we'll go", "and we'll just go", "and we'll just go to the door", "and we'll just go to the door and", "and we'll just go to the door and back"])]);

add("20", "SC09-F03-S03", "Dim gorwneud hi.", "No overdoing it.", [noOverdo()], ["Word for word 9.15b: a revisit."]);

add("21", "SC09-F03-S05", "Bob cam.", "Every step.",
  [B("Bob cam", "Every step", [Q("bob cam", "every step", "pob cam", "met as 'bob cam' (softened, as 'bob dydd'); introduced unmutated")], [])]);

add("22", "SC09-F03-S05", "Da iawn chi — mae hynna'n bellach na ddoe.", "Well done, you, that's further than yesterday.",
  [B("Da iawn chi", "Well done", [Q("da iawn chi", "well done", null, "kept whole: an idiom ('very good you')")], []),
   B("mae hynna'n bellach na ddoe", "that's further than yesterday",
     [R("that's"), Q("yn bellach", "further", null, "said 'hynna'n bellach'; contains its trigger: yn softens pellach"),
      Q("na ddoe", "than yesterday", null, "contains its trigger: na softens doe, as 'na fi' (than me)")],
     ["that's further", "that's further than yesterday"])],
  ["2 builds at the dash."]);

add("23", "SC09-F03-S05", "Mi wnawn ni o eto ar ôl te.", "We'll do it again after tea.",
  [B("Mi wnawn ni o eto ar ôl te", "We'll do it again after tea",
     [R("we'll"), R("it again"), R("after"), Q("te", "tea")],
     ["we'll do it again", "we'll do it again after", "we'll do it again after tea"])],
  ["'mi wnawn ni' (we'll) carries the 'do': the chain says 'we'll do it again'."]);

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
