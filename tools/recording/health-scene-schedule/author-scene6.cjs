#!/usr/bin/env node
// author-scene6.cjs: the hand-authored scene 6 proposal (North health pod, cym_n_for_eng, pod "health"): tablets.
// Nyrs Rhys's 9 lines practised (Gwen's 9 listened to). Shaped like author-scene2.cjs, built with scene-lib.cjs on every
// earlier scene. Text only.   node author-scene6.cjs [scene6-proposed.json]
"use strict";
const A = require("./scene-lib.cjs").scene(6);
const { P, R, B, dupe, add, flag } = A;

const GLOSS = {
  "it's you|chi": ["when you're putting 'you' first to stress it", "same idea as scene 2's 'mai chi'; plain, 'chi' would just sound like 'you' (which is 'i chi')"],
};
const glossOffer = {};

const X = {
  dyma: P("dyma", "here are"),
  tabledi: P("tabledi chi", "tablets", null, "chi goes with eich, not said in English (as 'manylion chi')"),
  arGyferBoreMa: P("ar gyfer bore 'ma", "for this morning", null, "kept whole: 'for' alone is already 'ers' (scene 1)"),
  dimOnd: P("dim ond", "only"),
  yDdau: P("y ddau", "the two", null, "contains its trigger: 'y' softens dau"),
  wyn: P("wyn", "white", "gwyn", "met as 'wyn' after 'dau'; introduced unmutated as 'gwyn'"),
  ynFanna: R("there", "yn fan'na", "scene 3's 'fan'na' with yn, as spoken"),
  dimByd: P("dim byd", "nothing"),
};

const herePills = () => B("Dyma'ch tabledi chi", "Here are your tablets",
  [X.dyma, R("your", null, "said 'dyma'ch' (vowel + eich contracts)"), X.tabledi], ["here are your", "here are your tablets"]);
const forMorning = () => B("ar gyfer bore 'ma", "for this morning", [X.arGyferBoreMa], []);
const onlyTwo = () => B("Dim ond y ddau wyn rŵan", "Only the two white ones now",
  [X.dimOnd, X.yDdau, X.wyn, R("now")], ["only the two", "only the two white ones", "only the two white ones now"]);
const otherAfter = () => B("mae'r llall ar ôl cinio", "the other one's after lunch",
  [P("mae'r llall", "the other one's"), P("ar ôl", "after"), P("cinio", "lunch")], ["the other one's after", "the other one's after lunch"]);

// ---- SC06-F01-S01 ----
add("01", "SC06-F01-S01", "Dyma'ch tabledi chi ar gyfer bore 'ma.", "Here are your tablets for this morning.",
  [herePills(), forMorning()],
  ["2 builds, split before 'ar gyfer' so the tablets lines in F02 and F03 are revisits.",
   "'dyma' is 'here are' ('this is' stays with scene 5's 'dyma'n union')."]);

add("02", "SC06-F01-S01", "Oes gynnoch chi ddŵr yn fan'na?", "Have you got water there?",
  [B("Oes gynnoch chi ddŵr yn fan'na?", "Have you got water there?",
     [P("oes gynnoch chi", "have you got"), R("water", "ddŵr", "met as 'ddŵr' after 'gynnoch chi'"), X.ynFanna],
     ["have you got water", "have you got water there?"])],
  ["Pod English 'some water'; the Welsh has no 'some'."]);

add("03", "SC06-F01-S01", "Dim ond y ddau wyn rŵan — mae'r llall ar ôl cinio.", "Only the two white ones now, the other one's after lunch.",
  [onlyTwo(), otherAfter()],
  ["2 builds at the dash.", "'dim ond' is 'only' (pod 'just'): 'just' is 'jesd'.",
   "Welsh says 'the two white' with no 'ones'; the chain English adds it."]);

// ---- SC06-F01-S03 ----
add("04", "SC06-F01-S03", "Perffaith.", "Perfect.", [B("Perffaith", "Perfect", [P("perffaith", "perfect")], [])], []);

add("05", "SC06-F01-S03", "Gadwch i mi jyst eich gwylio chi'n eu cymryd nhw, ac wedyn mi fedra i'w cofnodi nhw.", "Let me just watch you take them, and then I can record them.",
  [B("Gadwch i mi jesd eich gwylio chi'n eu cymryd nhw", "Let me just watch you take them",
     [P("gadwch i mi", "let me"), P("jesd", "just"), P("eich gwylio chi", "watch you", null, "Welsh wraps you round it, eich before and chi after"),
      P("yn eu cymryd nhw", "take them", null, "said 'chi'n eu cymryd nhw'; eu before and nhw after wrap 'them' round it")],
     ["let me just", "let me just watch you", "let me just watch you take them"]),
   B("ac wedyn mi fedra i'w cofnodi nhw", "and then I can record them",
     [P("ac wedyn", "and then"), R("I can", "mi fedra i'w", "said 'mi fedra i'w': the 'w is 'eu' (them) run on"),
      P("cofnodi nhw", "record them", "eu cofnodi nhw", "met after 'fedra i'w'; introduced whole as 'eu cofnodi nhw'")],
     ["and then I can", "and then I can record them"])],
  ["2 builds at the comma.", "The pod says 'jyst'; built as 'jesd' (your ruling), as scene 1 and 2 did. The pod line is not touched.",
   "'gadwch i mi' as scene 5 (see that pod-text note).", "Pod English 'sign them off'; 'cofnodi' is 'record'."]);
flag("pod-text", "SC06-F01-S03", "'jyst' in the pod line; built as 'jesd' (your ruling). Also 'gadwch i mi' as in SC05-F02-S03 (scene 1 taught 'gadewch'); built as the pod has it.");

// ---- SC06-F01-S05 ----
add("06", "SC06-F01-S05", "Hyfryd.", "Lovely.",
  [B("Hyfryd", "Lovely", [R("lovely", "hyfryd", "said on its own, without scene 1's 'yn'")], [])],
  ["Scene 1's 'lovely' met again: no new intro."]);

add("07", "SC06-F01-S05", "Mi fydda i'n ôl efo'r un ar-ôl-cinio, felly peidiwch â chymryd dim byd yn y cyfamser.", "I'll be back with the after-lunch one, so don't take anything in the meantime.",
  [B("Mi fydda i'n ôl efo'r un ar-ôl-cinio", "I'll be back with the after-lunch one",
     [R("I'll be"), R("back"), P("efo'r un", "with the one"), P("ar-ôl-cinio", "after-lunch", null, "the same words as 'ar ôl cinio' in 3; one piece only because the pod writes it hyphenated")],
     ["I'll be back", "I'll be back with the one", "I'll be back with the after-lunch one"]),
   B("felly peidiwch â chymryd dim byd yn y cyfamser", "so don't take anything in the meantime",
     [R("so"), R("don't"), R("take", "chymryd", "met as 'chymryd' after 'â'"), X.dimByd, P("yn y cyfamser", "in the meantime")],
     ["so don't", "so don't take", "so don't take anything", "so don't take anything in the meantime"])],
  ["2 builds at the comma.", "'dim byd' is introduced as 'nothing'; after 'peidiwch â' the English says 'anything'."]);
flag("pod-text", "SC06-F01-S05", "'ar-ôl-cinio' is hyphenated (copying the English 'after-lunch one'). Proposed: 'efo'r un ar ôl cinio' (same spoken words, no re-record); the build could then reuse 'ar ôl' + 'cinio'.");

// ---- SC06-F02-S01 ----
add("08", "SC06-F02-S01", "Dyma'ch tabledi chi.", "Here are your tablets.", [dupe(herePills(), "6.01a")], ["Word for word 1a: a revisit."]);
add("09", "SC06-F02-S01", "Dim ond y ddau wyn rŵan — mae'r llall ar ôl cinio.", "Only the two white ones now, the other one's after lunch.",
  [dupe(onlyTwo(), "6.03a"), dupe(otherAfter(), "6.03b")], ["Word for word 3: revisits."]);

// ---- SC06-F02-S03 ----
add("10", "SC06-F02-S03", "Dyna'r un newydd ddechreuodd y doctor ddoe — ar gyfer eich pwysau gwaed chi.", "That's the new one the doctor started yesterday, for your blood pressure.",
  [B("Dyna'r un newydd ddechreuodd y doctor ddoe", "That's the new one the doctor started yesterday",
     [P("dyna'r un newydd", "that's the new one", null, "kept whole: 'that's' alone is already 'mae hynna' (scene 1)"),
      P("ddechreuodd", "started", "dechreuodd", "met as 'ddechreuodd' after 'un newydd'; introduced unmutated"), P("y doctor", "the doctor"), P("ddoe", "yesterday")],
     ["that's the new one started", "that's the new one the doctor started", "that's the new one the doctor started yesterday"]),
   B("ar gyfer eich pwysau gwaed chi", "for your blood pressure",
     [P("ar gyfer eich pwysau gwaed chi", "for your blood pressure", null, "kept whole: 'for' alone is 'ers' (scene 1)")], [])],
  ["2 builds at the dash.", "Welsh says 'the new one started the doctor', so the chain is authored English."]);

add("11", "SC06-F02-S03", "Mae hi yn lle'r hen un las, dim yn ogystal â hi.", "It's instead of the old blue one, not as well as it.",
  [B("Mae hi yn lle'r hen un las", "It's instead of the old blue one",
     [P("mae hi yn lle", "it's instead of", null, "'hi' is the tablet (tabled is feminine); 'it's' alone stays 'mae o'"),
      P("y hen un", "the old one", "yr hen un", "said 'lle'r hen un'; introduced as 'yr hen un'"),
      P("las", "blue", "glas", "met as 'las' after 'un' (a feminine thing, the tablet); introduced unmutated as 'glas'")],
     ["it's instead of the old one", "it's instead of the old blue one"]),
   B("dim yn ogystal â hi", "not as well as it",
     [R("not"), P("yn ogystal â hi", "as well as it", null, "'hi' is the old tablet")], ["not as well as it"])],
  ["2 builds at the comma."]);

// ---- SC06-F02-S05 ----
add("12", "SC06-F02-S05", "Oes, ac mi dach chi'n dal i ofyn bob tro — chi ydy'r tsiec diogelwch gorau sy gynnon ni.", "There is, and you're still asking every time, it's you who's the best safety check we've got.",
  [B("Oes", "Yes, there is", [P("oes", "yes, there is", null, "answers Gwen's 'does?'")], []),
   B("ac mi dach chi'n dal i ofyn bob tro", "and you're still asking every time",
     [P("ac mi dach chi", "and you are", null, "'and you' alone is already 'a chithau' (scene 2)"), P("yn dal i", "still", null, "said 'chi'n dal i'"),
      R("ask"), P("bob tro", "every time", "pob tro", "met as 'bob tro'; introduced as 'pob tro' (like scene 1's 'bob dydd')")],
     ["and you're still", "and you're still asking", "and you're still asking every time"]),
   B("chi ydy'r tsiec diogelwch gorau sy gynnon ni", "it's you who's the best safety check we've got",
     [P("chi", "it's you"), R("is", "ydy", "said 'ydy'r' before 'y tsiec'"), P("y tsiec diogelwch", "the safety check"), P("gorau", "best"), P("sy gynnon ni", "we've got")],
     ["it's you who is", "it's you who's the safety check", "it's you who's the best safety check", "it's you who's the best safety check we've got"])],
  ["3 builds: at the comma and the dash.",
   "'chi' is put first to stress it, so the English says 'it's you who's …' (as scene 2's 'a fi' = 'and it's me'). 'it's you|chi' is on the gloss list.",
   "Welsh says 'the safety check best', so C3 is 'the best safety check'."]);

// ---- SC06-F03-S01 ----
add("13", "SC06-F03-S01", "Dyma'ch tabledi chi ar gyfer bore 'ma — y ddau wyn rŵan.", "Here are your tablets for this morning, the two white ones now.",
  [dupe(herePills(), "6.01a"), dupe(forMorning(), "6.01b"),
   B("y ddau wyn rŵan", "the two white ones now", [X.yDdau, X.wyn, R("now")], ["the two white ones", "the two white ones now"])],
  ["13a and 13b are word for word 1a and 1b: revisits. 13c is new (3a without 'dim ond')."]);

// ---- SC06-F03-S03 ----
add("14", "SC06-F03-S03", "Dewch i ni stopio'n fan'na 'ta, a tsiecio — dach chi'n hollol iawn i ddeud.", "Let's stop there, then, and check, you're quite right to say.",
  [B("Dewch i ni stopio'n fan'na 'ta, a tsiecio", "Let's stop there, then, and check",
     [P("dewch i ni stopio", "let's stop", null, "kept whole: 'let's' alone is already 'gadewch i ni' (scene 1)"), X.ynFanna, R("then"), P("a tsiecio", "and check")],
     ["let's stop there", "let's stop there, then", "let's stop there, then, and check"]),
   B("dach chi'n hollol iawn i ddeud", "you're quite right to say",
     [R("you are"), P("yn hollol iawn", "quite right", null, "said 'chi'n hollol iawn'"), P("i ddeud", "to say", null, "contains its trigger: 'i' softens deud")],
     ["you're quite right", "you're quite right to say"])],
  ["2 builds at the dash.", "Pod English 'stop right there'; the Welsh is 'stop there'."]);

add("15", "SC06-F03-S03", "Fedrwch chi ddeud eich enw llawn a'ch dyddiad geni wrtha i?", "Can you tell me your full name and your date of birth?",
  [B("Fedrwch chi ddeud eich enw llawn", "Can you say your full name",
     [R("can you"), R("say"), R("your"), R("name"), P("llawn", "full")],
     ["can you say", "can you say your", "can you say your name", "can you say your full name"]),
   B("a'ch dyddiad geni wrtha i?", "and your date of birth, to me?",
     [P("a'ch", "and your", null, "'a' + 'eich' run together"), R("date of birth"), R("to me")],
     ["and your date of birth", "and your date of birth, to me?"])],
  ["2 builds, split before 'a'ch'; one build would be 8 pieces.", "Welsh puts 'llawn' after 'enw', so C4 is 'your full name'.",
   "Build b's English keeps the Welsh order ('… to me?'); scene 2's 'Fedrwch chi ddeud eich dyddiad geni wrtha i?' is the model."]);
flag("gender-fixed", "SC06-F03-S04", "English 'William Hughes' -> 'Gwenllian Hughes' (Welsh likewise). English queued for re-voicing (ops/health-pod-english-revoice/north-english-approved.json); the Welsh is #917's approved swap, taken when the booth take is filed.");

// ---- SC06-F03-S05 ----
add("16", "SC06-F03-S05", "Diolch am ddeud.", "Thank you for saying.",
  [B("Diolch am ddeud", "Thank you for saying", [R("thank you"), P("am ddeud", "for saying", null, "contains its trigger: 'am' softens deud")], ["thank you for saying"])],
  ["No comma after 'Diolch' ('diolch am' is left as it is)."]);

add("17", "SC06-F03-S05", "Mi wna i tsiecio'r siart ddwywaith efo'r fferyllydd rŵan, a wna i ddim rhoi dim byd i chi nes byddwn ni'n siŵr.", "I'll check the chart twice with the pharmacist now, and I won't give you anything until we're sure.",
  [B("Mi wna i tsiecio'r siart ddwywaith efo'r fferyllydd rŵan", "I'll check the chart twice with the pharmacist now",
     [R("I will", "mi wna i", "scene 1's 'y gwna i', said 'mi wna i' at the start of a sentence"), R("check"),
      P("y siart", "the chart", null, "said 'tsiecio'r siart'"), P("ddwywaith", "twice", "dwywaith", "met as 'ddwywaith' (softened as an adverb); introduced unmutated"),
      P("efo'r fferyllydd", "with the pharmacist"), R("now")],
     ["I'll check", "I'll check the chart", "I'll check the chart twice", "I'll check the chart twice with the pharmacist", "I'll check the chart twice with the pharmacist now"]),
   B("a wna i ddim rhoi dim byd i chi", "and I won't give you anything",
     [P("a wna i ddim", "and I won't"), P("rhoi", "give"), X.dimByd, R("you")],
     ["and I won't give", "and I won't give anything", "and I won't give you anything"]),
   B("nes byddwn ni'n siŵr", "until we're sure",
     [P("nes", "until"), P("byddwn ni", "we'll be"), P("yn siŵr", "sure", null, "said 'ni'n siŵr'")],
     ["until we're", "until we're sure"])],
  ["3 builds: at the comma and before 'nes'.", "'mi wna i' is scene 1's 'I will' (y gwna i) met again, not a new piece.",
   "'nes' takes 'until' because 'till' is already 'tan' (scene 2).", "Pod English 'double-check'; the Welsh is 'check twice'."]);

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
