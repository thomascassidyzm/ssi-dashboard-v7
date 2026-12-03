#!/usr/bin/env node
// author-scene18.cjs: the hand-authored scene 18 proposal (North health pod, cym_n_for_eng, pod "health"): the GP's
// diagnosis (chest infection) and plan. Built with scene-lib.cjs on the scenes before it (whatever is present). Only the
// Doctor's 9 lines are practised; the GP Patient's 9 are listened to. Text only.   node author-scene18.cjs [out.json]
"use strict";
const A = require("./scene-lib.cjs").scene(18);
const { P, R, B, add, flag } = A;

const GLOSS = {};
const glossOffer = {};

const X = {
  chestInf: P("haint ar y frest", "a chest infection", null, "kept whole: Welsh says 'an infection on the chest'"),
  happening: P("sy'n digwydd", "that's happening", null, "like scene 1's 'sy'n siarad' (who speaks)"),
  common: P("yn gyffredin", "common", "cyffredin", "met as 'yn gyffredin'; introduced unmutated as 'cyffredin'"),
  feeling: P("yn teimlo", "feeling"),
  thisTime: P("yr adeg yma", "at this time"),
  ofYear: P("o'r flwyddyn", "of year", null, "contains its trigger: 'y' softens the feminine blwyddyn"),
  week: P("wythnos", "a week"),
  antibiotics: P("o wrthfiotigau", "of antibiotics", null, "contains its trigger: 'o' softens gwrthfiotigau"),
  rest: P("orffwys", "rest", "gorffwys", "met as 'orffwys' after 'digon o'; introduced unmutated as 'gorffwys'"),
  fluids: P("a hylifau", "and fluids"),
  ifNot: P("os nad ydach chi", "if you're not", null, "said 'os nad ydach chi'n'; scene 1's 'if not' is 'os nad ydy o'"),
  byFriday: P("erbyn dydd Gwener", "by Friday"),
  theCough: P("y peswch", "the cough"),
  tiredness: P("a'r blinder", "and the tiredness"),
};
const thinkB = () => B("dw i'n meddwl", "I think", [R("I'm thinking", "dw i'n meddwl")], []);
const chestB = () => B("Haint ar y frest sy'n digwydd", "A chest infection is what's happening", [X.chestInf, X.happening],
  ["a chest infection is what's happening"]);
const weekB = () => B("wythnos o wrthfiotigau", "a week of antibiotics", [X.week, X.antibiotics], ["a week of antibiotics"]);

// ---- F01 --------------------------------------------------------------------------------------------------------
add("01", "SC18-F01-S01", "Felly haint ar y frest sy'n digwydd, dw i'n meddwl.", "So a chest infection is what's happening, I think.",
  [B("Felly haint ar y frest sy'n digwydd", "So a chest infection is what's happening", [R("so"), X.chestInf, X.happening],
     ["so a chest infection", "so a chest infection is what's happening"]),
   thinkB()],
  ["2 builds at the comma.", "'dw i'n meddwl' is scene 17's 'I'm thinking'; here the build says 'I think'."]);

add("02", "SC18-F01-S01", "Dyna pam dach chi wedi bod yn pesychu ac yn teimlo mor flinedig.", "That's why you've been coughing and feeling so tired.",
  [B("Dyna pam dach chi wedi bod yn pesychu", "That's why you've been coughing",
     [P("dyna pam", "that's why"), R("you are"), P("wedi bod", "been"), R("cough", "yn pesychu")],
     ["that's why you're", "that's why you've been", "that's why you've been coughing"]),
   B("ac yn teimlo mor flinedig", "and feeling so tired",
     [R("and"), P("yn teimlo", "feeling"), P("mor flinedig", "so tired", null, "contains its trigger: 'mor' softens blinedig")],
     ["and feeling", "and feeling so tired"])],
  ["2 builds, split before 'ac'.", "'yn pesychu' is scene 17's 'cough'; the chain says 'coughing'."]);

add("03", "SC18-F01-S01", "Mae o'n gyffredin iawn yr adeg yma o'r flwyddyn.", "It's very common at this time of year.",
  [B("Mae o'n gyffredin iawn", "It's very common", [R("it's"), X.common, R("very")], ["it's common", "it's very common"]),
   B("yr adeg yma o'r flwyddyn", "at this time of year", [X.thisTime, X.ofYear], ["at this time of year"])],
  ["2 builds, split before 'yr adeg'."]);

add("04", "SC18-F01-S03", "Y newyddion da ydy y dylai o glirio'n llwyr efo triniaeth.", "The good news is it should clear completely with treatment.",
  [B("Y newyddion da ydy", "The good news is", [P("y newyddion da", "the good news"), R("is")], ["the good news is"]),
   B("y dylai o glirio'n llwyr efo triniaeth", "it should clear completely with treatment",
     [P("y dylai o", "it should"), P("glirio", "clear", "clirio", "met as 'glirio' after 'dylai o'; introduced unmutated as 'clirio'"),
      P("yn llwyr", "fully", null, "said 'glirio'n llwyr'; 'completely' is scene 11's 'yn hollol'"), R("with"), P("triniaeth", "treatment")],
     ["it should clear", "it should clear completely", "it should clear completely with", "it should clear completely with treatment"])],
  ["2 builds, split after 'ydy'."]);

add("05", "SC18-F01-S03", "Mae'r rhan fwya o bobl yn teimlo lot yn well o fewn tri neu bedwar diwrnod.", "Most people feel a lot better within three or four days.",
  [B("Mae'r rhan fwya o bobl yn teimlo lot yn well", "Most people feel a lot better",
     [P("mae'r rhan fwya", "most", null, "kept whole: 'the most part (is)'"), R("of people"), X.feeling, R("a lot"), R("better")],
     ["most people", "most people feel", "most people feel a lot", "most people feel a lot better"]),
   B("o fewn tri neu bedwar diwrnod", "within three or four days",
     [P("o fewn", "within"), P("tri", "three"), P("neu bedwar", "or four", null, "contains its trigger: 'neu' softens pedwar; 'or' alone is scene 8's ''ta'"),
      P("diwrnod", "days", null, "Welsh counts with the singular")],
     ["within three", "within three or four", "within three or four days"])],
  ["2 builds, split before 'o fewn'.", "'o bobl' is scene 7's 'of people'; the chain says 'most people'."]);

add("06", "SC18-F01-S05", "Felly dyma'r cynllun: wythnos o wrthfiotigau, digon o orffwys a hylifau, a dw i isio clywed gynnoch chi os nad ydach chi'n amlwg well erbyn dydd Gwener.",
  "So here's the plan: a week of antibiotics, plenty of rest and fluids, and I want to hear from you if you're not obviously better by Friday.",
  [B("Felly dyma'r cynllun", "So here's the plan", [R("so"), P("dyma'r cynllun", "here's the plan")], ["so here's the plan"]),
   weekB(),
   B("digon o orffwys a hylifau", "plenty of rest and fluids", [P("digon o", "plenty of"), X.rest, X.fluids], ["plenty of rest", "plenty of rest and fluids"]),
   B("a dw i isio clywed gynnoch chi", "and I want to hear from you", [P("a dw i isio", "and I want"), R("hear", "clywed"), R("from you")],
     ["and I want to hear", "and I want to hear from you"]),
   B("os nad ydach chi'n amlwg well erbyn dydd Gwener", "if you're not obviously better by Friday",
     [X.ifNot, P("yn amlwg", "obviously"), R("better", "well", "said 'amlwg well'"), X.byFriday],
     ["if you're not obviously", "if you're not obviously better", "if you're not obviously better by Friday"])],
  ["5 builds at the colon and commas.", "English 'obviously better' (pod 'clearly better'): 'clearly' is scene 1's 'yn glir'.",
   "'gynnoch chi' is scene 7's 'from you'."]);

// ---- F02 --------------------------------------------------------------------------------------------------------
add("07", "SC18-F02-S01", "Haint ar y frest sy'n digwydd, dw i'n meddwl — dyna'r peswch a'r blinder.", "A chest infection is what's happening, I think, that's the cough and the tiredness.",
  [chestB(), thinkB(),
   B("dyna'r peswch a'r blinder", "that's the cough and the tiredness",
     [P("dyna'r peswch", "that's the cough", null, "kept whole: 'that's' is scene 1's 'mae hynna'"), X.tiredness],
     ["that's the cough and the tiredness"])],
  ["3 builds; the second is 18.01's 'dw i'n meddwl' word for word."]);

add("08", "SC18-F02-S03", "Wrth gwrs.", "Of course.",
  [B("Wrth gwrs", "Of course", [R("of course")], [])]);

add("09", "SC18-F02-S03", "Mae 'na haint yn nhiwbiau'ch ysgyfaint chi — byg, yn y bôn.", "There's an infection in the tubes of your lungs, a bug, basically.",
  [B("Mae 'na haint yn nhiwbiau'ch ysgyfaint chi", "There's an infection in the tubes of your lungs",
     [R("there's"), P("haint", "an infection"), P("yn nhiwbiau", "in the tubes", null, "contains its trigger: 'yn' nasal-mutates tiwbiau"), R("your"),
      P("ysgyfaint chi", "lungs", null, "said 'nhiwbiau'ch ysgyfaint chi'; the chi goes with eich")],
     ["there's an infection", "there's an infection in the tubes", "there's an infection in the tubes of your", "there's an infection in the tubes of your lungs"]),
   B("byg, yn y bôn", "a bug, basically", [P("byg", "a bug"), P("yn y bôn", "basically")], ["a bug, basically"])],
  ["2 builds at the dash."]);

add("10", "SC18-F02-S03", "Dyna sy'n achosi'r peswch a'r blinder.", "That's what's causing the cough and the tiredness.",
  [B("Dyna sy'n achosi'r peswch a'r blinder", "That's what's causing the cough and the tiredness",
     [P("dyna sy'n achosi", "that's what's causing"), X.theCough, X.tiredness],
     ["that's what's causing the cough", "that's what's causing the cough and the tiredness"])]);

add("11", "SC18-F02-S03", "Mi wneith y tabledi ladd y chwilen.", "The tablets will kill the bug.",
  [B("Mi wneith y tabledi ladd y chwilen", "The tablets will kill the bug",
     [P("mi wneith", "will (do)", null, "spoken 'will' before a verb ('will kill'); plain 'will' is scene 4's 'mi fydd'"), R("the tablets"),
      P("ladd", "kill", "lladd", "met as 'ladd' after the tablets; introduced unmutated as 'lladd'"),
      P("y chwilen", "the bug", null, "literally 'the beetle'; 'a bug' is 'byg' (18.09)")],
     ["the tablets will", "the tablets will kill", "the tablets will kill the bug"])],
  ["Welsh puts 'will' first ('will the tablets kill'); the chains are in English order."]);

add("12", "SC18-F02-S05", "Dyna fo'n union.", "That's it exactly.",
  [B("Dyna fo'n union", "That's it exactly", [P("dyna fo", "that's it"), R("exactly", "'n union")], ["that's it exactly"])]);

add("13", "SC18-F02-S05", "Ydy'r gweddill yn gneud synnwyr?", "Does the rest make sense?",
  [B("Ydy'r gweddill yn gneud synnwyr?", "Does the rest make sense?",
     [P("ydy'r gweddill", "does the rest"), P("yn gneud synnwyr", "make sense")], ["does the rest make sense?"])]);

add("14", "SC18-F02-S05", "Pa gwestiynau sy gynnoch chi i mi?", "What questions have you got for me?",
  [B("Pa gwestiynau sy gynnoch chi i mi?", "What questions have you got for me?",
     [P("pa gwestiynau", "what questions", null, "contains its trigger: 'pa' softens cwestiynau"), P("sy gynnoch chi", "you've got", null, "'sy' = that/which: 'questions that you've got'; the question 'have you got' is 'oes gynnoch chi' (scene 6)"), R("for me")],
     ["what questions have you got", "what questions have you got for me?"])]);

// ---- F03 --------------------------------------------------------------------------------------------------------
add("15", "SC18-F03-S01", "Haint ar y frest sy'n digwydd, dw i'n meddwl — cyffredin yr adeg yma o'r flwyddyn.", "A chest infection is what's happening, I think, common at this time of year.",
  [chestB(), thinkB(),
   B("cyffredin yr adeg yma o'r flwyddyn", "common at this time of year", [P("cyffredin", "common", null, "said bare here"), X.thisTime, X.ofYear],
     ["common at this time", "common at this time of year"])],
  ["3 builds; the first two are 18.07's word for word."]);

add("16", "SC18-F03-S03", "Mae'ch calon chi'n iawn — dw i wedi gwrando arni hi, ac mae hi'n gry ac yn gyson.", "Your heart is fine, I've listened to it, and it's strong and steady.",
  [B("Mae'ch calon chi'n iawn", "Your heart is fine",
     [P("mae'ch calon chi", "your heart is", null, "kept whole, like 17's 'mae'r frest'"), P("yn iawn", "fine", null, "same Welsh as scene 8's 'properly'")],
     ["your heart is fine"]),
   B("dw i wedi gwrando arni hi", "I've listened to it", [R("I am"), P("wedi gwrando", "listened"), P("arni hi", "to it", null, "'ar' + 'hi': calon is feminine")],
     ["I've listened", "I've listened to it"]),
   B("ac mae hi'n gry ac yn gyson", "and it's strong and steady",
     [P("ac mae hi", "and it's", null, "'hi' for the heart"), P("yn gry", "strong", null, "spoken 'cry' for cryf; contains its trigger"), R("and"), P("yn gyson", "steady (regular)", null, "contains its trigger: 'yn' softens cyson; 'steady!' (take it easy) is scene 10's 'gan bwyll', 'regular' is scene 5's 'yn rheolaidd'")],
     ["and it's strong", "and it's strong and", "and it's strong and steady"])],
  ["3 builds at the dash and the comma."]);

add("17", "SC18-F03-S03", "Yr ysgyfaint ydy hyn.", "This is the lungs.",
  [B("Yr ysgyfaint ydy hyn", "This is the lungs", [P("yr ysgyfaint", "the lungs"), R("is"), P("hyn", "this")], ["the lungs is", "this is the lungs"])],
  ["Welsh says 'the lungs is this'; the last chain is in English order."]);

add("18", "SC18-F03-S03", "Taswn i'n poeni, mi faswn i'n deud wrthach chi'n blaen.", "If I were worried, I'd tell you straight.",
  [B("Taswn i'n poeni", "If I were worried", [P("taswn i", "if I were"), P("yn poeni", "worried", null, "said 'taswn i'n poeni'; 'worry' is scene 2's 'poeni'")], ["if I were worried"]),
   B("mi faswn i'n deud wrthach chi'n blaen", "I'd tell you straight",
     [P("mi faswn i", "I would"), R("say", "yn deud", "said 'faswn i'n deud'"), R("to you"), P("yn blaen", "straight", null, "contains its trigger: 'yn' softens plaen")],
     ["I would say", "I would tell you", "I would tell you straight"])],
  ["2 builds at the comma."]);

add("19", "SC18-F03-S05", "Bob amser.", "Always.",
  [B("Bob amser", "Always", [P("bob amser", "always")], [])]);

add("20", "SC18-F03-S05", "wythnos o wrthfiotigau, gorffwys a hylifau, a ffoniwch fi os nad ydach chi'n well erbyn dydd Gwener.",
  "A week of antibiotics, rest and fluids, and ring me if you're not better by Friday.",
  [weekB(),
   B("gorffwys a hylifau", "rest and fluids", [P("gorffwys", "rest"), X.fluids], ["rest and fluids"]),
   B("a ffoniwch fi os nad ydach chi'n well erbyn dydd Gwener", "and ring me if you're not better by Friday",
     [P("a ffoniwch fi", "and ring me"), X.ifNot, R("better"), X.byFriday],
     ["and ring me if you're not", "and ring me if you're not better", "and ring me if you're not better by Friday"])],
  ["The opening 'Felly —' is left out as a filler.", "3 builds; the first is 18.06's word for word."]);

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
