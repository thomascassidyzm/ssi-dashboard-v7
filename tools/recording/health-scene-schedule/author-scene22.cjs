#!/usr/bin/env node
// author-scene22.cjs: health scene 22 proposal (North, the Doctor's 9 lines: blood results, sugar on the threshold).
// Built with scene-lib.cjs on every earlier scene (revisits, ZUT and repeat builds across all scenes).   node author-scene22.cjs
"use strict";
const A = require("./scene-lib.cjs").scene(22);
const { P, R, B, add, flag } = A;

const GLOSS = {};
const glossOffer = {};

const X = {
  bobDimNormal: () => B("Mae bob dim yn edrych yn normal", "Everything looks normal", [P("mae bob dim yn edrych", "everything looks", null, "'bob dim' is scene 1's pob dim, softened as spoken after mae"), R("normal", "yn normal")], ["everything looks normal"]),
  siwgr: () => B("roedd eich siwgr gwaed chi braidd yn uchel", "your blood sugar was a bit high", [P("roedd", "was"), P("eich siwgr gwaed chi", "your blood sugar", null, "like scene 1's 'pwysau gwaed chi': eich … chi wraps the noun"), P("braidd", "rather", null, "'a bit' is scene 4's 'rhywfaint'"), P("yn uchel", "high")],
    ["your blood sugar was", "your blood sugar was a bit", "your blood sugar was a bit high"]),
  cadwGolwg: P("dewch i ni gadw golwg", "let's keep an eye", null, "kept whole: the pod says 'dewch i ni', and scene 1 teaches 'let's' alone as 'gadewch i ni' (see the flag); 'gadw' is cadw softened after 'i ni'"),
  rhanFwya: () => B("mae'r rhan fwya o bobl ar y cam yma yn gneud", "most people at this stage do", [P("mae'r rhan fwya o bobl", "most people"), P("ar y cam yma", "at this stage"), R("do", "yn gneud", "short answer 'do'")],
    ["most people at this stage", "most people at this stage do"]),
  torrwch: () => B("Torrwch y diodydd melys gynta", "Cut the sugary drinks first", [P("torrwch", "cut"), P("y diodydd melys", "the sugary drinks"), R("first", "gynta")], ["cut the sugary drinks", "cut the sugary drinks first"]),
  ailBrofi: () => B("ac mi wnawn ni ail-brofi ymhen tri mis", "and we'll re-test in three months", [R("and", "ac"), P("mi wnawn ni", "we'll"), P("ail-brofi", "re-test"), P("ymhen tri mis", "in three months", null, "ymhen = in (a time from now)")],
    ["and we'll", "and we'll re-test", "and we'll re-test in three months"]),
};
const ond = () => R("but");

add("01", "SC22-F01-S01", "Mae'ch canlyniadau chi wedi dod yn ôl, ac mae'n dda gen i ddeud bod bob dim yn edrych yn normal.", "Your results have come back, and I'm pleased to say everything looks normal.",
  [B("Mae'ch canlyniadau chi wedi dod yn ôl", "Your results have come back", [P("mae'ch canlyniadau chi", "your results"), P("wedi dod yn ôl", "have come back", null, "kept whole: wedi = have (done)")], ["your results have come back"]),
   B("ac mae'n dda gen i ddeud", "and I'm pleased to say", [R("and", "ac"), P("mae'n dda gen i", "I'm pleased", null, "literally 'it is good with me'"), R("say", "ddeud", "deud softened after 'gen i'")], ["and I'm pleased", "and I'm pleased to say"]),
   B("bod bob dim yn edrych yn normal", "that everything looks normal", [P("bod bob dim", "that everything"), P("yn edrych", "looks"), R("normal", "yn normal")], ["that everything looks", "that everything looks normal"])],
  ["3 builds, at the comma and after 'ddeud'."]);
add("02", "SC22-F01-S01", "Roedd eich siwgr gwaed chi braidd yn uchel, felly dewch i ni gadw golwg ar hynny.", "Your blood sugar was a bit high, so let's keep an eye on that.",
  [X.siwgr(),
   B("felly dewch i ni gadw golwg ar hynny", "so let's keep an eye on that", [R("so"), X.cadwGolwg, P("ar hynny", "on that")],
    ["so let's keep an eye", "so let's keep an eye on that"])],
  ["2 builds at the comma."]);

add("03", "SC22-F01-S03", "Mae o'n newyddion da, ydy.", "It is good news, yes.",
  [B("Mae o'n newyddion da, ydy", "It is good news, yes", [R("it's", "mae o'n"), P("newyddion", "news"), R("good"), P("ydy", "yes, it is", null, "Welsh answers with the verb: 'ydy' = yes, it is")], ["it's news", "it's good news", "it's good news, yes"])]);
add("04", "SC22-F01-S03", "Ac dim ond prin dros y llinell mae'r siwgr — meddyliwch amdano fo fel rhybudd, ymhell cyn unrhyw ddiagnosis.", "And the sugar is only just over the line: think of it as a warning, well before any diagnosis.",
  [B("Ac dim ond prin dros y llinell mae'r siwgr", "And the sugar is only just over the line", [R("and", "ac"), P("dim ond", "only"), P("prin dros y llinell", "just over the line", null, "prin = barely"), P("mae'r siwgr", "the sugar is")],
    ["and only", "and only just over the line", "and the sugar is only just over the line"]),
   B("meddyliwch amdano fo fel rhybudd", "think of it as a warning", [P("meddyliwch amdano fo", "think of it"), P("fel rhybudd", "as a warning")], ["think of it as a warning"]),
   B("ymhell cyn unrhyw ddiagnosis", "well before any diagnosis", [P("ymhell cyn", "well before"), R("any"), P("ddiagnosis", "diagnosis", "diagnosis", "met as 'ddiagnosis' after 'unrhyw'")], ["well before any", "well before any diagnosis"])],
  ["3 builds, at the dash and the comma.", "The build follows the pod's 'Ac dim ond'; see the pod-text flag ('a' before a consonant)."]);

add("05", "SC22-F01-S05", "Mi fedrwch, yn hollol — mae'r rhan fwya o bobl ar y cam yma yn gneud.", "You can, absolutely: most people at this stage do.",
  [B("Mi fedrwch, yn hollol", "You can, absolutely", [P("mi fedrwch", "you can", null, "the short answer: 'yes, you can'"), P("yn hollol", "absolutely")], ["you can, absolutely"]), X.rhanFwya()],
  ["2 builds at the dash."]);
add("06", "SC22-F01-S05", "Torrwch y diodydd melys gynta — dyna'r fuddugoliaeth fwya un — ac mi wnawn ni ail-brofi ymhen tri mis.", "Cut the sugary drinks first, that's the single biggest win, and we'll re-test in three months.",
  [X.torrwch(),
   B("dyna'r fuddugoliaeth fwya un", "that's the single biggest win", [P("dyna'r", "that's the"), P("fuddugoliaeth", "win", "buddugoliaeth", "met as 'fuddugoliaeth' after 'y' (a feminine noun); introduced unmutated as 'buddugoliaeth'"), P("fwya un", "single biggest", "mwya un", "met as 'fwya un' after the feminine 'buddugoliaeth'; said alone unmutated as 'mwya un' (Aran, 2026-12-04, cs #987)")], ["that's the win", "that's the single biggest win"]),
   X.ailBrofi()],
  ["3 builds, at each dash.", "'gynta' is scene 1's 'first' (cynta), met softened as in scene 1."]);

add("07", "SC22-F02-S01", "Mae bob dim yn edrych yn normal, ond roedd eich siwgr gwaed chi braidd yn uchel.", "Everything looks normal, but your blood sugar was a bit high.",
  [X.bobDimNormal(), B("ond roedd eich siwgr gwaed chi braidd yn uchel", "but your blood sugar was a bit high", [ond(), P("roedd", "was"), P("eich siwgr gwaed chi", "your blood sugar"), P("braidd", "rather", null, "'a bit' is scene 4's 'rhywfaint'"), P("yn uchel", "high")], ["but was", "but your blood sugar was", "but your blood sugar was a bit", "but your blood sugar was a bit high"])]);

add("08", "SC22-F02-S03", "Pedwar deg wyth oedd o.", "It was forty-eight.",
  [B("Pedwar deg wyth oedd o", "It was forty-eight", [P("pedwar deg wyth", "forty-eight"), P("oedd o", "it was")], ["it was forty-eight"])],
  ["Welsh puts the number first for emphasis."]);
add("09", "SC22-F02-S03", "Dan ni'n licio o dan bedwar deg dau, ac mae diabetes yn dechra ar bedwar deg wyth — felly dach chi'n union ar y trothwy.", "We like under forty-two, and diabetes starts at forty-eight, so you're right on the threshold.",
  [B("Dan ni'n licio o dan bedwar deg dau", "We like under forty-two", [P("dan ni'n licio", "we like"), P("o dan", "under"), P("bedwar deg dau", "forty-two", "pedwar deg dau", "met as 'bedwar' after 'o dan'; introduced unmutated")], ["we like under", "we like under forty-two"]),
   B("ac mae diabetes yn dechra ar bedwar deg wyth", "and diabetes starts at forty-eight", [R("and", "ac"), P("mae diabetes yn dechra", "diabetes starts"), P("ar bedwar deg wyth", "at forty-eight", null, "ar softens pedwar to bedwar")], ["and diabetes starts", "and diabetes starts at forty-eight"]),
   B("felly dach chi'n union ar y trothwy", "so you're right on the threshold", [R("so"), R("you are", "dach chi"), P("'n union", "exactly", "yn union", "'yn union' = exactly; the build says 'right on'"), P("ar y trothwy", "on the threshold")], ["so you are", "so you're exactly", "so you're right on the threshold"])],
  ["3 builds, at the comma and the dash."]);
add("10", "SC22-F02-S03", "Sy'n gneud hwn yn union yr adeg i weithredu, tra mae hi'n dal yn hawdd.", "Which makes this exactly the time to act, while it's still easy.",
  [B("Sy'n gneud hwn yn union yr adeg i weithredu", "Which makes this exactly the time to act", [P("sy'n gneud hwn", "which makes this"), P("yn union", "exactly"), P("yr adeg", "the time"), P("i weithredu", "to act", null, "contains its trigger: i softens gweithredu")],
    ["which makes this exactly", "which makes this exactly the time", "which makes this exactly the time to act"]),
   B("tra mae hi'n dal yn hawdd", "while it's still easy", [P("tra", "while"), P("mae hi'n dal", "it's still"), P("yn hawdd", "easy")], ["while it's still", "while it's still easy"])],
  ["2 builds at the comma."]);

add("11", "SC22-F02-S05", "Mae'r rhan fwya o bobl ar y cam yma yn gneud.", "Most people at this stage do.", [X.rhanFwya()]);
add("12", "SC22-F02-S05", "Mi wna i ofyn i'r nyrs eich bwcio chi i mewn i'r clinig ffordd o fyw — help ymarferol; does 'na neb yn mynd i bregethu wrthach chi.", "I'll ask the nurse to book you into the lifestyle clinic: practical help; nobody's going to lecture you.",
  [B("Mi wna i ofyn i'r nyrs eich bwcio chi", "I'll ask the nurse to book you", [P("mi wna i", "I'll"), P("ofyn", "ask", "gofyn", "scene 1's 'gofyn', met as 'ofyn' after 'mi wna i'"), R("the nurse", "i'r nyrs", "gofyn i = ask (someone)"), P("eich bwcio chi", "to book you")], ["I'll ask", "I'll ask the nurse", "I'll ask the nurse to book you"]),
   B("i mewn i'r clinig ffordd o fyw", "into the lifestyle clinic", [P("i mewn i'r clinig", "into the clinic"), P("ffordd o fyw", "lifestyle", null, "literally 'way of living'")], ["into the lifestyle clinic"]),
   B("help ymarferol", "practical help", [P("help ymarferol", "practical help")], []),
   B("does 'na neb yn mynd i bregethu wrthach chi", "nobody's going to lecture you", [P("does 'na neb", "nobody", null, "literally 'there isn't anyone'"), P("yn mynd i", "going to"), P("bregethu wrthach chi", "lecture you", "pregethu wrthach chi", "met as 'bregethu' after 'i'; introduced unmutated; literally 'preach at you' (wrthach chi = wrth + chi, spoken)")],
    ["nobody's going to", "nobody's going to lecture you"])],
  ["4 builds, at the dash and the semicolon. 'ofyn' revisits scene 1's 'gofyn' (ask)."]);

add("13", "SC22-F03-S01", "Mae bob dim yn edrych yn normal, ond roedd eich siwgr gwaed chi braidd yn uchel — dewch i ni gadw golwg arno fo.", "Everything looks normal, but your blood sugar was a bit high: let's keep an eye on it.",
  [X.bobDimNormal(), B("ond roedd eich siwgr gwaed chi braidd yn uchel", "but your blood sugar was a bit high", [ond(), P("roedd", "was"), P("eich siwgr gwaed chi", "your blood sugar"), P("braidd", "rather", null, "'a bit' is scene 4's 'rhywfaint'"), P("yn uchel", "high")], ["but was", "but your blood sugar was", "but your blood sugar was a bit", "but your blood sugar was a bit high"]),
   B("dewch i ni gadw golwg arno fo", "let's keep an eye on it", [X.cadwGolwg, P("arno fo", "on it")], ["let's keep an eye on it"])],
  ["The first two builds repeat 22.07: revisits, not rebuilds."]);

add("14", "SC22-F03-S03", "Mae hanes teulu yn codi'r siawns, ydy — dach chi'n iawn i sôn.", "Family history does raise the chances, yes; you're right to mention it.",
  [B("Mae hanes teulu yn codi'r siawns, ydy", "Family history raises the chances, yes", [P("mae hanes teulu", "family history"), P("yn codi'r siawns", "raises the chances"), P("ydy", "yes, it is")], ["family history raises the chances", "family history raises the chances, yes"]),
   B("dach chi'n iawn i sôn", "you're right to mention it", [R("you are", "dach chi"), P("'n iawn i sôn", "right to mention it", "yn iawn i sôn", "kept whole: scene 1 teaches 'right' as 'reit' and 'iawn' as 'very'")], ["you're right to mention it"])],
  ["2 builds at the dash."]);
add("15", "SC22-F03-S03", "Ond mae be dach chi'n ei fwyta a sut dach chi'n symud yn cyfri mwy — ac mae newidiadau bach rŵan yn gneud gwahaniaeth go iawn.", "But what you eat and how you move count for more, and small changes now make a real difference.",
  [B("Ond mae be dach chi'n ei fwyta", "But what you eat", [ond(), P("mae be dach chi'n ei fwyta", "what you eat", null, "kept whole: 'be' is scene 2's 'what', and mae starts the Welsh sentence")], ["but what you eat"]),
   B("a sut dach chi'n symud yn cyfri mwy", "and how you move count for more", [R("and", "a"), P("sut", "how"), P("dach chi'n symud", "you move"), P("yn cyfri mwy", "count for more")], ["and how", "and how you move", "and how you move count for more"]),
   B("ac mae newidiadau bach rŵan", "and small changes now", [R("and", "ac"), P("mae newidiadau bach", "small changes"), R("now")], ["and small changes", "and small changes now"]),
   B("yn gneud gwahaniaeth go iawn", "make a real difference", [R("make", "yn gneud"), R("a difference", "gwahaniaeth"), P("go iawn", "real")], ["make a difference", "make a real difference"])],
  ["4 builds, at 'a sut', the dash and before 'yn gneud'."]);

add("16", "SC22-F03-S05", "Mae gynnoch chi'r fantais na chafodd hi, 'ta.", "Then you've got the advantage she didn't have.",
  [B("Mae gynnoch chi'r fantais na chafodd hi, 'ta", "Then you've got the advantage she didn't have", [P("mae gynnoch chi'r", "you've got the", null, "like scene 2's 'mae gen i' (I've got)"), P("fantais", "advantage", "mantais", "met as 'fantais' after 'y' (a feminine noun); introduced unmutated"), P("na chafodd hi", "that she didn't have"), R("then", "'ta")],
    ["you've got the advantage", "you've got the advantage that she didn't have", "then you've got the advantage she didn't have"])]);
add("17", "SC22-F03-S05", "Torrwch y diodydd melys gynta, ac mi wnawn ni ail-brofi ymhen tri mis.", "Cut the sugary drinks first, and we'll re-test in three months.",
  [X.torrwch(), X.ailBrofi()], ["Both builds repeat 22.06: revisits, not rebuilds."]);

flag("pod-text", "SC22-F01-S03", "'Ac dim ond prin dros y llinell' — 'ac' goes before a vowel; before 'dim' it is 'a'. The build follows the pod ('Ac dim ond'). Proposed pod text: 'A dim ond prin dros y llinell…'; the build then changes to match.");
flag("pod-text", "SC22-F01-S01", "'dewch i ni gadw golwg' (and SC22-F03-S01 'dewch i ni gadw golwg arno fo'): your scene 1 ruling teaches 'let's' = 'gadewch i ni'; scene 1 also kept 'dewch i ni gael' / 'dewch i ni ddechra' as spoken. Proposed here: 'dewch i ni' = let's, as the pod says. Say if you want 'gadewch i ni gadw golwg'.");

module.exports = A.main({ GLOSS, glossOffer }, module);
