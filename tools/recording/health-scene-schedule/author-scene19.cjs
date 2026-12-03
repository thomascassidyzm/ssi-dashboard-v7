#!/usr/bin/env node
// author-scene19.cjs: the hand-authored scene 19 proposal (North health pod, cym_n_for_eng, pod "health"): the GP
// sends the patient for a blood test. Built with scene-lib.cjs on the scenes before it (whatever is present). Only the
// Doctor's 9 lines are practised; the GP Patient's 9 are listened to. Text only.   node author-scene19.cjs [out.json]
"use strict";
const A = require("./scene-lib.cjs").scene(19);
const { P, R, B, add, flag } = A;

const GLOSS = {};
const glossOffer = {};

const X = {
  sendYou: P("eich anfon chi", "send you", null, "said 'licio'ch anfon chi': Welsh says 'your sending'"),
  bloodTest: P("am brawf gwaed", "for a blood test", null, "contains its trigger: 'am' softens prawf; kept whole like scene 8's 'am y sbwnj'"),
  toBeAble: P("i fedru", "to be able to", null, "contains its trigger: 'i' softens medru"),
  ruleOut: P("diystyru", "rule out"),
  things: P("cwpwl o betha", "a couple of things", null, "spoken 'petha'; contains its trigger: 'o' softens"),
  nurse: P("y nyrs", "the nurse"),
  results: P("canlyniadau", "results"),
  meantime: P("yn y cyfamser", "in the meantime"),
  waitFor: P("aros am", "wait for", null, "'stay' is scene 1's 'aros'; this is 'aros am'"),
  book: P("archebwch", "book"),
  desk: P("wrth y ddesg", "at the desk", null, "contains its trigger: 'y' softens the feminine desg"),
};
const sendB = () => [
  B("Mi faswn i'n licio'ch anfon chi am brawf gwaed", "I'd like to send you for a blood test",
    [R("I would"), R("like"), X.sendYou, X.bloodTest], ["I'd like", "I'd like to send you", "I'd like to send you for a blood test"]),
  B("jesd i fedru diystyru cwpwl o betha", "just to rule out a couple of things",
    [R("just"), X.toBeAble, X.ruleOut, X.things], ["just to be able to", "just to be able to rule out", "just to rule out a couple of things"]),
];

// ---- F01 --------------------------------------------------------------------------------------------------------
add("01", "SC19-F01-S01", "Mi faswn i'n licio'ch anfon chi am brawf gwaed, jesd i fedru diystyru cwpwl o betha.", "I'd like to send you for a blood test, just to rule out a couple of things.",
  sendB(), ["2 builds at the comma.", "The pod says 'jyst'; the build says 'jesd' (your ruling).",
    "'mi faswn i' (I would) is scene 18's; 'yn licio' (like) is scene 8's."]);

add("02", "SC19-F01-S01", "Mi wneith y nyrs o heddiw, ac mi ddylen ni gael canlyniadau erbyn dydd Gwener.", "The nurse will do it today, and we should have results by Friday.",
  [B("Mi wneith y nyrs o heddiw", "The nurse will do it today", [R("will (do)", "mi wneith"), X.nurse, R("it"), R("today")],
     ["the nurse will", "the nurse will do it", "the nurse will do it today"]),
   B("ac mi ddylen ni gael canlyniadau erbyn dydd Gwener", "and we should have results by Friday",
     [P("ac mi ddylen ni", "and we should"), P("gael", "have", "cael", "met as 'gael' after 'ddylen ni'; introduced unmutated as 'cael'"), X.results, R("by Friday")],
     ["and we should have", "and we should have results", "and we should have results by Friday"])],
  ["2 builds at the comma.", "'mi wneith' is scene 18's 'will'; here it carries 'do' ('the nurse will do it')."]);

add("03", "SC19-F01-S03", "Da iawn.", "Good.",
  [B("Da iawn", "Good", [R("good"), R("very")], ["very good"])],
  ["Scene 8's 'Da iawn' word for word: a revisit."]);

add("04", "SC19-F01-S03", "Un syml ydy o — dim angen ymprydio, ac mae o'n cymryd dau funud.", "It's a simple one, no fasting needed, and it takes two minutes.",
  [B("Un syml ydy o", "It's a simple one", [P("un syml", "a simple one"), R("is"), R("it")], ["a simple one, it is", "it's a simple one"]),
   B("dim angen ymprydio", "no fasting needed", [P("dim angen", "no need"), P("ymprydio", "fasting")], ["no fasting needed"]),
   B("ac mae o'n cymryd dau funud", "and it takes two minutes",
     [R("and"), R("it's"), R("take", "yn cymryd", "said 'mae o'n cymryd'"), P("dau funud", "two minutes", null, "contains its trigger: 'dau' softens munud; Welsh counts with the singular")],
     ["and it's", "and it takes", "and it takes two minutes"])],
  ["3 builds at the dash and the comma.", "Welsh says 'simple one is it'; the last chain is in English order."]);

add("05", "SC19-F01-S05", "Yn union.", "Exactly.",
  [B("Yn union", "Exactly", [R("exactly")], [])]);

add("06", "SC19-F01-S05", "Daliwch i gymryd y tabledi yn y cyfamser — peidiwch ag aros am y canlyniadau.", "Keep taking the tablets in the meantime, don't wait for the results.",
  [B("Daliwch i gymryd y tabledi yn y cyfamser", "Keep taking the tablets in the meantime",
     [R("keep"), R("take", "gymryd", "said 'gymryd' after 'daliwch i'"), R("the tablets"), X.meantime],
     ["keep taking", "keep taking the tablets", "keep taking the tablets in the meantime"]),
   B("peidiwch ag aros am y canlyniadau", "don't wait for the results", [R("don't", "peidiwch ag", "'ag' before a vowel"), X.waitFor, R("the results")],
     ["don't wait for", "don't wait for the results"])],
  ["2 builds at the dash."]);

// ---- F02 --------------------------------------------------------------------------------------------------------
add("07", "SC19-F02-S01", "Mi faswn i'n licio'ch anfon chi am brawf gwaed, jesd i fedru diystyru cwpwl o betha.", "I'd like to send you for a blood test, just to rule out a couple of things.",
  sendB(), ["19.01 word for word: both builds are revisits."]);

add("08", "SC19-F02-S03", "Haint ac anemia, gan fwya.", "Infection and anaemia, mostly.",
  [B("Haint ac anemia, gan fwya", "Infection and anaemia, mostly", [R("an infection"), P("ac anemia", "and anaemia"), R("mostly")],
     ["infection and anaemia", "infection and anaemia, mostly"])],
  ["English 'mostly' (pod 'mainly'): 'gan fwya' is scene 1's 'mostly'."]);

add("09", "SC19-F02-S03", "Mi allai'r blinder fod yn haint yn unig, ond mae'n well gen i edrych a gwybod na dyfalu.", "The tiredness could just be an infection, but I'd rather look and know than guess.",
  [B("Mi allai'r blinder fod yn haint yn unig", "The tiredness could just be an infection",
     [P("mi allai", "could"), P("y blinder", "the tiredness", null, "said 'allai'r blinder'"), R("be", "fod", "said 'fod' after the subject"),
      R("an infection", "yn haint"), P("yn unig", "alone", null, "'just' is 'jesd' and 'only' is 'dim ond'")],
     ["the tiredness could", "the tiredness could be", "the tiredness could be an infection", "the tiredness could just be an infection"]),
   B("ond mae'n well gen i edrych a gwybod na dyfalu", "but I'd rather look and know than guess",
     [R("but"), P("mae'n well gen i", "I'd rather"), P("edrych a gwybod", "look and know", null, "kept whole: 'look' alone is scene 2's 'ylwch'"), P("na dyfalu", "than guess")],
     ["but I'd rather", "but I'd rather look and know", "but I'd rather look and know than guess"])],
  ["2 builds at the comma.", "Welsh says 'the tiredness could be an infection alone'; the last chain says 'just'."]);

add("10", "SC19-F02-S05", "Mi fedar y nyrs ei neud o heddiw — ac mi wnawn ni decstio os ydy o'n normal, neu ffonio os oes 'na rywbeth angen sgwrs.",
  "The nurse can do it today, and we'll text if it's normal, or ring if anything needs a chat.",
  [B("Mi fedar y nyrs ei neud o heddiw", "The nurse can do it today",
     [R("can"), X.nurse, P("ei neud o", "do it", null, "contains its trigger: 'ei' softens gneud"), R("today")],
     ["the nurse can", "the nurse can do it", "the nurse can do it today"]),
   B("ac mi wnawn ni decstio os ydy o'n normal", "and we'll text if it's normal",
     [P("ac mi wnawn ni", "and we'll"), P("decstio", "text", "tecstio", "met as 'decstio' after 'wnawn ni'; introduced unmutated as 'tecstio'"),
      R("if it's", "os ydy o", "met as 'os ydy hi' (scene 12); 'o' here for the results"), R("normally", "yn normal")],
     ["and we'll text", "and we'll text if it's", "and we'll text if it's normal"]),
   B("neu ffonio os oes 'na rywbeth angen sgwrs", "or ring if anything needs a chat",
     [P("neu ffonio", "or ring", null, "kept whole: 'or' alone is scene 8's ''ta'"), R("if"), R("is there"), R("something", "rywbeth", "said 'rywbeth' after ''na'"), P("angen sgwrs", "needs a chat")],
     ["or ring if", "or ring if there's", "or ring if there's something", "or ring if anything needs a chat"])],
  ["3 builds at the dash and the comma.", "'yn normal' is scene 17's 'normally'; the chain says 'normal'."]);

// ---- F03 --------------------------------------------------------------------------------------------------------
add("11", "SC19-F03-S01", "Mi faswn i'n licio i'r nyrs gymryd gwaed heddiw, ac mi gawn ni ganlyniadau erbyn dydd Gwener.", "I'd like the nurse to take some blood today, and we'll have results by Friday.",
  [B("Mi faswn i'n licio i'r nyrs gymryd gwaed heddiw", "I'd like the nurse to take some blood today",
     [R("I would"), R("like"), P("i'r nyrs", "for the nurse"), R("take", "gymryd", "said 'gymryd' after 'i'r nyrs'"), R("blood", "gwaed"), R("today")],
     ["I'd like", "I'd like the nurse to", "I'd like the nurse to take", "I'd like the nurse to take some blood", "I'd like the nurse to take some blood today"]),
   B("ac mi gawn ni ganlyniadau erbyn dydd Gwener", "and we'll have results by Friday",
     [P("ac mi gawn ni", "and we'll have"), P("ganlyniadau", "results", "canlyniadau", "met as 'ganlyniadau' after 'gawn ni'"), R("by Friday")],
     ["and we'll have results", "and we'll have results by Friday"])],
  ["2 builds at the comma."]);

add("12", "SC19-F03-S03", "Mae fory'n iawn — archebwch wrth y ddesg ar eich ffordd allan.", "Tomorrow's fine, book at the desk on your way out.",
  [B("Mae fory'n iawn", "Tomorrow's fine", [P("mae fory", "tomorrow is", null, "kept whole, like scene 17's 'mae'r frest'"), R("fine")], ["tomorrow's fine"]),
   B("archebwch wrth y ddesg ar eich ffordd allan", "book at the desk on your way out", [X.book, X.desk, P("ar eich ffordd allan", "on your way out")],
     ["book at the desk", "book at the desk on your way out"])],
  ["2 builds at the dash.", "'yn iawn' is scene 18's 'fine'."]);

add("13", "SC19-F03-S03", "Y boreau sy dawela.", "The mornings are quietest.",
  [B("Y boreau sy dawela", "The mornings are quietest", [P("y boreau", "the mornings"), P("sy dawela", "are quietest", null, "contains its trigger: 'sy' softens tawela")],
     ["the mornings are quietest"])]);

add("14", "SC19-F03-S05", "Archebwch wrth y ddesg i fod yn saff.", "Book at the desk to be safe.",
  [B("Archebwch wrth y ddesg i fod yn saff", "Book at the desk to be safe", [X.book, X.desk, P("i fod", "to be"), R("safe")],
     ["book at the desk", "book at the desk to be", "book at the desk to be safe"])]);

add("15", "SC19-F03-S05", "daliwch i gymryd y tabledi yn y cyfamser — peidiwch ag aros am ganlyniadau.", "Keep taking the tablets in the meantime, don't wait for results.",
  [B("daliwch i gymryd y tabledi yn y cyfamser", "Keep taking the tablets in the meantime",
     [R("keep"), R("take", "gymryd", "said 'gymryd' after 'daliwch i'"), R("the tablets"), X.meantime],
     ["keep taking", "keep taking the tablets", "keep taking the tablets in the meantime"]),
   B("peidiwch ag aros am ganlyniadau", "don't wait for results",
     [R("don't", "peidiwch ag", "'ag' before a vowel"), X.waitFor, P("ganlyniadau", "results", "canlyniadau", "met as 'ganlyniadau' after 'am'")],
     ["don't wait for", "don't wait for results"])],
  ["The opening 'A' is left out as a filler, so the first build is 19.06's word for word."]);

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
