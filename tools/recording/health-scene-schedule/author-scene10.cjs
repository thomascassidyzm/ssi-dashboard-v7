#!/usr/bin/env node
// author-scene10.cjs: the hand-authored scene 10 proposal (North health pod, cym_n_for_eng, pod "health"): Nyrs Rhys pops
// in on Gwen Hughes (water, pillow, the time, visitors, the toilet). Only Nyrs Rhys's 9 lines are practised; Gwen's 9 are
// listened to. Built through scene-lib.cjs on every earlier scene that has a file (scenes 5-8 had none when written:
// re-run once they exist). Text only.   node author-scene10.cjs [scene10-proposed.json]
"use strict";
const A = require("./scene-lib.cjs").scene(10);
const { P, R, B, add, flag } = A;
const M = {};
const Q = (cy, en, introCy, note) => (M[`${en}|${introCy || cy}`] ||= P(cy, en, introCy, note));

const GLOSS = {
  "going on|ymlaen": [null, "borderline: 'on' is 'ar' (scene 2), so ymlaen here (visiting is on till eight) is 'going on'. Left plain; gloss offered"],
};
const glossOffer = { "going on|ymlaen": "as in visiting's on till eight" };

const popIn = () => [R("just"), Q("picio", "popping", null, "scene 4's 'mi bicia i' (I'll pop) is the same verb"), R("in")];
const seeYou = () => B("Jesd picio i mewn i'ch gweld chi", "Just popping in to see you",
  [...popIn(), Q("i'ch gweld chi", "to see you", null, "eich … chi wraps round gweld (see)")],
  ["just popping", "just popping in", "just popping in to see you"]);
const comfy = () => B("Dach chi'n gyfforddus", "Are you comfortable", [R("you are"), R("comfortable")], ["are you comfortable"]);
const toilet = () => B("Dach chi angen y tŷ bach", "Do you need the toilet",
  [R("you need"), Q("y tŷ bach", "the toilet", null, "kept whole: 'the little house'")], ["do you need the toilet"]);
const fetch = () => B("Ga i nôl rhywbeth i chi", "Can I fetch you something",
  [Q("ga i", "can I", null, "contains its trigger: the question softens 'cael'"), Q("nôl", "fetch"), R("something"), R("you")],
  ["can I fetch", "can I fetch something", "can I fetch you something"]);
const beforeIGo = () => [Q("cyn i mi", "before I", null, "the twin of scene 1's 'cyn i ni' (before we)"), R("go", "fynd")];
const ofCourse = () => B("Wrth gwrs", "Of course", [R("of course")], []);

add("01", "SC10-F01-S01", "Jyst picio i mewn i'ch gweld chi.", "Just popping in to see you.", [seeYou()],
  ["POD TEXT: the pod says 'jyst'; the build uses 'jesd' (your ruling). Same in 10.10 and 10.16."]);
add("02", "SC10-F01-S01", "Dach chi'n gyfforddus?", "Are you comfortable?", [comfy()]);
add("03", "SC10-F01-S01", "Dach chi angen y tŷ bach?", "Do you need the toilet?", [toilet()]);
add("04", "SC10-F01-S01", "Ga i nôl rhywbeth i chi cyn i mi fynd?", "Can I fetch you something before I go?",
  [fetch(), B("cyn i mi fynd", "before I go", beforeIGo(), ["before I go"])],
  ["2 builds.", "English 'fetch' (pod 'get'): nôl is fetch; 'get' would ask for cael."]);

add("05", "SC10-F01-S03", "Wrth gwrs.", "Of course.", [ofCourse()]);
add("06", "SC10-F01-S03", "Dŵr gynta — a dewch i ni sortio'r clustog 'ma'n iawn tra dw i yma.", "Water first, and let's sort this pillow out properly while I'm here.",
  [B("Dŵr gynta", "Water first", [R("water"), R("first", "gynta")], ["water first"]),
   B("a dewch i ni sortio'r clustog 'ma'n iawn", "and let's sort this pillow out properly",
     [R("and", "a", "'a' before a consonant"), Q("dewch i ni sortio", "let's sort", null, "kept whole like 'dewch i ni ddechra' (let's start)"),
      Q("y clustog 'ma", "this pillow", null, "said 'sortio'r clustog 'ma'; y … 'ma wraps round, as 'y gloch 'ma'"),
      R("fine", "yn iawn", "said ''ma'n iawn'; here it means 'properly'")],
     ["and let's sort", "and let's sort this pillow", "and let's sort this pillow out properly"]),
   B("tra dw i yma", "while I'm here", [Q("tra", "while"), R("I am"), R("here")], ["while I'm", "while I'm here"])],
  ["3 builds, at the dash and before 'tra'.", "'yn iawn' is scene 4's 'fine'; the chain says 'properly'."]);
add("07", "SC10-F01-S03", "Pwyswch ymlaen i mi am eiliad.", "Lean forward for me a second.",
  [B("Pwyswch ymlaen i mi am eiliad", "Lean forward for me a second",
     [Q("pwyswch ymlaen", "lean forward", null, "kept whole: pwyswch alone is 'press' (scene 3)"), R("for me"), Q("am eiliad", "for a second")],
     ["lean forward for me", "lean forward for me a second"])]);

add("08", "SC10-F01-S05", "Reit — dach chi wedi'ch sortio.", "Right, you're sorted.",
  [B("Reit — dach chi wedi'ch sortio", "Right, you're sorted",
     [R("right"), R("you are"), Q("wedi'ch sortio", "sorted", null, "eich wraps round: 'you have your sorted'")],
     ["right, you're", "right, you're sorted"])],
  ["English 'you're sorted' (pod 'you're all set'): it is what the Welsh says."]);
add("09", "SC10-F01-S05", "Mi ddo i heibio eto mewn rhyw awr, beth bynnag.", "I'll come by again in an hour or so, anyway.",
  [B("Mi ddo i heibio eto mewn rhyw awr, beth bynnag", "I'll come by again in an hour or so, anyway",
     [Q("mi ddo i heibio", "I'll come by", null, "kept whole; contains its trigger"), Q("eto", "again", null, "scene 1's 'o eto' is 'it again'"),
      Q("mewn rhyw awr", "in an hour or so", null, "kept whole: rhyw is 'about', as 'rhyw flwyddyn'"), Q("beth bynnag", "anyway")],
     ["I'll come by again", "I'll come by again in an hour or so", "I'll come by again in an hour or so, anyway"])],
  ["English 'come by' (pod 'be past')."]);

add("10", "SC10-F02-S01", "Jyst picio i mewn.", "Just popping in.",
  [B("Jesd picio i mewn", "Just popping in", popIn(), ["just popping", "just popping in"])]);
add("11", "SC10-F02-S01", "Dach chi'n gyfforddus?", "Are you comfortable?", [comfy()], ["Word for word 10.02: a revisit."]);
add("12", "SC10-F02-S01", "Rhywbeth dach chi angen cyn i mi fynd?", "Something you need before I go?",
  [B("Rhywbeth dach chi angen cyn i mi fynd", "Something you need before I go",
     [R("something"), R("you need"), ...beforeIGo()],
     ["something you need", "something you need before I", "something you need before I go"])],
  ["English keeps 'something' (pod 'Anything'): 'anything' is 'unrhyw beth' (scene 3)."]);

add("13", "SC10-F02-S03", "Mae hi'n hanner awr wedi dau, felly dach chi ddim wedi colli dim byd — mae'r oriau ymweld ymlaen tan wyth.",
  "It's half past two, so you haven't missed anything, visiting hours are on till eight.",
  [B("Mae hi'n hanner awr wedi dau", "It's half past two",
     [Q("mae hi'n hanner awr wedi", "it's half past", null, "kept whole: hi is 'it' for the time; 'it's' alone is 'mae o' (scene 1)"), R("two", "dau")],
     ["it's half past two"]),
   B("felly dach chi ddim wedi colli dim byd", "so you haven't missed anything",
     [R("so"), R("you're not"), Q("wedi colli", "missed"), R("nothing", "dim byd")],
     ["so you haven't", "so you haven't missed", "so you haven't missed anything"]),
   B("mae'r oriau ymweld ymlaen tan wyth", "visiting hours are on till eight",
     [R("visiting hours are"), Q("ymlaen", "going on"), R("till"), R("eight")],
     ["visiting hours are going on", "visiting hours are on till", "visiting hours are on till eight"])],
  ["3 builds, at the comma and the dash.", "'dach chi ddim' is scene 3's 'you're not'; with 'wedi' the chain says 'you haven't'.",
   "'dim byd' is scene 4's 'nothing'; after a negative the chain says 'anything'."]);
add("14", "SC10-F02-S03", "Disgwyl rhywun neis?", "Expecting someone nice?",
  [B("Disgwyl rhywun neis", "Expecting someone nice",
     [Q("disgwyl", "expecting"), Q("rhywun neis", "someone nice", null, "kept whole: 'someone' alone is scene 1's 'ar rywun'")],
     ["expecting someone nice"])]);

add("15", "SC10-F02-S05", "Rhywbeth i edrych ymlaen ato.", "Something to look forward to.",
  [B("Rhywbeth i edrych ymlaen ato", "Something to look forward to",
     [R("something"), Q("i edrych ymlaen ato", "to look forward to", null, "kept whole: an idiom")], ["something to look forward to"])]);
add("16", "SC10-F02-S05", "Canwch y gloch os dach chi isio help llaw i dacluso cyn iddyn nhw ddod.", "Ring the bell if you want a hand tidying up before they come.",
  [B("Canwch y gloch os dach chi isio help llaw", "Ring the bell if you want a hand",
     [R("ring"), R("the bell"), R("if"), Q("dach chi isio", "you want"), Q("help llaw", "a hand", null, "kept whole: help, as in 'give me a hand'")],
     ["ring the bell", "ring the bell if", "ring the bell if you want", "ring the bell if you want a hand"]),
   B("i dacluso cyn iddyn nhw ddod", "to tidy up before they come",
     [Q("i dacluso", "to tidy up", null, "contains its trigger: i softens tacluso"), Q("cyn iddyn nhw", "before they"),
      Q("ddod", "come", "dod", "met as 'ddod' after 'iddyn nhw'; introduced unmutated")],
     ["to tidy up before they", "to tidy up before they come"])],
  ["2 builds, before 'i dacluso'."]);

add("17", "SC10-F03-S01", "Jyst picio i mewn i'ch gweld chi.", "Just popping in to see you.", [seeYou()], ["Word for word 10.01: a revisit."]);
add("18", "SC10-F03-S01", "Dach chi angen y tŷ bach?", "Do you need the toilet?", [toilet()], ["Word for word 10.03: a revisit."]);
add("19", "SC10-F03-S01", "Ga i nôl rhywbeth i chi?", "Can I fetch you something?", [fetch()], ["Word for word 10.04a: a revisit."]);

add("20", "SC10-F03-S03", "Wrth gwrs — dim angen ymddiheuro.", "Of course, no need to apologise.",
  [ofCourse(), B("dim angen ymddiheuro", "no need to apologise", [Q("dim angen", "no need"), Q("ymddiheuro", "apologise")], ["no need to apologise"])],
  ["2 builds at the dash."]);
add("21", "SC10-F03-S03", "Dewch i ni fynd gan bwyll — gafaelwch yn fy mraich i.", "Let's go steady, hold onto my arm.",
  [B("Dewch i ni fynd gan bwyll", "Let's go steady",
     [Q("dewch i ni fynd", "let's go", null, "kept whole like 'dewch i ni ddechra' (let's start)"), Q("gan bwyll", "steady", null, "kept whole")],
     ["let's go steady"]),
   B("gafaelwch yn fy mraich i", "hold onto my arm", [R("hold onto"), R("my arm")], ["hold onto my arm"])],
  ["2 builds at the dash; the second is word for word scene 9's (a revisit)."]);

add("22", "SC10-F03-S05", "Canwch chi faint fynnoch chi — dyna i be mae hi.", "Ring as much as you like, that's what it's for.",
  [B("Canwch chi faint fynnoch chi", "Ring as much as you like",
     [R("ring", "canwch chi", "with 'chi' for emphasis, as 'deudwch chi' (scene 3)"), Q("faint fynnoch chi", "as much as you like", null, "kept whole: an idiom")],
     ["ring as much as you like"]),
   B("dyna i be mae hi", "that's what it's for", [Q("dyna i be mae hi", "that's what it's for", null, "kept whole, as 'dyna i be mae'r gloch' (scene 3); hi is the bell")], [])],
  ["2 builds at the dash."]);
add("23", "SC10-F03-S05", "Mae'n well gen i ddeg peth bach nag un peth mawr wnaethon ni ei fethu.", "I'd rather ten small things than one big thing we missed.",
  [B("Mae'n well gen i ddeg peth bach", "I'd rather ten small things",
     [Q("mae'n well gen i", "I'd rather", null, "kept whole: 'it's better with me'"), Q("ddeg", "ten", "deg", "met as 'ddeg' after 'gen i'; introduced unmutated"),
      Q("peth bach", "small thing", null, "kept whole: a noun stays singular after a number")],
     ["I'd rather ten", "I'd rather ten small things"]),
   B("nag un peth mawr wnaethon ni ei fethu", "than one big thing we missed",
     [R("than one"), Q("peth mawr", "big thing"), Q("wnaethon ni ei fethu", "we missed", null, "kept whole: 'that we did miss it'")],
     ["than one big thing", "than one big thing we missed"])],
  ["2 builds, before 'nag'."]);

flag("gender-fixed", "SC10-F03-S06", "English 'You're a kind girl' -> 'You're a kind lad' (Welsh 'hogan glên' -> 'hogyn clên'). English queued for re-voicing (ops/health-pod-english-revoice/north-english-approved.json); the Welsh is #917's approved swap, taken when the booth take is filed.");

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
