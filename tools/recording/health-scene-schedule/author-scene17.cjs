#!/usr/bin/env node
// author-scene17.cjs: the hand-authored scene 17 proposal (North health pod, cym_n_for_eng, pod "health"): the GP
// examination (chest, tummy, oxygen). Built with scene-lib.cjs on the scenes before it (whatever is present). Only the
// Doctor's 9 lines are practised; the GP Patient's 9 are listened to. Text only.   node author-scene17.cjs [out.json]
"use strict";
const A = require("./scene-lib.cjs").scene(17);
const { P, R, B, add, flag } = A;

const GLOSS = {};
const glossOffer = {};

const X = {
  listenTo: P("wrando ar", "listen to", "gwrando ar", "met as 'wrando' after 'mynd i'; introduced unmutated as 'gwrando ar'"),
  goingTo: P("yn mynd i", "going to", null, "said 'dw i'n mynd i'"),
  chest: P("brest chi", "chest", null, "the chi goes with eich, as scene 8's 'prydau chi'"),
  tummy: P("bol chi", "tummy", null, "the chi goes with eich"),
  breath: P("cymrwch anadl", "take a breath", null, "kept whole: 'take' alone is scene 1's 'cymryd'"),
  deep: P("ddofn", "deep", "dofn", "met as 'ddofn' after the feminine 'anadl'; said alone and introduced as 'dofn', the feminine form unmutated (Aran, 2026-12-04, cs #987)"),
  andOut: P("ac allan", "and out"),
  hurts: P("yn brifo", "hurts", null, "said ''na rywbeth yn brifo' / 'o'n brifo'"),
  exactly: P("yn union", "exactly"),
  there: P("fan'na", "there", null, "spoken 'there'; 'right here' is scene 8's 'yn fan'ma'"),
  doesIt: P("ydy o", "does it", null, "said 'ydy o'n'"),
  whenI: P("pan dw i", "when I", null, "said 'pan dw i'n'; plain 'when' is scene 8's 'pryd'"),
  pop: P("rhowch", "pop", null, "'put' is scene 8's 'rhoi'; this is the pod's own 'pop'"),
  shirt: P("crys", "shirt"),
  backOn: P("yn ôl amdanoch", "back on"),
  toYou: P("wrthach chi", "to you", null, "like scene 2's 'wrtha i' (to me)"),
  thinking: P("dw i'n feddwl", "I'm thinking", "dw i'n meddwl", "met as 'feddwl' after 'be'; introduced unmutated as 'dw i'n meddwl'"),
};
const breathe = () => [
  B("Cymrwch anadl ddofn i mewn i mi", "Take a deep breath in for me",
    [X.breath, X.deep, R("into", null, "the 'in' of breathing in"), R("for me")],
    ["take a deep breath", "take a deep breath in", "take a deep breath in for me"]),
  B("ac allan", "and out", [X.andOut], []),
];
const shirtOn = () => B("rhowch eich crys yn ôl amdanoch", "pop your shirt back on", [X.pop, R("your"), X.shirt, X.backOn],
  ["pop your", "pop your shirt", "pop your shirt back on"]);
const tellThinking = () => B("ac mi ddeuda i wrthach chi be dw i'n feddwl", "and I'll tell you what I'm thinking",
  [R("and I'll say"), X.toYou, R("what"), X.thinking], ["and I'll tell you", "and I'll tell you what", "and I'll tell you what I'm thinking"]);
const tellHurts = () => B("deudwch wrtha i os oes 'na rywbeth yn brifo", "tell me if anything hurts",
  [R("tell me"), R("if"), R("is there"), R("something", "rywbeth", "said 'rywbeth' after ''na'"), X.hurts],
  ["tell me if", "tell me if there's", "tell me if there's something", "tell me if anything hurts"]);

// ---- F01 --------------------------------------------------------------------------------------------------------
add("01", "SC17-F01-S01", "Dw i jesd yn mynd i wrando ar eich brest chi.", "I'm just going to listen to your chest.",
  [B("Dw i jesd yn mynd i wrando ar eich brest chi", "I'm just going to listen to your chest",
     [R("I am"), R("just"), X.goingTo, X.listenTo, R("your"), X.chest],
     ["I'm just", "I'm just going to", "I'm just going to listen to", "I'm just going to listen to your", "I'm just going to listen to your chest"])],
  ["The pod says 'jyst'; the build says 'jesd' (your ruling).", "'gwrando ar' kept with its 'ar' as 'listen to'."]);

add("02", "SC17-F01-S01", "Cymrwch anadl ddofn i mewn i mi... ac allan.", "Take a deep breath in for me... and out.",
  breathe(), ["2 builds at the dots.", "'i mewn' is scene 7's 'into'; the chain says 'in'.", "'ac allan' kept whole as 'and out'."]);

add("03", "SC17-F01-S01", "Ac eto.", "And again.",
  [B("Ac eto", "And again", [P("ac eto", "and again", null, "'it again' is scene 1's 'o eto'")], [])],
  ["Kept whole."]);

add("04", "SC17-F01-S01", "Rŵan mi wasga i ar eich bol chi — deudwch wrtha i os oes 'na rywbeth yn brifo.", "Now I'll press on your tummy, tell me if anything hurts.",
  [B("Rŵan mi wasga i ar eich bol chi", "Now I'll press on your tummy",
     [R("now"), P("mi wasga i", "I'll press", null, "contains its trigger: 'mi' softens gwasga"), R("on"), R("your"), X.tummy],
     ["now I'll press", "now I'll press on", "now I'll press on your", "now I'll press on your tummy"]),
   tellHurts()],
  ["2 builds at the dash.", "'press' alone is scene 7's 'pwyswch', so this is 'I'll press' whole.",
   "'oes 'na rywbeth' is scene 1/2 pieces ('is there' + 'something'); the chain says 'anything'."]);

add("05", "SC17-F01-S03", "Mae hynna'n berffaith.", "That's perfect.",
  [B("Mae hynna'n berffaith", "That's perfect", [R("that's"), R("perfect", "yn berffaith", "scene 3's 'perffaith', softened after yn")], ["that's perfect"])]);

add("06", "SC17-F01-S03", "Mae'r frest yn braf a chlir, sef yn union be ro'n i'n gobeithio ei glywed.", "The chest's nice and clear, which is exactly what I was hoping to hear.",
  [B("Mae'r frest yn braf a chlir", "The chest's nice and clear",
     [P("mae'r frest", "the chest is", null, "contains its trigger: 'y' softens the feminine brest"), P("yn braf a chlir", "nice and clear", null, "kept whole: 'nice' is scene 1's 'yn glên'")],
     ["the chest's nice and clear"]),
   B("sef yn union be ro'n i'n gobeithio ei glywed", "which is exactly what I was hoping to hear",
     [P("sef", "which is"), X.exactly, R("what"), P("ro'n i'n gobeithio", "I was hoping"), P("ei glywed", "hear it", null, "contains its trigger: 'ei' softens clywed")],
     ["which is exactly", "which is exactly what", "which is exactly what I was hoping", "which is exactly what I was hoping to hear"])],
  ["2 builds at the comma.", "'mae'r frest' as one piece, like scene 8's 'mae'r cyw iâr'.",
   "'ei glywed' is 'hear it' ('to hear' is scene 1's 'i'w glywed'); the chain says 'to hear'."]);

add("07", "SC17-F01-S03", "Rŵan — dewch i ni tsiecio'r bol.", "Now, let's check the tummy.",
  [B("Rŵan dewch i ni tsiecio'r bol", "Now, let's check the tummy",
     [R("now"), P("dewch i ni tsiecio", "let's check", null, "kept whole like scene 1's 'dewch i ni ddechra' (let's start)"), P("y bol", "the tummy", null, "said 'tsiecio'r bol'")],
     ["now, let's check", "now, let's check the tummy"])]);

add("08", "SC17-F01-S05", "Ydy.", "It is.",
  [B("Ydy", "It is", [R("is")], [])],
  ["Scene 2's 'ydy' (is): a revisit. Keep it, or drop it as a one-word reply."]);

add("09", "SC17-F01-S05", "dyna bob dim — rhowch eich crys yn ôl amdanoch a dewch i ista, ac mi ddeuda i wrthach chi be dw i'n feddwl.",
  "That's everything, pop your shirt back on and come and sit, and I'll tell you what I'm thinking.",
  [B("dyna bob dim", "That's everything", [P("dyna bob dim", "that's everything", null, "kept whole: 'that's' is scene 1's 'mae hynna'; contains its trigger ('dyna' softens pob)")], []),
   shirtOn(),
   B("a dewch i ista", "and come and sit", [P("a dewch", "and come"), P("i ista", "to sit")], ["and come and sit"]),
   tellThinking()],
  ["The opening 'Iawn,' is left out as a filler.", "4 builds: at the dash, before 'a dewch' and at the comma.",
   "'ac mi ddeuda i' is scene 1's 'and I'll say'; the chain says 'tell you', as scene 8's kitchen build did."]);

// ---- F02 --------------------------------------------------------------------------------------------------------
add("10", "SC17-F02-S01", "Rŵan dw i'n mynd i wasgu ar eich bol chi — deudwch wrtha i os oes 'na rywbeth yn brifo.", "Now I'm going to press on your tummy, tell me if anything hurts.",
  [B("Rŵan dw i'n mynd i wasgu ar eich bol chi", "Now I'm going to press on your tummy",
     [R("now"), R("I am"), X.goingTo, P("wasgu ar", "press on", "gwasgu ar", "met as 'wasgu' after 'mynd i'; introduced unmutated as 'gwasgu ar'"), R("your"), X.tummy],
     ["now I'm", "now I'm going to", "now I'm going to press on", "now I'm going to press on your", "now I'm going to press on your tummy"]),
   tellHurts()],
  ["2 builds at the dash; the second is 17.04's word for word.", "'gwasgu ar' is 'press on' ('press' alone is scene 7's 'pwyswch')."]);

add("11", "SC17-F02-S03", "Yn union fan'na", "Right there",
  [B("Yn union fan'na", "Right there", [X.exactly, X.there], ["right there"])],
  ["English 'right there' (pod 'just there')."]);

add("12", "SC17-F02-S03", "ac ydy o'n brifo mwy pan dw i'n gwasgu i lawr, 'ta pan dw i'n gollwng?", "and does it hurt more when I press down, or when I let go?",
  [B("ac ydy o'n brifo mwy", "and does it hurt more", [P("ac", "and"), X.doesIt, X.hurts, P("mwy", "more")],
     ["and does it", "and does it hurt", "and does it hurt more"]),
   B("pan dw i'n gwasgu i lawr", "when I press down", [X.whenI, P("yn gwasgu i lawr", "press down", null, "said 'dw i'n gwasgu'")], ["when I press down"]),
   B("'ta pan dw i'n gollwng?", "or when I let go?", [P("'ta pan dw i", "or when I", null, "''ta' is the 'or' of a choice, as scene 8's ''ta'r cawl'; plain 'or' is 'neu'"), R("let go", "yn gollwng", "scene 9's 'gollwng' with yn, said 'dw i'n gollwng'")], ["or when I let go?"])],
  ["3 builds at 'pan' and the comma.", "''ta' is scene 8's 'or'."]);

add("13", "SC17-F02-S03", "Deudwch wrtha i'n union.", "Tell me exactly.",
  [B("Deudwch wrtha i'n union", "Tell me exactly", [R("tell me"), X.exactly], ["tell me exactly"])]);

add("14", "SC17-F02-S05", "Mae hynna'n bwysig, diolch.", "That's important, thank you.",
  [B("Mae hynna'n bwysig, diolch", "That's important, thank you", [R("that's"), P("yn bwysig", "important", null, "contains its trigger: 'yn' softens pwysig"), R("thank you")],
     ["that's important", "that's important, thank you"])]);

add("15", "SC17-F02-S05", "Un peth ola cyn i chi ista i lawr — tymheredd ac ocsigen.", "One last thing before you sit down, temperature and oxygen.",
  [B("Un peth ola cyn i chi ista i lawr", "One last thing before you sit down",
     [P("un peth ola", "one last thing"), R("before you"), P("ista i lawr", "sit down")],
     ["one last thing before you", "one last thing before you sit down"]),
   B("tymheredd ac ocsigen", "temperature and oxygen", [P("tymheredd", "temperature"), P("ac ocsigen", "and oxygen")], ["temperature and oxygen"])],
  ["2 builds at the dash."]);

add("16", "SC17-F02-S05", "Un bys yn y clip 'ma i mi.", "One finger in this clip for me.",
  [B("Un bys yn y clip 'ma i mi", "One finger in this clip for me",
     [P("un bys", "one finger"), P("yn y clip 'ma", "in this clip", null, "kept whole, like scene 8's 'yn y cawl'"), R("for me")],
     ["one finger in this clip", "one finger in this clip for me"])]);

// ---- F03 --------------------------------------------------------------------------------------------------------
add("17", "SC17-F03-S01", "Dw i'n mynd i wrando ar eich brest chi.", "I'm going to listen to your chest.",
  [B("Dw i'n mynd i wrando ar eich brest chi", "I'm going to listen to your chest",
     [R("I am"), X.goingTo, X.listenTo, R("your"), X.chest],
     ["I'm going to", "I'm going to listen to", "I'm going to listen to your", "I'm going to listen to your chest"])],
  ["17.01 without 'jesd'."]);

add("18", "SC17-F03-S01", "Cymrwch anadl ddofn i mewn i mi... ac allan.", "Take a deep breath in for me... and out.",
  breathe(), ["17.02 word for word: both builds are revisits."]);

add("19", "SC17-F03-S03", "Mae hynny'n iawn — anadlwch yn normal, mi fedra i glywed be dw i ei angen.", "That's okay, just breathe normally, I can hear what I need.",
  [B("Mae hynny'n iawn", "That's okay", [R("that's okay")], []),
   B("anadlwch yn normal", "breathe normally", [R("breathe", "anadlwch", "the 'you' command form of scene 12's 'anadlu'"), P("yn normal", "normally")], ["breathe normally"]),
   B("mi fedra i glywed be dw i ei angen", "I can hear what I need",
     [R("I can"), R("hear", "glywed", "said 'glywed' after 'mi fedra i'"), P("be dw i ei angen", "what I need", null, "kept whole: 'I need' is scene 1's 'dw i angen'")],
     ["I can hear", "I can hear what I need"])],
  ["3 builds at the dash and the comma.", "The pod English has 'just'; the Welsh has none, so the builds don't."]);

add("20", "SC17-F03-S03", "Ydy o'n brifo pan dach chi'n pesychu?", "Does it hurt when you cough?",
  [B("Ydy o'n brifo pan dach chi'n pesychu?", "Does it hurt when you cough?",
     [X.doesIt, X.hurts, P("pan dach chi", "when you", null, "said 'pan dach chi'n'"), P("yn pesychu", "cough")],
     ["does it hurt", "does it hurt when you", "does it hurt when you cough?"])]);

add("21", "SC17-F03-S03", "Dangoswch i mi lle.", "Show me where.",
  [B("Dangoswch i mi lle", "Show me where", [P("dangoswch i mi", "show me"), P("lle", "where")], ["show me where"])]);

add("22", "SC17-F03-S05", "Wedi'i nodi.", "Noted.",
  [B("Wedi'i nodi", "Noted", [R("been noted")], [])],
  ["Scene 8's 'been noted': a revisit."]);

add("23", "SC17-F03-S05", "Rhowch eich crys yn ôl amdanoch a steddwch, ac mi ddeuda i wrthach chi be dw i'n feddwl.",
  "Pop your shirt back on and have a seat, and I'll tell you what I'm thinking.",
  [shirtOn(),
   B("a steddwch", "and have a seat", [P("a steddwch", "and have a seat")], []),
   tellThinking()],
  ["3 builds; the first and last are 17.09's word for word.", "'a steddwch' kept whole as 'and have a seat'; 'sit down' is 'ista i lawr' (17.15)."]);

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
