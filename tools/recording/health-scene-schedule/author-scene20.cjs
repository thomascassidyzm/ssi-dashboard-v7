#!/usr/bin/env node
// author-scene20.cjs: the hand-authored scene 20 proposal (North health pod, cym_n_for_eng, pod "health"): the GP
// prescribes antibiotics. Built with scene-lib.cjs on the scenes before it (whatever is present). Only the Doctor's 9
// lines are practised; the GP Patient's 9 are listened to. Text only.   node author-scene20.cjs [out.json]
"use strict";
const A = require("./scene-lib.cjs").scene(20);
const { P, R, B, add, flag } = A;

const GLOSS = {};
const glossOffer = {};

const X = {
  course: P("cwrs", "a course"),
  twice: P("ddwywaith y dydd", "twice a day", null, "spoken 'ddwywaith' (softened as an adverb)"),
  finish: P("a gorffennwch", "and finish"),
  whole: P("y cwrs cyfan", "the whole course"),
  even: P("hyd yn oed", "even"),
  feeling: P("yn teimlo", "feeling"),
  chemist: P("fferyllydd chi", "chemist", null, "the chi goes with eich"),
  hour: P("yr awr", "the hour"),
  stop: P("stopio", "stop"),
};
const finishB = () => B("a gorffennwch y cwrs cyfan", "and finish the whole course", [X.finish, X.whole], ["and finish the whole course"]);
const evenB = () => B("hyd yn oed os dach chi'n teimlo'n well", "even if you feel better",
  [X.even, R("if"), R("you are"), R("feeling"), R("better")], ["even if", "even if you", "even if you feel", "even if you feel better"]);
const courseLine = () => [
  B("Cwrs o wrthfiotigau", "A course of antibiotics", [X.course, R("of antibiotics")], ["a course of antibiotics"]),
  B("un ddwywaith y dydd", "one twice a day", [P("un", "one"), X.twice], ["one twice a day"]),
  finishB(), evenB(),
];

// ---- F01 --------------------------------------------------------------------------------------------------------
add("01", "SC20-F01-S01", "Dw i'n mynd i roi cwrs o wrthfiotigau i chi.", "I'm going to give you a course of antibiotics.",
  [B("Dw i'n mynd i roi cwrs o wrthfiotigau i chi", "I'm going to give you a course of antibiotics",
     [R("I am"), R("going to"), P("roi", "give", "rhoi", "met as 'roi' after 'mynd i'; introduced unmutated as 'rhoi'"), X.course, R("of antibiotics"), R("you")],
     ["I'm going to", "I'm going to give", "I'm going to give a course", "I'm going to give a course of antibiotics", "I'm going to give you a course of antibiotics"])],
  ["'rhoi' is scene 8's 'put'; here it is 'give', the same Welsh under a second English.",
   "Welsh says 'give a course of antibiotics to you'; the last chain is in English order."]);

add("02", "SC20-F01-S01", "Cymrwch un ddwywaith y dydd, bore a gyda'r nos, a gorffennwch y cwrs cyfan hyd yn oed os dach chi'n teimlo'n well.",
  "Take one twice a day, morning and evening, and finish the whole course even if you feel better.",
  [B("Cymrwch un ddwywaith y dydd", "Take one twice a day", [P("cymrwch un", "take one", null, "kept whole: 'take' alone is scene 1's 'cymryd'"), X.twice], ["take one twice a day"]),
   B("bore a gyda'r nos", "morning and evening", [P("bore", "morning"), P("a gyda'r nos", "and evening")], ["morning and evening"]),
   finishB(), evenB()],
  ["4 builds at the commas and before 'hyd yn oed'.", "'yn teimlo' (feeling) and 'yn well' (better) are scene 18's; the chains say 'feel better'."]);

add("03", "SC20-F01-S03", "Dyna fo'n union.", "That's it exactly.",
  [B("Dyna fo'n union", "That's it exactly", [R("that's it"), R("exactly", "'n union")], ["that's it exactly"])],
  ["Scene 18's 'Dyna fo'n union' word for word: a revisit."]);

add("04", "SC20-F01-S03", "Gosodwch larwm ar eich ffôn os ydy o'n helpu — brecwast a swper ydy'r ffordd hawdd o gofio.",
  "Set an alarm on your phone if it helps, breakfast and supper is the easy way to remember.",
  [B("Gosodwch larwm ar eich ffôn", "Set an alarm on your phone", [P("gosodwch larwm", "set an alarm"), R("on"), R("your"), P("ffôn", "a phone", null, "the noun; 'phone' (the verb) is scene 12's 'ffoniwch'")],
     ["set an alarm on", "set an alarm on your", "set an alarm on your phone"]),
   B("os ydy o'n helpu", "if it helps", [R("if it's", "os ydy o"), P("yn helpu", "helps", null, "'help you' is scene 2's 'eich helpu chi'")], ["if it helps"]),
   B("brecwast a swper ydy'r ffordd hawdd o gofio", "breakfast and supper is the easy way to remember",
     [P("brecwast a swper", "breakfast and supper"), P("ydy'r ffordd hawdd", "is the easy way"), P("o gofio", "of remembering", null, "contains its trigger: 'o' softens cofio; 'to remember' is scene 2's 'i'w cofio'")],
     ["breakfast and supper is the easy way", "breakfast and supper is the easy way to remember"])],
  ["3 builds, split before 'os' and at the dash.", "'os ydy o' is a surface form of scene 12's 'if it's' (os ydy hi)."]);

add("05", "SC20-F01-S05", "Mae'r presgripsiwn wedi mynd yn electronig at eich fferyllydd chi — mi fydd o'n barod o fewn yr awr.",
  "The prescription's gone electronically to your chemist, it'll be ready within the hour.",
  [B("Mae'r presgripsiwn wedi mynd yn electronig at eich fferyllydd chi", "The prescription's gone electronically to your chemist",
     [P("mae'r presgripsiwn", "the prescription has", null, "kept whole, like scene 17's 'mae'r frest'"), P("wedi mynd", "gone"), P("yn electronig", "electronically"),
      P("at", "to", null, "the 'at' of sending to someone"), R("your"), X.chemist],
     ["the prescription's gone", "the prescription's gone electronically", "the prescription's gone electronically to", "the prescription's gone electronically to your", "the prescription's gone electronically to your chemist"]),
   B("mi fydd o'n barod o fewn yr awr", "it'll be ready within the hour",
     [R("will be"), R("it"), R("ready", "yn barod", "met as 'barod' (scene 9)"), R("within"), X.hour],
     ["it'll be", "it'll be ready", "it'll be ready within", "it'll be ready within the hour"])],
  ["2 builds at the dash.", "'yn barod' is taught as 'ready' here; scene 7 met it as 'already'."]);

// ---- F02 --------------------------------------------------------------------------------------------------------
add("06", "SC20-F02-S01", "Cwrs o wrthfiotigau — un ddwywaith y dydd, a gorffennwch y cwrs cyfan hyd yn oed os dach chi'n teimlo'n well.",
  "A course of antibiotics, one twice a day, and finish the whole course even if you feel better.",
  courseLine(), ["4 builds; the last two are 20.02's word for word."]);

add("07", "SC20-F02-S03", "Gwell peidio efo'r rhain — mi fedar alcohol neud y sgil-effeithiau'n waeth.", "Best not with these, alcohol can make the side effects worse.",
  [B("Gwell peidio efo'r rhain", "Best not with these", [P("gwell peidio", "best not"), P("efo'r rhain", "with these")], ["best not with these"]),
   B("mi fedar alcohol neud y sgil-effeithiau'n waeth", "alcohol can make the side effects worse",
     [R("can"), P("alcohol", "alcohol"), P("neud", "make", "gneud", "met as 'neud' after the subject; introduced as 'gneud'"), P("y sgil-effeithiau", "the side effects"), P("yn waeth", "worse")],
     ["alcohol can", "alcohol can make", "alcohol can make the side effects", "alcohol can make the side effects worse"])],
  ["2 builds at the dash.", "Welsh puts 'can' first ('can alcohol make'); the chains are in English order."]);

add("08", "SC20-F02-S03", "Wneith wythnos i ffwrdd ddim drwg.", "A week off won't do any harm.",
  [B("Wneith wythnos i ffwrdd ddim drwg", "A week off won't do any harm",
     [R("will", "wneith", "said without 'mi'"), R("a week"), P("i ffwrdd", "off"), P("ddim drwg", "no harm")],
     ["a week will", "a week off will", "a week off won't do any harm"])],
  ["'mi wneith' (will) is scene 18's; Welsh says 'will a week off do no harm'."]);

add("09", "SC20-F02-S05", "Dw i'n siŵr y bydd hi!", "I'm sure she will!",
  [B("Dw i'n siŵr y bydd hi!", "I'm sure she will!", [P("dw i'n siŵr", "I'm sure"), P("y bydd hi", "she will")], ["I'm sure she will!"])]);

add("10", "SC20-F02-S05", "Mi fydd y presgripsiwn efo eich fferyllydd chi o fewn yr awr.", "The prescription will be with your chemist within the hour.",
  [B("Mi fydd y presgripsiwn efo eich fferyllydd chi", "The prescription will be with your chemist",
     [R("will be"), P("y presgripsiwn", "the prescription"), R("with"), R("your"), X.chemist],
     ["the prescription will be", "the prescription will be with", "the prescription will be with your", "the prescription will be with your chemist"]),
   B("o fewn yr awr", "within the hour", [R("within"), X.hour], ["within the hour"])],
  ["2 builds, split before 'o fewn'."]);
flag("pod-text", "SC20-F02-S05", "'efo eich fferyllydd chi' is uncontracted (reads written). Proposed spoken form: 'efo'ch fferyllydd chi'. The build is the same either way.");

// ---- F03 --------------------------------------------------------------------------------------------------------
add("11", "SC20-F03-S01", "Cwrs o wrthfiotigau — un ddwywaith y dydd, a gorffennwch y cwrs cyfan hyd yn oed os dach chi'n teimlo'n well.",
  "A course of antibiotics, one twice a day, and finish the whole course even if you feel better.",
  courseLine(), ["20.06 word for word: all 4 builds are revisits."]);

add("12", "SC20-F03-S03", "Cymrwch nhw efo bwyd — mae hynny'n gwarchod y stumog.", "Take them with food, that protects the stomach.",
  [B("Cymrwch nhw efo bwyd", "Take them with food", [R("take them", "cymrwch nhw", "the command form of scene 6's 'yn eu cymryd nhw'"), R("with"), P("bwyd", "food")],
     ["take them with", "take them with food"]),
   B("mae hynny'n gwarchod y stumog", "that protects the stomach",
     [P("mae hynny", "that is", null, "said 'mae hynny'n'"), P("yn gwarchod", "protecting"), P("y stumog", "the stomach")],
     ["that protects", "that protects the stomach"])],
  ["2 builds at the dash."]);

add("13", "SC20-F03-S03", "Ac os ydyn nhw'n dal i'ch ypsetio chi, ffoniwch ni yn hytrach na jesd stopio — stopio hanner ffordd ydy sut mae heintiau'n dod yn ôl yn gryfach.",
  "And if they still upset you, ring us rather than just stopping, stopping halfway is how infections come back stronger.",
  [B("Ac os ydyn nhw'n dal i'ch ypsetio chi", "And if they still upset you",
     [R("and if"), P("ydyn nhw", "they", null, "said 'ydyn nhw'n'"), P("yn dal i", "still"), P("eich ypsetio chi", "upset you", null, "said 'i'ch ypsetio chi'")],
     ["and if they", "and if they still", "and if they still upset you"]),
   B("ffoniwch ni yn hytrach na jesd stopio", "ring us rather than just stopping",
     [P("ffoniwch ni", "ring us"), P("yn hytrach na", "rather than"), R("just"), X.stop],
     ["ring us rather than", "ring us rather than just", "ring us rather than just stopping"]),
   B("stopio hanner ffordd", "stopping halfway", [X.stop, P("hanner ffordd", "halfway")], ["stopping halfway"]),
   B("ydy sut mae heintiau'n dod yn ôl yn gryfach", "is how infections come back stronger",
     [R("is"), R("how"), P("mae heintiau", "infections are"), R("come back", "yn dod yn ôl"), P("yn gryfach", "stronger", null, "contains its trigger: 'yn' softens cryfach")],
     ["is how", "is how infections", "is how infections come back", "is how infections come back stronger"])],
  ["4 builds at the comma and dash and before 'ydy'.", "The pod says 'jyst'; the build says 'jesd' (your ruling).",
   "'dod yn ôl' is scene 8's 'come back'."]);

add("14", "SC20-F03-S05", "Mae 'na lot o bobl yn gneud — dyna'r peth mwya naturiol pan dach chi'n teimlo'n well.", "A lot of people do, it's the most natural thing when you feel better.",
  [B("Mae 'na lot o bobl yn gneud", "A lot of people do", [R("there's"), R("a lot"), R("of people"), R("doing")],
     ["there's a lot", "there's a lot of people", "a lot of people do"]),
   B("dyna'r peth mwya naturiol pan dach chi'n teimlo'n well", "that's the most natural thing when you feel better",
     [P("dyna'r peth", "that's the thing"), P("mwya naturiol", "most natural"), R("when you"), X.feeling, R("better")],
     ["that's the most natural thing", "that's the most natural thing when you", "that's the most natural thing when you feel", "that's the most natural thing when you feel better"])],
  ["2 builds at the dash."]);

add("15", "SC20-F03-S05", "Ond y cwrs llawn, bob tro.", "But the full course, every time.",
  [B("Ond y cwrs llawn, bob tro", "But the full course, every time", [R("but"), P("y cwrs llawn", "the full course"), R("every time", "bob tro")],
     ["but the full course", "but the full course, every time"])]);

add("16", "SC20-F03-S05", "Cytuno?", "Agreed?",
  [B("Cytuno?", "Agreed?", [P("cytuno", "agreed")], [])],
  ["English 'agreed?' (pod 'deal?')."]);

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
