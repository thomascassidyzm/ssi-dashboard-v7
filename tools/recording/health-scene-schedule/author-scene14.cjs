#!/usr/bin/env node
// author-scene14.cjs: the hand-authored scene 14 proposal (North health pod, cym_n_for_eng, pod "health"): the GP's
// first questions. The Doctor's 9 lines practised (the GP Patient's 9 listened to). Shaped like author-scene2.cjs,
// built with scene-lib.cjs on every earlier scene. Text only.   node author-scene14.cjs [scene14-proposed.json]
"use strict";
const A = require("./scene-lib.cjs").scene(14);
const { P, R, B, dupe, add, flag } = A;

const GLOSS = {};
const glossOffer = {};

const X = {
  dewch: R("come", "dewch", "the 'you' command form of scene 10's 'dod'"),
  steddwch: P("steddwch", "take a seat"),
  chydigMwy: P("chydig mwy", "a little more"),
};

const helloComeIn = () => B("Helô — dewch i mewn", "Hello, come in", [R("hello"), X.dewch, R("in")], ["hello, come", "hello, come in"]);
const whatCanIDo = () => B("Be fedra i neud i chi heddiw?", "What can I do for you today?",
  [R("what"), R("I can", "fedra i", "said 'fedra i' after 'be'"), R("do", "neud"), R("you", null, "here 'for you'"), R("today")],
  ["what can I", "what can I do", "what can I do for you", "what can I do for you today?"]);

// ---- SC14-F01-S01 ----
add("01", "SC14-F01-S01", "Helô — dewch i mewn, steddwch.", "Hello, come in, take a seat.",
  [helloComeIn(), B("steddwch", "take a seat", [X.steddwch], [])],
  ["2 builds at the comma, so 'Helô — dewch i mewn' in F03 is a revisit.", "'steddwch' is the spoken 'eisteddwch'; built as the pod has it."]);
add("02", "SC14-F01-S01", "Be fedra i neud i chi heddiw?", "What can I do for you today?", [whatCanIDo()],
  ["Scene 13's 19 word for word: a revisit."]);

// ---- SC14-F01-S03 ----
add("03", "SC14-F01-S03", "Mae tair wythnos yn dipyn o amser.", "Three weeks is a good while.",
  [B("Mae tair wythnos yn dipyn o amser", "Three weeks is a good while",
     [P("mae tair wythnos", "three weeks is"), P("yn dipyn o amser", "a good while", null, "contains its trigger: 'yn' softens tipyn")],
     ["three weeks is a good while"])],
  ["One build of 2."]);

add("04", "SC14-F01-S03", "Deudwch chydig mwy wrtha i — sut beth ydy'r peswch?", "Tell me a little more, what's the cough like?",
  [B("Deudwch chydig mwy wrtha i", "Tell me a little more",
     [P("deudwch", "tell", null, "scene 1's 'deudwch wrtha i' (tell me) with 'chydig mwy' in the middle"), X.chydigMwy, R("to me")],
     ["tell a little more", "tell me a little more"]),
   B("sut beth ydy'r peswch?", "what's the cough like?",
     [P("sut beth", "what kind of thing", null, "word for word 'how thing'"), R("is", "ydy", "said 'ydy'r' before 'y peswch'"), P("y peswch", "the cough")],
     ["what kind of thing is it", "what's the cough like?"])],
  ["2 builds at the dash.", "'tell me' (deudwch wrtha i) is split round 'chydig mwy', so 'deudwch' comes in as 'tell'.",
   "Pod English 'what does the cough feel like?'; the Welsh is 'what kind of thing is the cough?'."]);

add("05", "SC14-F01-S03", "Ydach chi'n codi rhywbeth?", "Are you bringing anything up?",
  [B("Ydach chi'n codi rhywbeth?", "Are you bringing anything up?",
     [P("ydach chi", "are you"), P("yn codi", "bringing up", null, "said 'chi'n codi'"), R("something")],
     ["are you bringing up", "are you bringing anything up?"])],
  ["'rhywbeth' is 'something'; in the question the English says 'anything'."]);

// ---- SC14-F01-S05 ----
add("06", "SC14-F01-S05", "Iawn, mae hynna'n rhoi darlun da i mi.", "Alright, that gives me a good picture.",
  [B("Iawn", "Alright", [P("iawn", "alright", null, "the same word as scene 1's 'very', at the start of a sentence")], []),
   B("mae hynna'n rhoi darlun da i mi", "that gives me a good picture",
     [R("that's", null, "here with 'yn rhoi': 'that gives'"), P("yn rhoi", "gives", null, "said 'hynna'n rhoi'"), P("darlun", "picture"), R("good"), R("for me")],
     ["that gives", "that gives a picture", "that gives a good picture", "that gives me a good picture"])],
  ["2 builds at the comma.", "Welsh says 'gives picture good to me', so the chain is authored English."]);

add("07", "SC14-F01-S05", "Gadwch i mi ofyn chydig mwy o gwestiynau, ac wedyn mi wna i'ch archwilio chi.", "Let me ask a few more questions, and then I'll examine you.",
  [B("Gadwch i mi ofyn chydig mwy o gwestiynau", "Let me ask a few more questions",
     [R("let me"), R("ask"), P("chydig mwy o", "a few more"), P("gwestiynau", "questions", "cwestiynau", "met as 'gwestiynau' after 'o'; introduced unmutated")],
     ["let me ask", "let me ask a few more", "let me ask a few more questions"]),
   B("ac wedyn mi wna i'ch archwilio chi", "and then I'll examine you",
     [R("and then"), R("I will", "mi wna i", "scene 1's 'y gwna i', said 'mi wna i' (as scene 6)"),
      P("eich archwilio chi", "examine you", null, "said 'i'ch archwilio chi'; Welsh wraps you round it")],
     ["and then I will", "and then I'll examine you"])],
  ["2 builds at the comma.", "'gadwch i mi' as scenes 5 and 6 (see the SC05-F02-S03 pod-text note)."]);

// ---- SC14-F02-S01 ----
add("08", "SC14-F02-S01", "Helô — steddwch.", "Hello, take a seat.",
  [B("Helô — steddwch", "Hello, take a seat", [R("hello"), X.steddwch], ["hello, take a seat"])], ["Every piece met in 1."]);
add("09", "SC14-F02-S01", "Be fedra i neud i chi heddiw?", "What can I do for you today?", [dupe(whatCanIDo(), "14.02a")], ["Word for word 2: a revisit."]);

// ---- SC14-F02-S03 ----
add("10", "SC14-F02-S03", "Dyna chi, mi wnes — a does 'na ddim byd i ddychryn amdano fo.", "That's right, I did, and there's nothing to be alarmed about.",
  [B("Dyna chi, mi wnes", "That's right, I did", [P("dyna chi", "that's right"), P("mi wnes", "I did")], ["that's right, I did"]),
   B("a does 'na ddim byd i ddychryn amdano fo", "and there's nothing to be alarmed about",
     [P("a does 'na ddim byd", "and there's nothing"), P("i ddychryn", "to be alarmed", null, "contains its trigger: 'i' softens dychryn"), P("amdano fo", "about it")],
     ["and there's nothing to be alarmed", "and there's nothing to be alarmed about"])],
  ["2 builds at the dash."]);

add("11", "SC14-F02-S03", "Mi awn ni drwy'r cwbl rŵan.", "We'll go through it all now.",
  [B("Mi awn ni drwy'r cwbl rŵan", "We'll go through it all now",
     [R("we'll go"), P("drwy", "through"), R("it all", null, "said 'drwy'r cwbl'"), R("now")],
     ["we'll go through", "we'll go through it all", "we'll go through it all now"])],
  ["'drwyddo fo' (scene 13) is 'through it'; plain 'drwy' is 'through'."]);

add("12", "SC14-F02-S03", "Sut dach chi wedi bod yn teimlo ynoch chi'ch hun?", "How have you been feeling in yourself?",
  [B("Sut dach chi wedi bod yn teimlo ynoch chi'ch hun?", "How have you been feeling in yourself?",
     [P("sut", "how"), R("you are", null, "with 'wedi bod': 'you have been'"), P("wedi bod", "been"), P("yn teimlo", "feeling"), P("ynoch chi'ch hun", "in yourself")],
     ["how have you", "how have you been", "how have you been feeling", "how have you been feeling in yourself?"])],
  ["One build of 5."]);
flag("pod-text", "SC14-F02-S04", "GP Patient's line (listened to, not built): 'Yna i fy hun?' looks like a typo for 'Yno' i fy hun?' (spoken 'in myself', answering the Doctor's 'ynoch chi'ch hun').");

// ---- SC14-F02-S05 ----
add("13", "SC14-F02-S05", "Gadwch i mi ofyn chydig mwy am y blinder yna, ac wedyn mi edrychwn ni ar y canlyniadau efo'n gilydd.",
  "Let me ask a little more about that tiredness, and then we'll look at the results together.",
  [B("Gadwch i mi ofyn chydig mwy am y blinder yna", "Let me ask a little more about that tiredness",
     [R("let me"), R("ask"), X.chydigMwy, R("about"), P("y blinder yna", "that tiredness")],
     ["let me ask", "let me ask a little more", "let me ask a little more about", "let me ask a little more about that tiredness"]),
   B("ac wedyn mi edrychwn ni ar y canlyniadau efo'n gilydd", "and then we'll look at the results together",
     [R("and then"), P("mi edrychwn ni ar", "we'll look at"), P("y canlyniadau", "the results"), P("efo'n gilydd", "together")],
     ["and then we'll look at", "and then we'll look at the results", "and then we'll look at the results together"])],
  ["2 builds at the comma.", "Pod English 'a bit more'; 'a little more' is 4's 'chydig mwy'."]);

// ---- SC14-F03-S01 ----
add("14", "SC14-F03-S01", "Helô — dewch i mewn.", "Hello, come in.", [dupe(helloComeIn(), "14.01a")], ["Word for word 1a: a revisit."]);
add("15", "SC14-F03-S01", "Be sy wedi dod â chi i mewn heddiw?", "What's brought you in today?",
  [B("Be sy wedi dod â chi i mewn heddiw?", "What's brought you in today?",
     [R("what"), R("has brought you"), R("in"), R("today")], ["what's brought you", "what's brought you in", "what's brought you in today?"])],
  ["Scene 13's 12 without 'felly': its own build, every piece met."]);

// ---- SC14-F03-S03 ----
add("16", "SC14-F03-S03", "Dach chi ddim yn gwastraffu fy amser i o gwbl — dyma'n union be dw i yma i'w neud.",
  "You're not wasting my time at all, this is exactly what I'm here to do.",
  [B("Dach chi ddim yn gwastraffu fy amser i o gwbl", "You're not wasting my time at all",
     [P("dach chi ddim", "you're not"), P("yn gwastraffu", "wasting"), P("fy amser i", "my time"), R("at all")],
     ["you're not wasting", "you're not wasting my time", "you're not wasting my time at all"]),
   B("dyma'n union be dw i yma i'w neud", "this is exactly what I'm here to do",
     [R("this is exactly"), R("what"), R("I am"), R("here"), R("to do", "i'w neud", "said 'i'w neud'")],
     ["this is exactly what", "this is exactly what I am", "this is exactly what I'm here", "this is exactly what I'm here to do"])],
  ["2 builds at the dash.", "Pod English 'what I'm here for'; the Welsh is 'what I'm here to do'."]);

add("17", "SC14-F03-S03", "Deudwch wrtha i am y boen.", "Tell me about the pain.",
  [B("Deudwch wrtha i am y boen", "Tell me about the pain", [R("tell me"), R("about"), P("y boen", "the pain")], ["tell me about", "tell me about the pain"])],
  []);

// ---- SC14-F03-S05 ----
add("18", "SC14-F03-S05", "Mi wnawn ni'r prif beth yn iawn heddiw, ac mi drefna i ddyddiad arall ar gyfer y gweddill — fel'na does 'na ddim byd yn cael ei ruthro.",
  "We'll do the main thing properly today, and I'll arrange another date for the rest, that way nothing gets rushed.",
  [B("Mi wnawn ni'r prif beth yn iawn heddiw", "We'll do the main thing properly today",
     [P("mi wnawn ni", "we'll do"), P("y prif beth", "the main thing", null, "said 'wnawn ni'r prif beth'"), P("yn iawn", "properly"), R("today")],
     ["we'll do the main thing", "we'll do the main thing properly", "we'll do the main thing properly today"]),
   B("ac mi drefna i ddyddiad arall", "and I'll arrange another date",
     [P("ac mi drefna i", "and I'll arrange"), P("ddyddiad", "date", "dyddiad", "met as 'ddyddiad' after 'drefna i'; introduced unmutated"), R("another")],
     ["and I'll arrange a date", "and I'll arrange another date"]),
   B("ar gyfer y gweddill", "for the rest", [P("ar gyfer y gweddill", "for the rest", null, "kept whole: 'for' alone is 'ers' (scene 1)")], []),
   B("fel'na does 'na ddim byd yn cael ei ruthro", "that way nothing gets rushed",
     [R("like that", null, "here 'that way'"), P("does 'na ddim byd", "there's nothing"), P("yn cael ei ruthro", "gets rushed")],
     ["that way, there's nothing", "that way nothing gets rushed"])],
  ["4 builds at the comma, before 'ar gyfer' and at the dash.", "Welsh says 'another date' as 'date another', so C2 is authored."]);

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
