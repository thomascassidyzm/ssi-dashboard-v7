#!/usr/bin/env node
// author-scene4.cjs: the hand-authored scene 4 proposal (North health pod, cym_n_for_eng, pod "health"): Nyrs Rhys takes
// Gwen Hughes's blood pressure three times (left arm, the high reading, the drip). Only Nyrs Rhys's 9 lines are practised;
// Gwen's 9 are listened to. Built ON scenes 1-3 through scene-lib.cjs (revisits, cumulative ZUT, no repeat intros).
// Text only. Run scene 3 first (scene 4 builds on scene3-proposed.json).   node author-scene4.cjs [scene4-proposed.json]
"use strict";
const A = require("./scene-lib.cjs").scene(4);
const { P, R, B, add, flag } = A;

const GLOSS = {
  "will|mi fydd": [null, "borderline: 'will' on its own, as in 'the cuff will', 'the doctor will be'. Left plain; gloss offered"],
  "isn't|dydy": [null, "borderline: 'isn't' as in 'one reading isn't anything'; 'is' is ydy (scene 2). Left plain; gloss offered"],
};
const glossOffer = {
  "will|mi fydd": "as in something will",
  "isn't|dydy": "as in something isn't",
};

// scene 4 pieces met more than once (one object each, so one Welsh per English)
const X = {
  miFydd: P("mi fydd", "will"),
  ynMyndI: P("yn mynd i", "going to", null, "'going' (yn mynd) from scene 3 with 'i' (to): kept as one piece, as said"),
  wediGorffen: P("wedi gorffen", "all done"),
};
const bp = (verb, verbEn, said) => B(`Dw i jesd yn mynd i ${verb} eich pwysau gwaed chi`, `I'm just going to ${verbEn} your blood pressure`,
  [R("I am"), R("just"), X.ynMyndI, verb === "gymryd" ? R("take", "gymryd", "met as 'gymryd' after 'i'") : R("check"), R("your", "eich", said), R("blood pressure")],
  ["I'm just", "I'm just going to", `I'm just going to ${verbEn}`, `I'm just going to ${verbEn} your`, `I'm just going to ${verbEn} your blood pressure`]);
const sleeve = () => B("Fedrwch chi dorchi'ch llawes i mi", "Can you roll up your sleeve for me",
  [R("can you"), R("roll up your sleeve", "dorchi'ch llawes"), R("for me")],
  ["can you roll up your sleeve", "can you roll up your sleeve for me"]);

add("01", "SC04-F01-S01", "Dw i jyst yn mynd i gymryd eich pwysau gwaed chi a'ch tymheredd chi.", "I'm just going to take your blood pressure and your temperature.",
  [bp("gymryd", "take"),
   B("a'ch tymheredd chi", "and your temperature",
     [R("and", "a", "'a' before a consonant (the 'ac' of scene 3)"), R("your", "eich", "said 'a'ch'"), P("tymheredd chi", "temperature", "tymheredd", "the chi goes with eich, as 'pwysau gwaed chi'; introduced as plain 'tymheredd'")],
     ["and your", "and your temperature"])],
  ["2 builds: the second starts at 'a'ch'.", "POD TEXT: the pod says 'jyst'; the build uses 'jesd' (your ruling). Same in 4.07, 4.14, 4.17.",
   "'yn mynd i' (going to) is new as one piece; scene 3 met 'yn mynd' (going) alone."]);

add("02", "SC04-F01-S01", "Fedrwch chi dorchi'ch llawes i mi?", "Can you roll up your sleeve for me?",
  [sleeve()],
  ["Word for word scene 1's s23: a revisit, not a rebuild (the kit marks it)."]);

add("03", "SC04-F01-S03", "Mae'r fraich chwith yn iawn.", "The left arm's fine.",
  [B("Mae'r fraich chwith yn iawn", "The left arm's fine",
     [P("mae'r fraich chwith", "the left arm is", null, "kept whole like 'mae'r bobl' (the people are); contains its trigger: braich is a she-word, so 'r softens it to fraich"),
      P("yn iawn", "fine", null, "iawn alone is 'very' (scene 1); 'yn iawn' is 'fine'")],
     ["the left arm's fine"])]);

add("04", "SC04-F01-S03", "Mi fydd y cwff yn gwasgu am chydig eiliadau rŵan — wedyn mae o'n gollwng.", "The cuff will squeeze for a few seconds now, then it lets go.",
  [B("Mi fydd y cwff yn gwasgu am chydig eiliadau rŵan", "The cuff will squeeze for a few seconds now",
     [X.miFydd, P("y cwff", "the cuff"), P("yn gwasgu", "squeezing", null, "like 'yn poeni' (worrying), 'yn hedfan' (flying)"),
      P("am chydig eiliadau", "for a few seconds", null, "kept whole: 'for' is 'ers' (scene 1) and 'a few' is 'chydig o' (scene 2); here there is no 'o'"), R("now")],
     ["the cuff will", "the cuff will squeeze", "the cuff will squeeze for a few seconds", "the cuff will squeeze for a few seconds now"]),
   B("wedyn mae o'n gollwng", "after that it lets go",
     [P("wedyn", "after that", null, "'then' is 'ta (scene 1)"), R("it's"), P("yn gollwng", "letting go")],
     ["after that it's", "after that it lets go"])],
  ["2 builds at the dash.", "'wedyn' is 'after that' (pod 'then'): 'then' is already 'ta."]);

add("05", "SC04-F01-S05", "Mae o'n 135 dros 80 heddiw — llawer gwell.", "It's 135 over 80 today, much better.",
  [B("llawer gwell", "much better", [P("llawer gwell", "much better", null, "kept whole: 'better' is 'yn well' (scene 2); after llawer there is no yn and gwell stays unmutated")], [])],
  ["Only 'llawer gwell' is built: the reading '135 dros 80' is written in figures, so how Rhys says it (cant tri deg pump, or un tri pump) is not in the text. 'Mae o'n … heddiw' wraps round it."]);

add("06", "SC04-F01-S05", "Mi fydd y doctor yn hapus efo hynna.", "The doctor will be happy with that.",
  [B("Mi fydd y doctor yn hapus efo hynna", "The doctor will be happy with that",
     [X.miFydd, P("y doctor", "the doctor"), P("yn hapus", "happy"), P("efo hynna", "with that")],
     ["the doctor will", "the doctor will be happy", "the doctor will be happy with that"])],
  ["English 'happy' (pod 'pleased'): it is what hapus says."]);

add("07", "SC04-F02-S01", "Dw i jyst yn mynd i tsiecio'ch pwysau gwaed chi.", "I'm just going to check your blood pressure.",
  [B("Dw i jesd yn mynd i tsiecio'ch pwysau gwaed chi", "I'm just going to check your blood pressure",
     [R("I am"), R("just"), X.ynMyndI, R("check"), R("your", "eich", "said 'tsiecio'ch'"), R("blood pressure")],
     ["I'm just", "I'm just going to", "I'm just going to check", "I'm just going to check your", "I'm just going to check your blood pressure"])],
  ["All revisits but 'yn mynd i' (4.01)."]);

add("08", "SC04-F02-S01", "Wnewch chi dorchi eich llawes i mi?", "Will you roll up your sleeve for me?",
  [B("Wnewch chi dorchi eich llawes i mi", "Will you roll up your sleeve for me",
     [P("wnewch chi", "will you"), R("roll up your sleeve", "dorchi eich llawes", "said here without the contraction ('dorchi eich', not 'dorchi'ch'), as the pod has it"), R("for me")],
     ["will you roll up your sleeve", "will you roll up your sleeve for me"])],
  ["The pod has 'dorchi eich llawes' here and 'dorchi'ch llawes' in 4.02 and 4.15; both are fine Welsh, so the build follows the pod."]);

add("09", "SC04-F02-S03", "Dydy un darlleniad uchel ar ei ben ei hun ddim byd i boeni amdano fo — dyna'n union pam dan ni'n dal i tsiecio.",
  "One high reading on its own is nothing to worry about, that's exactly why we keep checking.",
  [B("Dydy un darlleniad uchel ar ei ben ei hun ddim byd i boeni amdano fo", "One high reading on its own is nothing to worry about",
     [P("dydy", "isn't"), P("un darlleniad uchel", "one high reading", null, "kept whole: the Welsh order is 'one reading high'"),
      P("ar ei ben ei hun", "on its own", null, "kept whole: an idiom ('on his head himself')"),
      P("ddim byd", "nothing", "dim byd", "met as 'ddim byd' after the verb; introduced unmutated as 'dim byd'"),
      P("i boeni", "to worry", null, "contains its trigger: i softens poeni (scene 2's 'worry')"), R("about it")],
     ["one high reading isn't", "one high reading on its own isn't", "one high reading on its own is nothing", "one high reading on its own is nothing to worry", "one high reading on its own is nothing to worry about"]),
   B("dyna'n union pam dan ni'n dal i tsiecio", "that's exactly why we keep checking",
     [P("dyna'n union pam", "that's exactly why", null, "kept whole: 'dyna' alone would be a second Welsh for 'that's' (scene 1's 'mae hynna')"),
      P("dan ni'n dal i", "we carry on", null, "'we keep' is 'dan ni'n cadw' (scene 3); dal i is 'carry on' doing"), R("check")],
     ["that's exactly why we carry on", "that's exactly why we keep checking"])],
  ["2 builds at the dash.", "Welsh says 'one reading isn't nothing to worry about': the chain starts 'one high reading isn't' and ends in natural English.",
   "'amdano fo' (about it) is scene 3's; the chain drops the 'it' at the end, as there."]);

add("10", "SC04-F02-S05", "Mae o wedi dod i lawr rhywfaint — 130 dros 80.", "It's come down a bit, 130 over 80.",
  [B("Mae o wedi dod i lawr rhywfaint", "It's come down a bit",
     [R("it's"), P("wedi dod", "has come"), R("down"), P("rhywfaint", "a bit", null, "'a little bit' is 'rhyw chydig' (scene 2); scene 3 kept 'rather' for braidd so 'a bit' is free")],
     ["it's come", "it's come down", "it's come down a bit"])],
  ["The reading '130 dros 80' is left out, as in 4.05."]);

add("11", "SC04-F02-S05", "Wedi gorffen.", "All done.",
  [B("Wedi gorffen", "All done", [X.wediGorffen], [])]);

add("12", "SC04-F02-S05", "Mi bicia i'n ôl ar ôl cinio i'w neud o eto.", "I'll pop back after lunch to do it again.",
  [B("Mi bicia i'n ôl ar ôl cinio i'w neud o eto", "I'll pop back after lunch to do it again",
     [P("mi bicia i", "I'll pop", null, "contains its trigger: mi softens picia"), P("yn ôl", "back", null, "said 'bicia i'n ôl'"),
      P("ar ôl", "after", null, "scene 2's 'ar eich ôl chi' (after you) wraps round; here nothing comes between"), P("cinio", "lunch"),
      R("to do", "i'w neud", "met as 'i'w neud' here (scene 2 'i'w gneud')"), R("it again")],
     ["I'll pop back", "I'll pop back after", "I'll pop back after lunch", "I'll pop back after lunch to do", "I'll pop back after lunch to do it again"])]);

add("13", "SC04-F03-S01", "Dw i jyst yn mynd i gymryd eich pwysau gwaed chi.", "I'm just going to take your blood pressure.",
  [bp("gymryd", "take")],
  ["Word for word 4.01a: a revisit, not a rebuild (the kit marks it)."]);

add("14", "SC04-F03-S01", "Fedrwch chi dorchi'ch llawes i mi?", "Can you roll up your sleeve for me?",
  [sleeve()],
  ["Word for word scene 1's s23: a revisit."]);

add("15", "SC04-F03-S03", "Dim ots — mi wnawn ni ddefnyddio'r fraich arall.", "Never mind, we'll use the other arm.",
  [B("Dim ots", "Never mind", [P("dim ots", "never mind", null, "kept whole: an idiom ('no matter'); pod English 'Not to worry'")], []),
   B("mi wnawn ni ddefnyddio'r fraich arall", "we'll use the other arm",
     [P("mi wnawn ni", "we'll", null, "scene 1's 'wnawn ni' (shall we) with mi, as a statement"),
      P("ddefnyddio", "use", "defnyddio", "met as 'ddefnyddio' after 'wnawn ni'; introduced unmutated as 'defnyddio'"),
      P("y fraich arall", "the other arm", null, "said 'ddefnyddio'r fraich'; contains its trigger: braich softens after y (a she-word)")],
     ["we'll use", "we'll use the other arm"])],
  ["2 builds at the dash.", "English 'never mind' (pod 'Not to worry'): 'worry' is poeni, so 'not to worry' would ask for poeni."]);

add("16", "SC04-F03-S03", "Gadwch i mi jyst symud y bwrdd 'ma o'ch ffordd chi.", "Let me just move this table out of your way.",
  [B("Gadwch i mi jesd symud y bwrdd 'ma o'ch ffordd chi", "Let me just move this table out of your way",
     [P("gadwch i mi", "let me", null, "as the pod has it; see the pod-text flag ('gadewch i mi'?)"), R("just"), P("symud", "move"),
      P("y bwrdd 'ma", "this table", null, "y … 'ma wraps round the word, as 'y gloch 'ma' (scene 3)"),
      P("o'ch ffordd chi", "out of your way", null, "kept whole: eich … chi wraps round ffordd")],
     ["let me just", "let me just move", "let me just move this table", "let me just move this table out of your way"])]);

add("17", "SC04-F03-S05", "Fydd o ddim i mewn am byth, dw i'n gaddo.", "It won't be in forever, I promise.",
  [B("Fydd o ddim i mewn am byth, dw i'n gaddo", "It won't be in forever, I promise",
     [P("fydd o ddim", "it won't be", null, "the negative starts mutated, as 'ddeuda i ddim' (scene 3)"), P("i mewn", "in"), P("am byth", "forever"),
      P("dw i'n gaddo", "I promise", null, "kept whole like 'dw i'n dod' (I come), 'dw i'n deud' (I say)")],
     ["it won't be in", "it won't be in forever", "it won't be in forever, I promise"])]);

add("18", "SC04-F03-S05", "Dyna ni — wedi gorffen am rŵan.", "There we are, all done for now.",
  [B("Dyna ni", "There we are", [P("dyna ni", "there we are", null, "kept whole: an idiom")], []),
   B("wedi gorffen am rŵan", "all done for now", [X.wediGorffen, P("am rŵan", "for now", null, "kept whole: 'for' is 'ers' (scene 1); 'now' (rŵan) is inside it")], ["all done for now"])],
  ["2 builds at the dash."]);

flag("pod-text", "SC04-F03-S03", "Rhys says 'Gadwch i mi'. Scene 1 settled 'gadewch i ni' (your 'gadewch' ruling). Built as the pod has it; should the pod say 'Gadewch i mi'?");
flag("pod-text", "SC04-F02-S04", "Gwen's English reads 'Is it come down?'. Proposed English: 'Has it come down?' (the Welsh 'Ydy o wedi dod i lawr?' is fine).");
flag("other", "SC04-F01-S05", "Blood-pressure readings are in figures ('135 dros 80', and '130 dros 80' in SC04-F02-S05), so how they are spoken is not in the text. They are left out of the builds; say if you want them built (and how they are said).");

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
