#!/usr/bin/env node
// author-scene23.cjs: health scene 23 proposal (North, the Doctor's 9 lines: the ward round, aiming for home tomorrow).
// Built with scene-lib.cjs on every earlier scene (revisits, ZUT and repeat builds across all scenes).   node author-scene23.cjs
"use strict";
const A = require("./scene-lib.cjs").scene(23);
const { P, R, B, add, flag } = A;

const GLOSS = {};
const glossOffer = {};

const X = {
  boreDa: () => B("Bore da", "Good morning", [P("bore da", "good morning")], []),
  sutTeimlo: P("sut dach chi'n teimlo", "how do you feel", null, "the plain 'how are you feeling?' of a ward round"),
  poen: () => B("Unrhyw boen dros nos?", "Any pain overnight?", [R("any"), P("boen", "pain", "poen", "met as 'boen' after 'unrhyw'; introduced unmutated as 'poen'"), P("dros nos", "overnight")], ["any pain", "any pain overnight?"]),
  sgan: () => B("Dewch i ni gael y sgan", "Let's have the scan", [R("let's have"), P("y sgan", "the scan")], ["let's have the scan"]),
  boreMa: P("wedi'i neud bore 'ma", "done this morning", null, "'wedi'i neud' = (it) done; 'bore 'ma' is scene 2's 'this morning'"),
  osSgan: () => B("Os ydy sgan heddiw'n glir", "If today's scan is clear", [R("if"), P("ydy", "is"), P("sgan heddiw", "today's scan", null, "literally 'scan today'"), R("clearly", "'n glir", "scene 1's 'yn glir'; after 'is' it reads 'clear'")],
    ["if is", "if today's scan is", "if today's scan is clear"]),
  arhoswch: () => B("ac os arhoswch chi mor dda â hyn dros nos", "and if you stay this well overnight", [R("and if"), P("arhoswch chi", "you stay", "aros", "scene 1's 'aros' (stay), in its 'you will' form"), P("mor dda â hyn", "this well", null, "literally 'as good as this'"), P("dros nos", "overnight")],
    ["and if you stay", "and if you stay this well", "and if you stay this well overnight"]),
  ddoI: () => B("Mi ddo i'n ôl atoch chi fy hun", "I'll come back to you myself", [P("mi ddo i'n ôl atoch chi", "I'll come back to you", null, "kept whole: 'to you' alone is scene 18's 'wrthach chi'"), P("fy hun", "myself")], ["I'll come back to you myself"]),
};

add("01", "SC23-F01-S01", "Bore da — sut dach chi'n teimlo heddiw?", "Good morning, how are you feeling today?",
  [X.boreDa(), B("sut dach chi'n teimlo heddiw?", "how are you feeling today?", [X.sutTeimlo, R("today")], ["how are you feeling today?"])]);
add("02", "SC23-F01-S01", "Sut wnaethoch chi gysgu?", "How did you sleep?",
  [B("Sut wnaethoch chi gysgu?", "How did you sleep?", [P("sut wnaethoch chi", "how did you"), P("gysgu", "sleep", "cysgu", "met as 'gysgu' after 'wnaethoch chi'; introduced unmutated as 'cysgu'")], ["how did you sleep?"])]);
add("03", "SC23-F01-S01", "Unrhyw boen dros nos?", "Any pain overnight?", [X.poen()]);

add("04", "SC23-F01-S03", "Ardderchog — ac mae'ch brest chi'n swnio'n lot gwell hefyd.", "Excellent, and your chest sounds a lot better too.",
  [B("Ardderchog", "Excellent", [P("ardderchog", "superb", null, "'excellent' is scene 3's 'campus'")], []),
   B("ac mae'ch brest chi'n swnio'n lot gwell hefyd", "and your chest sounds a lot better too", [R("and", "ac"), P("mae'ch brest chi", "your chest"), P("'n swnio", "sounds", "yn swnio"), P("'n lot gwell", "a lot better", "yn lot gwell"), P("hefyd", "too")],
    ["and your chest", "and your chest sounds", "and your chest sounds a lot better", "and your chest sounds a lot better too"])],
  ["2 builds at the dash."]);
add("05", "SC23-F01-S03", "Dewch i ni gael y sgan yna wedi'i neud bore 'ma, ac anelu at gael chi adra fory.", "Let's get that scan done this morning, and aim to get you home tomorrow.",
  [B("Dewch i ni gael y sgan yna wedi'i neud bore 'ma", "Let's get that scan done this morning", [R("let's have"), P("y sgan yna", "that scan"), X.boreMa], ["let's have that scan", "let's get that scan done this morning"]),
   B("ac anelu at gael chi adra fory", "and aim to get you home tomorrow", [R("and", "ac"), P("anelu at", "aim to"), P("gael chi adra", "get you home", "cael chi adra", "met as 'gael' after 'at'; introduced unmutated"), P("fory", "tomorrow")],
    ["and aim to", "and aim to get you home", "and aim to get you home tomorrow"])],
  ["2 builds at the comma.", "'dewch i ni gael' is scene 1's 'let's have'; the build says 'let's get … done'."]);

add("06", "SC23-F01-S05", "Digon teg!", "Fair enough!", [B("Digon teg!", "Fair enough!", [P("digon teg", "fair enough")], [])]);
add("07", "SC23-F01-S05", "Os ydy sgan heddiw'n glir ac os arhoswch chi mor dda â hyn dros nos, fory amdani.", "If today's scan is clear and you stay this well overnight, tomorrow it is.",
  [X.osSgan(), X.arhoswch(), B("fory amdani", "tomorrow it is", [P("fory", "tomorrow"), P("amdani", "it is", null, "literally 'for it': 'go for it'")], ["tomorrow it is"])],
  ["3 builds, before 'ac os' and at the comma."]);

add("08", "SC23-F02-S01", "Bore da — sut dach chi'n teimlo?", "Good morning, how are you feeling?",
  [X.boreDa(), B("sut dach chi'n teimlo?", "how are you feeling?", [X.sutTeimlo], [])]);
add("09", "SC23-F02-S01", "Unrhyw boen dros nos?", "Any pain overnight?", [X.poen()]);

add("10", "SC23-F02-S03", "Dw i'n eich clywed chi — mae wythnos yn hen ddigon.", "I hear you: a week is more than enough.",
  [B("Dw i'n eich clywed chi", "I hear you", [P("dw i'n eich clywed chi", "I hear you")], []),
   B("mae wythnos yn hen ddigon", "a week is more than enough", [P("mae wythnos", "a week is"), P("yn hen ddigon", "more than enough", null, "literally 'old enough'; 'hen' softens digon")], ["a week is more than enough"])],
  ["2 builds at the dash."]);
add("11", "SC23-F02-S03", "Os ydy sgan heddiw'n glir ac os arhoswch chi mor dda â hyn dros nos, yna fory.", "If today's scan is clear and you stay this well overnight, then tomorrow.",
  [X.osSgan(), X.arhoswch(), B("yna fory", "then tomorrow", [P("yna fory", "then tomorrow", null, "kept whole: scene 2 teaches 'then' as 'ta (at a sentence end); 'yna' here is 'in that case'")], [])],
  ["The first two builds repeat 23.07: revisits, not rebuilds."]);
add("12", "SC23-F02-S03", "Wna i ddim gaddo be fedra i ddim bod yn siŵr ohono fo, ond dyna'r cynllun gonest.", "I won't promise what I can't be sure of, but that's the honest plan.",
  [B("Wna i ddim gaddo", "I won't promise", [P("wna i ddim", "I won't"), P("gaddo", "promise")], ["I won't promise"]),
   B("be fedra i ddim bod yn siŵr ohono fo", "what I can't be sure of", [R("what"), P("fedra i ddim", "I can't"), P("bod yn siŵr", "be sure"), P("ohono fo", "of it")],
    ["what I can't", "what I can't be sure", "what I can't be sure of"]),
   B("ond dyna'r cynllun gonest", "but that's the honest plan", [R("but"), P("dyna'r cynllun", "that's the plan"), P("gonest", "honest")], ["but that's the plan", "but that's the honest plan"])],
  ["3 builds, before 'be' and at the comma."]);

add("13", "SC23-F02-S05", "Dewch i ni gael y sgan wedi'i neud bore 'ma, ac mi gymrwn ni hi o fan'na.", "Let's get the scan done this morning, and we'll take it from there.",
  [B("Dewch i ni gael y sgan wedi'i neud bore 'ma", "Let's get the scan done this morning", [R("let's have"), P("y sgan", "the scan"), X.boreMa], ["let's have the scan", "let's get the scan done this morning"]),
   B("ac mi gymrwn ni hi o fan'na", "and we'll take it from there", [R("and", "ac"), P("mi gymrwn ni hi", "we'll take it", null, "scene 1's 'cymryd' (take), 'we will' form"), P("o fan'na", "from there")], ["and we'll take it", "and we'll take it from there"])],
  ["2 builds at the comma."]);
add("14", "SC23-F02-S05", "Mi ddo i'n ôl atoch chi fy hun efo'r canlyniad.", "I'll come back to you myself with the result.",
  [X.ddoI(), B("efo'r canlyniad", "with the result", [R("with", "efo'r"), P("canlyniad", "result")], ["with the result"])]);

add("15", "SC23-F03-S01", "Bore da — sut dach chi'n teimlo heddiw?", "Good morning, how are you feeling today?",
  [X.boreDa(), B("sut dach chi'n teimlo heddiw?", "how are you feeling today?", [X.sutTeimlo, R("today")], ["how are you feeling today?"])],
  ["Repeats 23.01: revisits, not rebuilds."]);
add("16", "SC23-F03-S01", "Unrhyw boen dros nos?", "Any pain overnight?", [X.poen()]);

add("17", "SC23-F03-S03", "Mae hynna'n bwysig — dw i'n falch eich bod chi wedi deud wrtha i.", "That's important, and I'm glad you told me.",
  [B("Mae hynna'n bwysig", "That's important", [R("that's"), P("'n bwysig", "important", "yn bwysig", "scene 1's 'mae'n bwysig' (it's important) shares it")], ["that's important"]),
   B("dw i'n falch eich bod chi wedi deud wrtha i", "I'm glad you told me", [P("dw i'n falch", "I'm glad"), R("that you"), P("wedi deud", "said", null, "wedi = have (done)"), R("to me")],
    ["I'm glad that you", "I'm glad that you said", "I'm glad you told me"])],
  ["2 builds at the dash."]);
add("18", "SC23-F03-S03", "Dangoswch i mi'n union lle, ac mi wna i'ch archwilio chi'n iawn rŵan yn hytrach na dyfalu.", "Show me exactly where, and I'll examine you properly now rather than guess.",
  [B("Dangoswch i mi'n union lle", "Show me exactly where", [P("dangoswch i mi", "show me"), P("'n union", "exactly", "yn union"), P("lle", "where")], ["show me exactly", "show me exactly where"]),
   B("ac mi wna i'ch archwilio chi'n iawn rŵan", "and I'll examine you properly now", [R("and", "ac"), P("mi wna i'ch archwilio chi", "I'll examine you"), P("'n iawn", "properly", "yn iawn"), R("now")],
    ["and I'll examine you", "and I'll examine you properly", "and I'll examine you properly now"]),
   B("yn hytrach na dyfalu", "rather than guess", [P("yn hytrach na", "rather than"), P("dyfalu", "guess")], ["rather than guess"])],
  ["3 builds, at the comma and before 'yn hytrach'."]);

add("19", "SC23-F03-S05", "Dyma be sy'n digwydd nesa: mi wna i'ch archwilio chi rŵan, mi gymrwn ni waed, ac mi ddo i'n ôl atoch chi fy hun cyn cinio efo cynllun.", "Here's what happens next: I'll examine you now, we'll take bloods, and I'll come back to you myself before lunch with a plan.",
  [B("Dyma be sy'n digwydd nesa", "Here's what happens next", [P("dyma", "here's"), R("what"), P("sy'n digwydd", "happens"), P("nesa", "next")], ["here's what", "here's what happens", "here's what happens next"]),
   B("mi wna i'ch archwilio chi rŵan", "I'll examine you now", [P("mi wna i'ch archwilio chi", "I'll examine you"), R("now")], ["I'll examine you now"]),
   B("mi gymrwn ni waed", "we'll take blood", [P("mi gymrwn ni", "we'll take"), P("waed", "blood", "gwaed", "scene 21's 'gwaed', softened after 'gymrwn ni'")], ["we'll take blood"]),
   X.ddoI(),
   B("cyn cinio efo cynllun", "before lunch with a plan", [P("cyn cinio", "before lunch"), R("with"), P("cynllun", "a plan")], ["before lunch with", "before lunch with a plan"])],
  ["5 builds, at the colon and the commas, and before 'cyn cinio'."]);
add("20", "SC23-F03-S05", "Chewch chi mo'ch gadael yn pendroni.", "You won't be left wondering.",
  [B("Chewch chi mo'ch gadael yn pendroni", "You won't be left wondering", [P("chewch chi mo'ch gadael", "you won't be left"), P("yn pendroni", "wondering")], ["you won't be left wondering"])]);

flag("pod-text", "SC23-F01-S03", "'anelu at gael chi adra': the careful form is 'at eich cael chi adra'; the pod keeps the spoken 'gael chi'. Left as the pod says.");

module.exports = A.main({ GLOSS, glossOffer }, module);
