#!/usr/bin/env node
// author-scene21.cjs: health scene 21 proposal (North, the Doctor's 9 lines: safety-netting at the end of a GP visit).
// Built with scene-lib.cjs on every earlier scene (revisits, ZUT and repeat builds across all scenes).   node author-scene21.cjs
"use strict";
const A = require("./scene-lib.cjs").scene(21);
const { P, R, B, add, flag } = A;

const GLOSS = {
  "111|111": [null, "the number is said 'un un un'; the plain intro would read 'The Welsh for 111 is 111'. Left plain; you may want to word it"],
};
const glossOffer = { "111|111": "the number you ring, said un un un" };

const X = {
  eithO: P("eith o", "it gets", null, "literally 'it will go'; with 'yn waeth' it is 'it gets worse'"),
  waeth: P("'n waeth", "worse", "yn waeth"),
  neu: P("neu", "or"),
  dachChiDechra: P("dach chi'n dechra", "you start"),
  teimlo: P("teimlo", "feel"),
  fyrGwynt: P("'n fyr eich gwynt", "breathless", "yn fyr eich gwynt", "literally 'short of your breath'; yn softens byr to fyr inside the piece"),
  gwres: P("gwres", "a fever"),
  dwIIsio: P("dw i isio", "I want"),
  ddodYnOl: P("ddod yn ôl", "come back", "dod yn ôl", "met as 'ddod' after 'i chi'; introduced unmutated as 'dod yn ôl'"),
  ynSyth: P("yn syth", "straight away"),
  ffonio: P("ffonio", "ring"),
  un11: P("111", "111", null, "said 'un un un'"),
  peidiwchAg: R("don't", "peidiwch ag", "'â' becomes 'ag' before a vowel"),
  aros: P("aros", "wait", null, "the same word as scene 1's 'aros' (stay); here it is 'wait'"),
  dachChiTeimlo: P("dach chi'n teimlo", "you feel"),
  unDiwrnod: P("yr un diwrnod", "the same day"),
  gwestiynau: P("gwestiynau", "questions", "cwestiynau", "met as 'gwestiynau' after 'unrhyw'; introduced unmutated as 'cwestiynau'"),
  ola: P("ola", "last"),
  dynaBobDim: P("dyna bob dim", "that's everything", null, "'bob dim' is pob dim softened after dyna"),
  genI: P("gen i", "from me", null, "literally 'with me'"),
  daIawn: () => B("Da iawn", "Very good", [R("good"), R("very")], ["very good"]),
};
const os = () => R("if");
const dewchYnOl = P("dewch yn ôl", "come back", "dod yn ôl", "the 'you' command form of 'dod yn ôl', met in 21.01d");
const ffoniwch = P("ffoniwch", "ring", "ffonio", "the 'you' command form of 'ffonio', met in 21.01e");
const eithWaeth = () => B("Os eith o'n waeth", "If it gets worse", [os(), X.eithO, X.waeth], ["if it gets", "if it gets worse"]);
const feelBreathless = () => B("neu os dach chi'n teimlo'n fyr eich gwynt", "or if you feel breathless", [X.neu, os(), X.dachChiTeimlo, X.fyrGwynt], ["or if", "or if you feel", "or if you feel breathless"]);
const dynaBobDim = () => B("Dyna bob dim gen i", "That's everything from me", [X.dynaBobDim, X.genI], ["that's everything from me"]);

add("01", "SC21-F01-S01", "Os eith o'n waeth, neu os dach chi'n dechra teimlo'n fyr eich gwynt neu efo gwres, dw i isio i chi ddod yn ôl yn syth neu ffonio 111.", "If it gets worse, or if you start to feel breathless or feverish, I want you to come straight back or ring 111.",
  [eithWaeth(),
   B("neu os dach chi'n dechra teimlo'n fyr eich gwynt", "or if you start to feel breathless", [X.neu, os(), X.dachChiDechra, X.teimlo, X.fyrGwynt], ["or if", "or if you start", "or if you start to feel", "or if you start to feel breathless"]),
   B("neu efo gwres", "or with a fever", [X.neu, R("with"), X.gwres], ["or with", "or with a fever"]),
   B("dw i isio i chi ddod yn ôl yn syth", "I want you to come back straight away", [X.dwIIsio, R("you"), X.ddodYnOl, X.ynSyth], ["I want you", "I want you to come back", "I want you to come back straight away"]),
   B("neu ffonio 111", "or ring 111", [X.neu, X.ffonio, X.un11], ["or ring", "or ring 111"])],
  ["5 builds, at the commas and before each 'neu'. One build would be 16 pieces.", "Build English 'or with a fever' (pod 'or feverish'), which is what the Welsh says.",
   "'i chi' is scene 1's 'you' (i chi); 'dw i isio i chi ddod' = I want you to come."]);
add("02", "SC21-F01-S01", "Peidiwch ag aros am eich apwyntiad.", "Don't wait for your appointment.",
  [B("Peidiwch ag aros am eich apwyntiad", "Don't wait for your appointment", [X.peidiwchAg, X.aros, P("am eich apwyntiad", "for your appointment", null, "kept whole: 'for' alone is 'ers' in scene 1 (for three years)")], ["don't wait", "don't wait for your appointment"])]);

add("03", "SC21-F01-S03", "Da iawn.", "Very good.", [X.daIawn()], ["Pod English 'Good.'; 'da iawn' is 'very good'."]);
add("04", "SC21-F01-S03", "A dw i o ddifri os bydd hi'n anodd anadlu — galwch yr un diwrnod efo honno, peidiwch byth aros i weld.", "And I mean it about if it's hard to breathe: call the same day with that, don't ever wait to see.",
  [B("A dw i o ddifri", "And I mean it", [P("a", "and"), P("dw i o ddifri", "I mean it", null, "literally 'I am in earnest'")], ["and I mean it"]),
   B("os bydd hi'n anodd anadlu", "if it's hard to breathe", [os(), P("bydd hi", "it'll be", null, "Welsh says 'if it will be' after os"), P("'n anodd", "hard", "yn anodd"), P("anadlu", "to breathe")], ["if it'll be", "if it'll be hard", "if it's hard to breathe"]),
   B("galwch yr un diwrnod efo honno", "call the same day with that", [R("call", "galwch", "the 'you' command form of galw"), X.unDiwrnod, R("with"), P("honno", "that one", null, "feminine 'that'")], ["call the same day", "call the same day with", "call the same day with that"]),
   B("peidiwch byth aros i weld", "don't ever wait to see", [P("peidiwch byth", "don't ever"), X.aros, P("i weld", "to see", null, "contains its trigger: i softens gweld")], ["don't ever wait", "don't ever wait to see"])],
  ["4 builds, at the dash and the commas.", "'galwch' is scene 1's 'galw' (call) as a command, like 'gynta' / 'cynta'.", "Chain 2 says 'if it'll be' because Welsh puts 'bydd' (will be) after 'os'; the full build says 'if it's hard to breathe'."]);

add("05", "SC21-F01-S05", "Dyna bob dim gen i.", "That's everything from me.", [dynaBobDim()]);
add("06", "SC21-F01-S05", "Unrhyw gwestiynau ola cyn i chi fynd?", "Any last questions before you go?",
  [B("Unrhyw gwestiynau ola cyn i chi fynd?", "Any last questions before you go?", [R("any"), X.gwestiynau, X.ola, P("cyn i chi", "before you"), P("fynd", "go", "mynd", "met as 'fynd' after 'cyn i chi'; introduced unmutated as 'mynd'")],
    ["any questions", "any last questions", "any last questions before you", "any last questions before you go?"])],
  ["Welsh puts 'ola' after 'cwestiynau', so C2 is 'any questions' and C3 'any last questions'."]);

add("07", "SC21-F02-S01", "Os eith o'n waeth, neu os dach chi'n teimlo'n fyr eich gwynt neu'n cael gwres, dewch yn ôl yn syth neu ffoniwch 111.", "If it gets worse, or you feel breathless or get a fever, come straight back or ring 111.",
  [eithWaeth(), feelBreathless(),
   B("neu'n cael gwres", "or get a fever", [X.neu, P("'n cael", "get", "cael", "met as 'neu'n cael' (or + yn); introduced as 'cael'"), X.gwres], ["or get", "or get a fever"]),
   B("dewch yn ôl yn syth", "come back straight away", [dewchYnOl, X.ynSyth], ["come back straight away"]),
   B("neu ffoniwch 111", "or ring 111", [X.neu, ffoniwch, X.un11], ["or ring", "or ring 111"])],
  ["The first build repeats 21.01a word for word: a revisit, not a rebuild.", "'dewch yn ôl' / 'ffoniwch' are the command forms of 21.01's 'dod yn ôl' / 'ffonio': one piece each, met in two forms."]);

add("08", "SC21-F02-S03", "Tri pheth.", "Three things.", [B("Tri pheth", "Three things", [P("tri pheth", "three things", null, "contains its trigger: tri changes peth to pheth")], [])]);
add("09", "SC21-F02-S03", "Yn fyr eich gwynt yn ista'n llonydd.", "Breathless sitting still.",
  [B("Yn fyr eich gwynt yn ista'n llonydd", "Breathless sitting still", [{ ...X.fyrGwynt, cy: "yn fyr eich gwynt" }, P("yn ista", "sitting"), P("'n llonydd", "still", "yn llonydd")], ["breathless sitting", "breathless sitting still"])]);
add("10", "SC21-F02-S03", "Pesychu gwaed.", "Coughing up blood.",
  [B("Pesychu gwaed", "Coughing up blood", [P("pesychu", "coughing up"), P("gwaed", "blood")], ["coughing up blood"])],
  ["'gwaed' alone is new; scene 1 had it only inside 'pwysau gwaed chi'."]);
add("11", "SC21-F02-S03", "Neu wres na ddaw i lawr efo paracetamol.", "Or a fever that won't come down with paracetamol.",
  [B("Neu wres na ddaw i lawr", "Or a fever that won't come down", [X.neu, { ...X.gwres, cy: "wres", introCy: "gwres", note: "met as 'wres' after 'neu'; introduced as 'gwres' in 21.01" }, P("na ddaw i lawr", "that won't come down")], ["or a fever", "or a fever that won't come down"])],
  ["'efo paracetamol' is left out of the build: the word is the same in both languages, so there is nothing to learn in it. The pod line keeps it."]);
add("12", "SC21-F02-S03", "Unrhyw un o'r rheiny — yr un diwrnod, dim aros.", "Any of those: same day, no waiting.",
  [B("Unrhyw un o'r rheiny", "Any one of those", [R("any one"), P("o'r rheiny", "of those")], ["any one of those"]),
   B("yr un diwrnod, dim aros", "the same day, no waiting", [X.unDiwrnod, P("dim aros", "no waiting")], ["the same day, no waiting"])],
  ["2 builds at the dash."]);

add("13", "SC21-F02-S05", "Da iawn.", "Very good.", [X.daIawn()]);
add("14", "SC21-F02-S05", "Rŵan deudwch y tri pheth yn ôl wrtha i unwaith eto — dw i'n gwybod ei fod o'n swnio'n wirion, ond mae o'n glynu'n well.", "Now say the three things back to me once more: I know it sounds daft, but it sticks better.",
  [B("Rŵan deudwch y tri pheth yn ôl wrtha i", "Now say the three things back to me", [R("now"), R("say", "deudwch", "the 'you' command form of deud"), P("y tri pheth", "the three things"), P("yn ôl", "back"), R("to me")],
    ["now say", "now say the three things", "now say the three things back", "now say the three things back to me"]),
   B("unwaith eto", "once more", [P("unwaith eto", "once more")], []),
   B("dw i'n gwybod ei fod o'n swnio'n wirion", "I know it sounds daft", [P("dw i'n gwybod", "I know"), P("ei fod o", "that it"), P("'n swnio", "sounds", "yn swnio"), P("'n wirion", "daft", "yn wirion")],
    ["I know that it", "I know that it sounds", "I know it sounds daft"]),
   B("ond mae o'n glynu'n well", "but it sticks better", [R("but"), P("mae o'n glynu", "it sticks"), R("better", "'n well")], ["but it sticks", "but it sticks better"])],
  ["4 builds, at the dash and the comma.", "'deudwch' is 'deud' (say) as a command; scene 1's 'deudwch wrtha i' (tell me) is met here with 'y tri pheth yn ôl' in between."]);

add("15", "SC21-F03-S01", "Os eith o'n waeth neu os dach chi'n teimlo'n fyr eich gwynt, ffoniwch 111 neu dewch yn ôl yn syth.", "If it gets worse or you feel breathless, ring 111 or come straight back.",
  [eithWaeth(), feelBreathless(),
   B("ffoniwch 111", "ring 111", [ffoniwch, X.un11], ["ring 111"]),
   B("neu dewch yn ôl yn syth", "or come back straight away", [X.neu, dewchYnOl, X.ynSyth], ["or come back", "or come back straight away"])],
  ["The first two builds repeat 21.07: revisits, not rebuilds."]);
add("16", "SC21-F03-S01", "Peidiwch ag aros.", "Don't wait.", [B("Peidiwch ag aros", "Don't wait", [X.peidiwchAg, X.aros], ["don't wait"])]);

add("17", "SC21-F03-S03", "Gwrandwch — y bobl sy'n poeni am neud ffys ydy'n union y rhai dylai ffonio.", "Listen: the people who worry about making a fuss are exactly the ones who should ring.",
  [B("Gwrandwch", "Listen", [P("gwrandwch", "listen")], []),
   B("y bobl sy'n poeni am neud ffys", "the people who worry about making a fuss", [P("y bobl", "the people"), P("sy'n poeni", "who worry"), P("am neud", "about making"), P("ffys", "a fuss")],
    ["the people who worry", "the people who worry about making", "the people who worry about making a fuss"]),
   B("ydy'n union y rhai dylai ffonio", "are exactly the ones who should ring", [R("is"), P("'n union", "exactly", "yn union"), P("y rhai", "the ones"), P("dylai", "should"), X.ffonio],
    ["are exactly", "are exactly the ones", "are exactly the ones who should", "are exactly the ones who should ring"])],
  ["3 builds, at the dash and before 'ydy'.", "'ydy' is scene 1's 'is'; the chain English says 'are' because 'the people' is plural in English."]);
add("18", "SC21-F03-S03", "Gaddewch i mi y gwnewch chi.", "Promise me you will.",
  [B("Gaddewch i mi y gwnewch chi", "Promise me you will", [P("gaddewch i mi", "promise me"), P("y gwnewch chi", "that you will", null, "like scene 1's 'y gwna i' (I will)")], ["promise me you will"])]);

add("19", "SC21-F03-S05", "Da iawn — gadwch iddi hi wneud.", "Good, let her.",
  [X.daIawn(),
   B("gadwch iddi hi wneud", "let her do it", [P("gadwch iddi hi", "let her"), P("wneud", "do it", "gwneud", "met as 'wneud' after 'iddi hi'; introduced unmutated as 'gwneud'")], ["let her do it"])]);
add("20", "SC21-F03-S05", "Dyna bob dim gen i.", "That's everything from me.", [dynaBobDim()]);
add("21", "SC21-F03-S05", "Unrhyw gwestiynau ola?", "Any last questions?",
  [B("Unrhyw gwestiynau ola?", "Any last questions?", [R("any"), X.gwestiynau, X.ola], ["any questions", "any last questions?"])]);

flag("pod-text", "SC21-F03-S05", "'gadwch iddi hi wneud' is the spoken short form of 'gadewch'. Your scene 1 ruling took 'gad i ni' to 'gadewch i ni'; the build keeps the pod's 'gadwch'. Say if you want 'gadewch iddi hi wneud'.");
flag("pod-text", "SC21-F02-S03", "'efo paracetamol' is left out of the build (the same word in both languages); the pod line keeps it.");

module.exports = A.main({ GLOSS, glossOffer }, module);
