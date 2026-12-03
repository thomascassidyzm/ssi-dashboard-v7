#!/usr/bin/env node
// author-scene5.cjs: the hand-authored scene 5 proposal (North health pod, cym_n_for_eng, pod "health"): pain. Nyrs Rhys's
// 9 lines practised (Gwen's 9 listened to). Shaped like author-scene2.cjs, built with scene-lib.cjs on every earlier scene.
// Text only.   node author-scene5.cjs [scene5-proposed.json]
"use strict";
const A = require("./scene-lib.cjs").scene(5);
const { P, R, B, dupe, add, flag } = A;

// Few glosses: none needed here (every new piece reads clearly from its plain intro).
const GLOSS = {};
const glossOffer = {};

// shared scene 5 pieces (one object per piece, reused)
const X = {
  sutMae: P("sut mae", "how's"),
  poen: P("poen chi", "pain", "poen", "the chi at the end goes with eich, so it isn't said in English (as 'manylion chi')"),
  arRaddfa: P("ar raddfa", "on a scale", null, "contains its trigger: 'ar' softens graddfa to raddfa"),
  oDdim: P("o ddim", "of nought", null, "contains its trigger: 'o' softens dim to ddim"),
  iDdeg: P("i ddeg", "to ten", null, "contains its trigger: 'i' softens deg to ddeg"),
  aDeg: P("a deg", "and ten"),
  gwaetha: P("y gwaetha", "the worst"),
  ddychmygu: P("ddychmygu", "imagine", "dychmygu", "met as 'ddychmygu' after 'fedrwch chi'; introduced unmutated as 'dychmygu'"),
  fasachChi: P("fasach chi", "would you"),
  ynLicio: P("yn licio", "like", null, "said 'chi'n licio' after 'fasach chi' (vowel + yn contracts)"),
  atYBoen: P("at y boen", "for the pain", null, "contains its trigger: 'y' softens poen to boen (poen is feminine)"),
  miFyddaI: P("mi fydda i", "I'll be"),
  ynOl: P("yn ôl", "back", null, "said 'i'n ôl' after 'mi fydda i' (vowel + yn contracts)"),
  ynWaeth: P("yn waeth", "worse", null, "contains its trigger: 'yn' softens gwaeth to waeth"),
  ydyHi: P("ydy hi", "is it", null, "'hi' is the pain (poen is feminine), so 'it' here is 'hi'"),
  gadwchIMi: P("gadwch i mi", "let me"),
};

// ---- SC05-F01-S01 ----
const howPain = () => B("Sut mae'ch poen chi ar y funud?", "How's your pain at the moment?",
  [X.sutMae, R("your", null, "said 'mae'ch' (vowel + eich contracts)"), X.poen, R("at the moment")],
  ["how's your", "how's your pain", "how's your pain at the moment?"]);
const worstB = () => B("a deg ydy'r gwaetha fedrwch chi ddychmygu?", "and ten is the worst you can imagine?",
  [X.aDeg, R("is", "ydy", "said 'ydy'r' before 'y gwaetha'"), X.gwaetha,
   R("can you", null, "the same words as scene 1's 'can you'; here 'you can' after 'the worst'"), X.ddychmygu],
  ["and ten is", "and ten is the worst", "and ten is the worst you can", "and ten is the worst you can imagine?"]);
const likeSomething = () => B("Fasach chi'n licio rhywbeth at y boen?", "Would you like something for the pain?",
  [X.fasachChi, X.ynLicio, R("something"), X.atYBoen],
  ["would you like", "would you like something", "would you like something for the pain?"]);

add("01", "SC05-F01-S01", "Sut mae'ch poen chi ar y funud?", "How's your pain at the moment?", [howPain()],
  ["'sut mae' (how's) is cut off from 'eich poen chi' so 'your' and 'at the moment' are revisits."]);

add("02", "SC05-F01-S01", "Ar raddfa o ddim i ddeg — a deg ydy'r gwaetha fedrwch chi ddychmygu?", "On a scale of nought to ten, and ten is the worst you can imagine?",
  [B("Ar raddfa o ddim i ddeg", "On a scale of nought to ten", [X.arRaddfa, X.oDdim, X.iDdeg], ["on a scale of nought", "on a scale of nought to ten"]),
   worstB()],
  ["2 builds at the dash.", "Build English 'and ten is the worst you can imagine' (pod 'with ten the worst'), which is what the Welsh says.",
   "'fedrwch chi' is scene 1's 'can you' met again; it is the same two words, here meaning 'you can'. No new intro."]);

add("03", "SC05-F01-S01", "Fasach chi'n licio rhywbeth at y boen?", "Would you like something for the pain?", [likeSomething()],
  ["'would you like' as one piece is already 'liciech chi' (scene 2), so this is cut as 'fasach chi' (would you) + 'yn licio' (like). The build English 'would you like …' is then the same words as scene 2's; both Welsh forms are right.",
   "Build English 'for the pain' (pod 'for it'), which is what the Welsh says."]);

// ---- SC05-F01-S03 ----
add("04", "SC05-F01-S03", "Mae saith yn ormod i'w ddiodde.", "A seven is too much to put up with.",
  [B("Mae saith yn ormod i'w ddiodde", "A seven is too much to put up with",
     [P("mae saith", "a seven is"), P("yn ormod", "too much", null, "contains its trigger: 'yn' softens gormod to ormod"),
      P("i'w ddiodde", "to put up with", null, "contains its trigger: i'w (its) softens diodde, like scene 1's 'i'w glywed'")],
     ["a seven is too much", "a seven is too much to put up with"])],
  []);

add("05", "SC05-F01-S03", "Mi fedra i nôl rhywbeth i chi rŵan — mae hi'n amser iddo fo, felly mi gewch chi.", "I can fetch you something now, it's time for it, so you're allowed.",
  [B("Mi fedra i nôl rhywbeth i chi rŵan", "I can fetch you something now",
     [R("I can"), P("nôl", "fetch"), R("something"), R("you", null, "Welsh says 'something for you'"), R("now")],
     ["I can fetch", "I can fetch something", "I can fetch you something", "I can fetch you something now"]),
   B("mae hi'n amser iddo fo, felly mi gewch chi", "it's time for it, so you're allowed",
     [P("mae hi'n amser", "it's time", null, "'it's' alone is already 'mae o' (scene 2); this 'hi' is the time, so it stays with 'amser'"),
      P("iddo fo", "for it"), R("so"), P("mi gewch chi", "you're allowed")],
     ["it's time for it", "it's time for it, so", "it's time for it, so you're allowed"])],
  ["2 builds at the dash.", "'nôl' is 'fetch' ('get' would be heard as 'cael').",
   "Build English 'it's time for it' (pod 'it's due') says what the Welsh says."]);

// ---- SC05-F01-S05 ----
add("06", "SC05-F01-S05", "Mi fydda i'n ôl mewn pum munud efo rhywbeth.", "I'll be back in five minutes with something.",
  [B("Mi fydda i'n ôl mewn pum munud efo rhywbeth", "I'll be back in five minutes with something",
     [X.miFyddaI, X.ynOl, P("mewn pum munud", "in five minutes"), R("with"), R("something")],
     ["I'll be back", "I'll be back in five minutes", "I'll be back in five minutes with", "I'll be back in five minutes with something"])],
  ["'mewn pum munud' kept whole: 'mewn' (in a) on its own would need explaining beside scene 1's 'yn'."]);

add("07", "SC05-F01-S05", "Ac os eith hi'n waeth cyn hynny, pwyswch y gloch yn syth.", "And if it gets worse before then, press the bell straight away.",
  [B("Ac os eith hi'n waeth cyn hynny", "And if it gets worse before then",
     [R("and if"), P("eith hi", "it gets", null, "Welsh says 'it goes worse'; 'hi' is the pain"), X.ynWaeth, P("cyn hynny", "before then")],
     ["and if it gets", "and if it gets worse", "and if it gets worse before then"]),
   B("pwyswch y gloch yn syth", "press the bell straight away",
     [P("pwyswch", "press"), P("y gloch", "the bell", null, "contains its trigger: 'y' softens cloch (feminine)"), P("yn syth", "straight away")],
     ["press the bell", "press the bell straight away"])],
  ["2 builds at the comma."]);

// ---- SC05-F02-S01 ----
add("08", "SC05-F02-S01", "Sut mae'ch poen chi rŵan?", "How's your pain now?",
  [B("Sut mae'ch poen chi rŵan?", "How's your pain now?",
     [X.sutMae, R("your", null, "said 'mae'ch'"), X.poen, R("now")], ["how's your", "how's your pain", "how's your pain now?"])],
  []);

add("09", "SC05-F02-S01", "Dim i ddeg — a deg ydy'r gwaetha fedrwch chi ddychmygu?", "Nought to ten, and ten is the worst you can imagine?",
  [B("Dim i ddeg", "Nought to ten", [P("dim", "nought", null, "the same word as scene 1's 'not'; here the number"), X.iDdeg], ["nought to ten"]),
   dupe(worstB(), "5.02b")],
  ["9b is word for word 2b: a revisit, not a rebuild.", "'dim' (nought) is the same word as scene 1's 'dim' (not); it gets its own intro as 'nought'."]);

// ---- SC05-F02-S03 ----
add("10", "SC05-F02-S03", "Dim problem — gadwch i mi ofyn mewn ffordd arall.", "No problem, let me ask another way.",
  [B("Dim problem", "No problem", [P("dim problem", "no problem")], []),
   B("gadwch i mi ofyn mewn ffordd arall", "let me ask another way",
     [X.gadwchIMi, R("ask"), P("mewn ffordd", "in a way"), R("another")],
     ["let me ask", "let me ask in a way", "let me ask another way"])],
  ["2 builds at the dash.", "Welsh puts 'arall' after 'ffordd', so C3 is 'in a way' and C4 'another way' (as 'clustog arall').",
   "'gadwch i mi' is built as the pod says it (see the pod-text note)."]);
flag("pod-text", "SC05-F02-S03", "'gadwch i mi' (spoken North for 'gadewch'); scene 1 taught 'gadewch i ni'. Built as the pod has it. If you'd rather it matched scene 1, the text would be 'gadewch i mi ofyn …' (a re-record). Same in SC06-F01-S03.");

add("11", "SC05-F02-S03", "Ydy hi'n eich stopio chi rhag symud, neu gysgu?", "Is it stopping you from moving, or sleeping?",
  [B("Ydy hi'n eich stopio chi rhag symud, neu gysgu?", "Is it stopping you from moving, or sleeping?",
     [X.ydyHi, P("yn eich stopio chi", "stopping you", null, "Welsh wraps you round it, eich before and chi after"),
      P("rhag symud", "from moving"), P("neu gysgu", "or sleeping", null, "contains its trigger: 'neu' softens cysgu to gysgu")],
     ["is it stopping you", "is it stopping you from moving", "is it stopping you from moving, or sleeping?"])],
  ["One build of 4. 'rhag symud' kept whole: 'rhag' (from, as in keeping from) would need a gloss beside 'o' (from)."]);

add("12", "SC05-F02-S03", "Ydy hi'n waeth na bore 'ma?", "Is it worse than this morning?",
  [B("Ydy hi'n waeth na bore 'ma?", "Is it worse than this morning?",
     [X.ydyHi, X.ynWaeth, P("na", "than"), R("this morning")], ["is it worse", "is it worse than", "is it worse than this morning?"])],
  ["'na' (than) on its own: scene 1 met it only inside 'na fi' and 'nag un'."]);

// ---- SC05-F02-S05 ----
add("13", "SC05-F02-S05", "Dewch i ni gael y gorau arni hi 'ta.", "Let's get the better of it, then.",
  [B("Dewch i ni gael y gorau arni hi 'ta", "Let's get the better of it, then",
     [R("let's have"), P("y gorau arni hi", "the better of it", null, "'cael y gorau ar' is 'get the better of'; 'hi' is the pain"), R("then")],
     ["let's get the better of it", "let's get the better of it, then"])],
  ["'dewch i ni gael' is scene 1's 'let's have' met again; chain English says 'let's get' because that is the English idiom. Pod English 'let's get on top of it'.",
   "'y gorau arni hi' kept whole: cut up, 'arni hi' (on her) would need explaining."]);

add("14", "SC05-F02-S05", "Mi ddo i â rhywbeth i chi rŵan, ac mi gadwn ni o'n rheolaidd fel nad ydy hi'n cronni eto.", "I'll bring you something now, and we'll keep it regular so it doesn't build up again.",
  [B("Mi ddo i â rhywbeth i chi rŵan", "I'll bring you something now",
     [P("mi ddo i â", "I'll bring", null, "'dod â' (come with) is 'bring'"), R("something"), R("you"), R("now")],
     ["I'll bring something", "I'll bring you something", "I'll bring you something now"]),
   B("ac mi gadwn ni o'n rheolaidd", "and we'll keep it regular",
     [P("ac mi gadwn ni", "and we'll keep", null, "like scene 1's 'ac mi esbonia i'"), P("o", "it"), P("yn rheolaidd", "regular", null, "said 'o'n rheolaidd' (vowel + yn contracts)")],
     ["and we'll keep it", "and we'll keep it regular"]),
   B("fel nad ydy hi'n cronni eto", "so it doesn't build up again",
     [P("fel nad ydy hi", "so it doesn't"), P("yn cronni", "build up", null, "said 'hi'n cronni'"), P("eto", "again")],
     ["so it doesn't build up", "so it doesn't build up again"])],
  ["3 builds: at the comma and before 'fel nad'. One build would be 10 pieces.",
   "'o' (it) gets its own intro: in 'ac mi gadwn ni o'n rheolaidd' it is the pain relief."]);

// ---- SC05-F03-S01 (repeats F01) ----
add("15", "SC05-F03-S01", "Sut mae'ch poen chi ar y funud?", "How's your pain at the moment?", [dupe(howPain(), "5.01a")],
  ["Word for word 1: a revisit, not a rebuild."]);
add("16", "SC05-F03-S01", "Fasach chi'n licio rhywbeth at y boen?", "Would you like something for the pain?", [dupe(likeSomething(), "5.03a")],
  ["Word for word 3: a revisit, not a rebuild."]);

// ---- SC05-F03-S03 ----
add("17", "SC05-F03-S03", "Mae hynna'n ddefnyddiol iawn i'w wybod.", "That's very useful to know.",
  [B("Mae hynna'n ddefnyddiol iawn i'w wybod", "That's very useful to know",
     [R("that's"), P("yn ddefnyddiol", "useful", null, "contains its trigger: 'yn' softens defnyddiol"), R("very"),
      P("i'w wybod", "to know", null, "contains its trigger: i'w (its) softens gwybod")],
     ["that's useful", "that's very useful", "that's very useful to know"])],
  ["Same shape as scene 1's 'Mae hynna'n hyfryd i'w glywed'. Pod English 'really useful'; 'iawn' is 'very' (scene 1)."]);

add("18", "SC05-F03-S03", "Mae 'na rai gwahanol y medrwn ni eu trio — mi siarada i efo'r doctor am rywbeth mwynach ar eich stumog chi.", "There are different ones we can try, I'll speak to the doctor about something gentler on your stomach.",
  [B("Mae 'na rai gwahanol y medrwn ni eu trio", "There are different ones we can try",
     [R("there's", null, "here 'there are'"), P("rai gwahanol", "different ones", "rhai gwahanol", "met as 'rai' after 'mae 'na'; introduced unmutated as 'rhai gwahanol'"),
      P("y medrwn ni", "we can"), P("eu trio", "try", null, "'eu' (them) before trio isn't said in English")],
     ["there are different ones", "there are different ones we can", "there are different ones we can try"]),
   B("mi siarada i efo'r doctor", "I'll speak to the doctor",
     [P("mi siarada i", "I'll speak"), P("efo'r doctor", "with the doctor", null, "like scene 1's 'efo'r tywydd'")], ["I'll speak to the doctor"]),
   B("am rywbeth mwynach ar eich stumog chi", "about something gentler on your stomach",
     [P("am", "about"), R("something", "rywbeth", "met as 'rywbeth' after 'am'"), P("mwynach", "gentler"), R("on"), R("your"), P("stumog chi", "stomach", null, "chi goes with eich, not said in English")],
     ["about something", "about something gentler", "about something gentler on", "about something gentler on your", "about something gentler on your stomach"])],
  ["3 builds: at the dash, and before 'am' (one build would be 8 pieces).",
   "'am' is 'about' here; scene 1 met it inside 'am help' (for help). 'about' is free: scene 2 used 'around' for 'o gwmpas'.",
   "'efo'r doctor' is 'with the doctor'; the chain says 'speak to the doctor' as natural English."]);

// ---- SC05-F03-S05 ----
add("19", "SC05-F03-S05", "Dydy o'n ddim ffys o gwbl — dyma'n union be dan ni yma i'w neud.", "It's no fuss at all, this is exactly what we're here to do.",
  [B("Dydy o'n ddim ffys o gwbl", "It's no fuss at all",
     [P("dydy o'n ddim", "it's nothing"), P("ffys", "fuss"), R("at all")], ["it's no fuss", "it's no fuss at all"]),
   B("dyma'n union be dan ni yma i'w neud", "this is exactly what we're here to do",
     [P("dyma'n union", "this is exactly", null, "kept whole so 'dyma' on its own stays free for scene 6's 'here are'"), R("what"), P("dan ni", "we are"), R("here"),
      R("to do", "i'w neud", "said 'i'w neud', the shorter spoken form of scene 2's 'i'w gneud'")],
     ["this is exactly what", "this is exactly what we are", "this is exactly what we're here", "this is exactly what we're here to do"])],
  ["2 builds at the dash.", "Build English 'what we're here to do' (pod 'what we're here for'), which is what the Welsh says."]);

add("20", "SC05-F03-S05", "Mi fydda i'n ôl toc.", "I'll be back shortly.",
  [B("Mi fydda i'n ôl toc", "I'll be back shortly", [X.miFyddaI, X.ynOl, P("toc", "shortly")], ["I'll be back", "I'll be back shortly"])],
  []);

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
