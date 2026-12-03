#!/usr/bin/env node
// author-scene7.cjs: the hand-authored scene 7 proposal (North health pod, cym_n_for_eng, pod "health"): the blood test.
// Built with scene-lib.cjs on scenes 1..6 (whatever is present). Only Nyrs Rhys's 9 lines are practised; Gwen's 9 are
// listened to. Text only.   node author-scene7.cjs [scene7-proposed.json]
"use strict";
const A = require("./scene-lib.cjs").scene(7);
const { P, R, B, add, flag } = A;

const GLOSS = {
  "wrong|o'i le": [null, "borderline: 'wrong' as in amiss (literally 'out of its place'), not 'incorrect'. Left plain; gloss offered"],
};
const glossOffer = { "wrong|o'i le": "as in something's amiss" };

// shared scene 7 pieces (one object each, so a piece is introduced once and met again after)
const X = {
  aLittle: P("chydig o", "a little", null, "the same Welsh as scene 1's 'a few' (chydig o): Welsh uses one word for both; English 'a little' because 'a few blood' is not English"),
  blood: P("waed", "blood", "gwaed", "met as 'waed' after 'chydig o'; introduced unmutated as 'gwaed'"),
  fromYou: P("gynnoch chi", "from you"),
  jab: P("pigiad", "jab"),
  scratch: P("crafiad", "scratch"),
  sharp: P("siarp", "sharp"),
  coming: P("yn dod", "coming"),
  finished: P("wedi gorffen", "finished"),
  press: P("pwyswch", "press"),
  thatOne: P("hwnna", "that one"),
  thereWeAre: P("dyna ni", "there we are"),
  nothing: P("dim byd", "nothing"),
  about: P("am", "about"),
  doing: P("yn gneud", "doing"),
  tablets: P("y tabledi", "the tablets"),
  willBe: P("mi fydd", "will be"),
};
const takeBlood = (withYou, now) => {
  const ps = [R("I need"), R("take"), X.aLittle, X.blood], ch = ["I need to take", "I need to take a little", "I need to take a little blood"];
  let cy = "Dw i angen cymryd chydig o waed", en = "I need to take a little blood";
  if (withYou) { ps.push(X.fromYou); cy += " gynnoch chi"; en += " from you"; ch.push(en); }
  if (now) { ps.push(R("now")); cy += " rŵan"; en += " now"; ch.push(en); }
  return B(cy, en, ps, ch);
};
const sharpOne = (word, piece, now) => {
  const ps = [piece, X.sharp, X.coming], ch = [`sharp ${word}`, `sharp ${word} coming`];
  let cy = `${piece.cy[0].toUpperCase() + piece.cy.slice(1)} siarp yn dod`, en = `Sharp ${word} coming`;
  if (now) { ps.push(R("now")); cy += " rŵan"; en += " now"; ch.push(`sharp ${word} coming now`); }
  return B(cy, en, ps, ch);
};
const pressBuild = () => B("Pwyswch ar hwnna i mi", "Press on that for me", [X.press, R("on"), X.thatOne, R("for me")],
  ["press on", "press on that", "press on that for me"]);

// ---- F01 --------------------------------------------------------------------------------------------------------
add("01", "SC07-F01-S01", "Dw i angen cymryd chydig o waed gynnoch chi rŵan.", "I need to take a little blood from you now.",
  [takeBlood(true, true)],
  ["One build of 6: 'I need' and 'take' are scene 1's (s07), 'now' too.",
   "'chydig o' is the same Welsh as scene 1's 'a few'; here it is introduced as 'a little' (one Welsh, two Englishes is allowed; never the other way round)."]);

add("02", "SC07-F01-S01", "Pigiad siarp yn dod... da iawn chi, wedi gorffen.", "Sharp scratch coming... well done, all finished.",
  [sharpOne("jab", X.jab, false),
   B("da iawn chi, wedi gorffen", "well done, all finished", [P("da iawn chi", "well done"), X.finished], ["well done, all finished"])],
  ["2 builds at the '...'.",
   "'pigiad' is taught as 'jab' and 'crafiad' (in 7.10) as 'scratch': the pod uses both for the English 'sharp scratch', so one of them needs other English (ZUT). 'Pigiad' is the usual nurse's word; 'crafiad' is the word-for-word 'scratch'.",
   "'da iawn chi' kept whole as 'well done': 'da iawn' alone is scene 1's 'very good'."]);

add("03", "SC07-F01-S01", "Pwyswch ar hwnna i mi.", "Press on that for me.",
  [pressBuild()],
  ["'hwnna' is 'that one' (a thing you can point at); 'that's' is scene 1's 'mae hynna', so 'that' never stands alone for either."]);

add("04", "SC07-F01-S03", "Dyna ni — i mewn y tro cynta.", "There we are, in first time.",
  [B("Dyna ni", "There we are", [X.thereWeAre], []),
   B("i mewn y tro cynta", "in first time", [P("i mewn", "into"), P("y tro cynta", "the first time")], ["in first time"])],
  ["2 builds at the dash.", "'i mewn' is introduced as 'into' so that plain 'in' stays free for 'yn' later; the chain says the natural 'in first time'."]);

add("05", "SC07-F01-S03", "Daliwch i bwyso am funud.", "Keep pressing for a minute.",
  [B("Daliwch i bwyso am funud", "Keep pressing for a minute",
     [P("daliwch i", "keep"), P("bwyso", "pressing", "pwyso", "met as 'bwyso' after 'daliwch i'; introduced unmutated as 'pwyso'"), P("am funud", "for a minute", null, "contains its trigger: 'am' softens munud")],
     ["keep pressing", "keep pressing for a minute"])],
  ["'pwyswch' (7.03) is 'press'; 'pwyso' here is 'pressing', so the two forms have their own English."]);

add("06", "SC07-F01-S03", "Ella cewch chi glais bach, dim byd i boeni amdano fo.", "You might get a little bruise, nothing to worry about.",
  [B("Ella cewch chi glais bach", "You might get a little bruise",
     [R("maybe"), P("cewch chi", "you'll get"), P("glais", "a bruise", "clais", "met as 'glais' after 'cewch chi'; introduced unmutated as 'clais'"), R("little")],
     ["maybe you'll get", "maybe you'll get a bruise", "you might get a little bruise"]),
   B("dim byd i boeni amdano fo", "nothing to worry about",
     [X.nothing, P("i boeni", "to worry", null, "contains its trigger: 'i' softens poeni (scene 2's 'worry')"), P("amdano fo", "about it")],
     ["nothing to worry", "nothing to worry about"])],
  ["2 builds at the comma.", "Welsh puts 'bach' after 'clais', so C3 is where 'little' arrives.", "'amdano fo' is 'about it'; the natural English drops the 'it'."]);

add("07", "SC07-F01-S05", "Mi gymra i'r ganmoliaeth.", "I'll take the compliment.",
  [B("Mi gymra i'r ganmoliaeth", "I'll take the compliment",
     [P("mi gymra i", "I'll take", null, "contains its trigger: 'mi' softens cymra"), P("y ganmoliaeth", "the compliment", null, "said 'i'r ganmoliaeth'; contains its trigger ('y' softens a feminine word)")],
     ["I'll take the compliment"])],
  []);

add("08", "SC07-F01-S05", "Dyna chi wedi gorffen — mi fydd y canlyniadau gan y doctor fory.", "That's you finished, the doctor will have the results tomorrow.",
  [B("Dyna chi wedi gorffen", "That's you finished", [P("dyna chi", "that's you"), X.finished], ["that's you finished"]),
   B("mi fydd y canlyniadau gan y doctor fory", "the doctor will have the results tomorrow",
     [X.willBe, P("y canlyniadau", "the results"), P("gan y doctor", "the doctor has", null, "gan = has (possession): 'the results with the doctor' = the doctor has the results; scene 5's 'efo'r doctor' is 'with the doctor' (company)"), P("fory", "tomorrow")],
     ["the results will be", "the results will be with the doctor", "the doctor will have the results tomorrow"])],
  ["2 builds at the dash.", "Welsh says 'will be the results with the doctor tomorrow', so the chain English is authored, not the pieces glued.",
   "'gan y doctor' is 'with the doctor' as one piece: plain 'with' is scene 1's 'efo'."]);

// ---- F02 --------------------------------------------------------------------------------------------------------
add("09", "SC07-F02-S01", "Dw i angen cymryd chydig o waed rŵan.", "I need to take a little blood now.",
  [takeBlood(false, true)],
  ["7.01 without 'gynnoch chi': every piece already met."]);

add("10", "SC07-F02-S01", "Crafiad siarp yn dod...", "Sharp scratch coming...",
  [sharpOne("scratch", X.scratch, false)],
  ["'crafiad' is 'scratch' (see 7.02 for 'pigiad' = 'jab')."]);

add("11", "SC07-F02-S03", "Dim ond dwy botel fach.", "Only two little bottles.",
  [B("Dim ond dwy botel fach", "Only two little bottles",
     [P("dim ond", "only"), P("dwy botel", "two bottles", null, "contains its trigger: 'dwy' softens potel"), R("little", "fach", "said 'fach' after the feminine 'potel'")],
     ["only two bottles", "only two little bottles"])],
  ["English 'only' (pod 'just'): 'jesd' is the Welsh 'just' (see scene 8)."]);

add("12", "SC07-F02-S03", "Mae'r doctor yn tsiecio'ch arennau chi a'ch cyfrif gwaed chi — gweld sut dach chi'n gneud ar y tabledi newydd.",
  "The doctor's checking your kidneys and your blood count, to see how you're doing on the new tablets.",
  [B("Mae'r doctor yn tsiecio'ch arennau chi", "The doctor's checking your kidneys",
     [P("mae'r doctor", "the doctor is"), P("yn tsiecio", "checking"), R("your", "eich", "said 'tsiecio'ch' (vowel + eich contracts)"), P("arennau chi", "kidneys", null, "the chi goes with eich, as scene 2's 'manylion chi'")],
     ["the doctor's checking", "the doctor's checking your", "the doctor's checking your kidneys"]),
   B("a'ch cyfrif gwaed chi", "and your blood count", [P("a'ch", "and your"), P("cyfrif gwaed chi", "blood count", null, "the chi goes with a'ch")], ["and your blood count"]),
   B("gweld sut dach chi'n gneud", "to see how you're doing",
     [R("see", "gweld", "met unmutated here"), P("sut", "how"), R("you are"), X.doing],
     ["to see how", "to see how you're", "to see how you're doing"]),
   B("ar y tabledi newydd", "on the new tablets", [R("on"), X.tablets, P("newydd", "new")], ["on the tablets", "on the new tablets"])],
  ["4 builds: at 'a'ch', at the dash, and before 'ar'. As one or two builds it would be 8-14 pieces.",
   "'yn tsiecio' (checking) is new as a piece; scene 2 met 'tsiecio' (check).", "'y tabledi' is a piece of its own because it comes back in 7.15."]);

add("13", "SC07-F02-S05", "Does 'na ddim byd o'i le — trefn arferol ydy o.", "There's nothing wrong, it's routine.",
  [B("Does 'na ddim byd o'i le", "There's nothing wrong", [P("does 'na ddim byd", "there's nothing"), P("o'i le", "wrong")], ["there's nothing wrong"]),
   B("trefn arferol ydy o", "it's routine", [P("trefn arferol", "routine"), R("is"), P("o", "it")], ["routine is", "it's routine"])],
  ["2 builds at the dash.", "'does 'na ddim byd' kept whole as 'there's nothing': cut, it would be 'there isn't' + 'nothing', a double negative in English.",
   "'routine ydy o' puts 'routine' first like scene 1's 'Dim Cymraeg ydy'; 'ydy' is scene 1's, with your own intro."]);
flag("pod-text", "SC07-F02-S05", "'trefn arferol' (routine) reads as the written word. Spoken might be 'jesd tsiec arferol ydy o' (just a routine check). Built as the pod has it; your call.");

add("14", "SC07-F02-S05", "Mi fedar y tabledi fod yn galed ar yr arennau, felly dan ni'n cadw golwg.", "The tablets can be hard on the kidneys, so we're keeping an eye.",
  [B("Mi fedar y tabledi fod yn galed ar yr arennau", "The tablets can be hard on the kidneys",
     [R("can"), X.tablets, P("fod", "be", "bod", "met as 'fod' after 'mi fedar'; introduced unmutated as 'bod'"), P("yn galed", "hard", null, "contains its trigger: 'yn' softens caled"), R("on"), P("yr arennau", "the kidneys")],
     ["the tablets can", "the tablets can be", "the tablets can be hard", "the tablets can be hard on", "the tablets can be hard on the kidneys"]),
   B("felly dan ni'n cadw golwg", "so we're keeping an eye",
     [R("so"), P("dan ni", "we are"), P("yn cadw golwg", "keeping an eye", null, "kept whole: 'cadw golwg' is the idiom")],
     ["so we're", "so we're keeping an eye"])],
  ["2 builds at the comma.", "Welsh says 'can the tablets be hard', so the chain English is authored ('the tablets can' …).",
   "'mi fedar' (can) is scene 2's, with your own intro."]);

add("15", "SC07-F02-S05", "Wedi gorffen, ylwch — pwyswch ar hwnna i mi.", "Finished, look, press on that for me.",
  [B("Wedi gorffen, ylwch", "All finished, look", [X.finished, R("look")], ["all finished, look"]),
   pressBuild()],
  ["2 builds at the dash. The second is 7.03 word for word: a revisit, not a rebuild."]);

// ---- F03 --------------------------------------------------------------------------------------------------------
add("16", "SC07-F03-S01", "Dw i angen cymryd chydig o waed gynnoch chi.", "I need to take a little blood from you.",
  [takeBlood(true, false)],
  ["7.01 without 'rŵan': every piece already met."]);

add("17", "SC07-F03-S01", "Pigiad siarp yn dod rŵan.", "Sharp jab coming now.",
  [sharpOne("jab", X.jab, true)],
  ["7.02's first build plus scene 1's 'now'."]);

add("18", "SC07-F03-S03", "Edrychwch i ffwrdd, mae hynny'n iawn — mae 'na lot o bobl yn gneud.", "Look away, that's okay, lots of people do.",
  [B("Edrychwch i ffwrdd, mae hynny'n iawn", "Look away, that's okay",
     [P("edrychwch i ffwrdd", "look away"), P("mae hynny'n iawn", "that's okay")], ["look away, that's okay"]),
   B("mae 'na lot o bobl yn gneud", "a lot of people do",
     [R("there's"), R("a lot"), P("o bobl", "of people", null, "contains its trigger: 'o' softens pobl"), X.doing],
     ["there's a lot", "there's a lot of people", "a lot of people do"])],
  ["2 builds at the dash.", "'edrychwch i ffwrdd' kept whole: 'look' alone is scene 2's 'ylwch'.",
   "'mae hynny'n iawn' kept whole as 'that's okay': 'that's' alone is scene 1's 'mae hynna'. Scene 1's 'if that's okay' is 'os ydy hynny'n iawn'."]);

add("19", "SC07-F03-S03", "Deudwch wrtha i am eich wyrion, ac mi fydd o wedi'i neud cyn i chi sylwi.", "Tell me about your grandchildren, and it'll be done before you notice.",
  [B("Deudwch wrtha i am eich wyrion", "Tell me about your grandchildren",
     [R("tell me"), X.about, R("your"), P("wyrion", "grandchildren")],
     ["tell me about", "tell me about your", "tell me about your grandchildren"]),
   B("ac mi fydd o wedi'i neud cyn i chi sylwi", "and it'll be done before you notice",
     [P("ac mi fydd o", "and it'll be"), P("wedi'i neud", "done"), P("cyn i chi", "before you"), P("sylwi", "notice")],
     ["and it'll be done", "and it'll be done before you", "and it'll be done before you notice"])],
  ["2 builds at the comma.", "'ac mi fydd o' kept whole as 'and it'll be'.", "English 'before you notice' (pod 'before you know it'), which is what the Welsh says."]);

add("20", "SC07-F03-S05", "Pedwar!", "Four!",
  [B("Pedwar!", "Four!", [P("pedwar", "four")], [])],
  []);

add("21", "SC07-F03-S05", "Dechreuwch efo'r hyna — dyna ni, wedi gorffen yn barod.", "Begin with the eldest, there we are, finished already.",
  [B("Dechreuwch efo'r hyna", "Begin with the eldest",
     [P("dechreuwch", "begin"), R("with"), P("y hyna", "the eldest", "yr hyna", "said 'efo'r hyna'; on its own it is 'yr hyna'")],
     ["begin with", "begin with the eldest"]),
   B("dyna ni, wedi gorffen yn barod", "there we are, all finished already", [X.thereWeAre, X.finished, P("yn barod", "already")],
     ["there we are, finished", "there we are, all finished already"])],
  ["2 builds at the dash.", "English 'begin' (pod 'start'): 'start' is scene 1's 'dechra' (ZUT)."]);

add("22", "SC07-F03-S05", "Ylwch!", "Look!",
  [B("Ylwch!", "Look!", [R("look")], [])],
  ["Scene 2's 'ylwch', on its own."]);

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
