#!/usr/bin/env node
// author-scene8.cjs: the hand-authored scene 8 proposal (North health pod, cym_n_for_eng, pod "health"): lunch.
// Built with scene-lib.cjs on scenes 1..7 (whatever is present). Only Nyrs Rhys's 9 lines are practised; Gwen's 9 are
// listened to. Text only.   node author-scene8.cjs [scene8-proposed.json]
"use strict";
const A = require("./scene-lib.cjs").scene(8);
const { P, R, B, add, flag } = A;

const GLOSS = {
  "or|'ta": ["when you're offering a choice", "'ta was met as 'then' (scene 2); here it is the 'or' of a choice between two things"],
};
const glossOffer = {};

const X = {
  wouldYou: P("fasach chi", "would you"),
  like: P("yn licio", "like", null, "said 'chi'n licio' (vowel + yn contracts), as scene 1's 'yn dallt' = 'understand'"),
  forLunch: P("i ginio", "for lunch", null, "contains its trigger: 'i' softens cinio"),
  theChicken: P("y cyw iâr", "the chicken"),
  or: P("'ta", "or", null, "said ''ta'r cawl'"),
  theSoup: P("y cawl", "the soup"),
  chickenItIs: P("cyw iâr amdani", "chicken it is"),
  thatIts: P("ei fod o", "that it's"),
};
const lunchQ = () => [
  B("Be fasach chi'n licio i ginio", "What would you like for lunch", [R("what"), X.wouldYou, X.like, X.forLunch],
    ["what would you", "what would you like", "what would you like for lunch"]),
  B("y cyw iâr 'ta'r cawl?", "the chicken or the soup?", [X.theChicken, X.or, X.theSoup], ["the chicken or", "the chicken or the soup?"]),
];
const lunchNotes = ["2 builds at the dash.",
  "'would you like' as one piece is scene 2's 'liciech chi'; this longer 'fasach chi'n licio' is taught as 'would you' + 'like' so no piece shares its English. The chain 'what would you like' can be answered either way, and both are right.",
  "''ta' is on the gloss list at the top: met as 'then' in scene 2, here it is 'or'."];

// ---- F01 --------------------------------------------------------------------------------------------------------
add("01", "SC08-F01-S01", "Be fasach chi'n licio i ginio — y cyw iâr 'ta'r cawl?", "What would you like for lunch, the chicken or the soup?",
  lunchQ(), lunchNotes);

add("02", "SC08-F01-S01", "A triwch yfed chydig mwy o ddŵr i mi, os fedrwch chi.", "And try to drink a bit more water for me, if you can.",
  [B("A triwch yfed chydig mwy o ddŵr i mi", "And try to drink a bit more water for me",
     [P("a triwch", "and try"), P("yfed", "drink"), P("chydig mwy o", "a bit more"), R("water", "ddŵr", "said 'ddŵr' after 'o'"), R("for me")],
     ["and try to drink", "and try to drink a bit more", "and try to drink a bit more water", "and try to drink a bit more water for me"]),
   B("os fedrwch chi", "if you can", [R("if"), R("can you")], ["if you can"])],
  ["2 builds at the comma.", "'a triwch' kept whole as 'and try', like scene 2's 'a be' and 'a chithau'. The pod says 'a triwch' without the aspirate (spoken); built as it is.",
   "'os fedrwch chi' is two scene 1 pieces; the chain says 'if you can'."]);

add("03", "SC08-F01-S03", "Cyw iâr amdani.", "Chicken it is.",
  [B("Cyw iâr amdani", "Chicken it is", [X.chickenItIs], [])],
  ["Kept whole: 'amdani' alone would need the intro 'The Welsh for go for it is amdani'."]);

add("04", "SC08-F01-S03", "A wna i roi'ch enw chi i lawr am y sbwnj a'r cwstard?", "And shall I put your name down for the sponge and custard?",
  [B("A wna i roi'ch enw chi i lawr", "And shall I put your name down",
     [P("a wna i", "and shall I"), P("roi", "put", "rhoi", "met as 'roi' after 'wna i'; introduced unmutated as 'rhoi'"),
      P("eich enw chi", "your name", null, "said 'roi'ch enw chi'; kept whole because scene 2's 'name' is plain 'enw'"), P("i lawr", "down")],
     ["and shall I put", "and shall I put your name", "and shall I put your name down"]),
   B("am y sbwnj a'r cwstard?", "for the sponge and custard?", [P("am y sbwnj", "for the sponge"), P("a'r cwstard", "and custard")],
     ["for the sponge and custard?"])],
  ["2 builds, split before 'am'.", "'am y sbwnj' kept whole as 'for the sponge': 'am' alone is 'about' (scene 7) and 'for' is scene 1's 'ers'."]);

add("05", "SC08-F01-S03", "Dach chi'n edrych fel dynes bwdin i mi.", "You look like a pudding woman to me.",
  [B("Dach chi'n edrych fel dynes bwdin i mi", "You look like a pudding woman to me",
     [R("you are"), P("yn edrych fel", "look like", null, "said 'chi'n edrych fel'"), P("dynes bwdin", "a pudding woman", null, "contains its trigger: the feminine 'dynes' softens pwdin"), R("for me")],
     ["you look like", "you look like a pudding woman", "you look like a pudding woman to me"])],
  ["'i mi' is scene 1's 'for me'; the chain says the natural 'to me'.", "'yn edrych fel' kept whole: 'look' alone is scene 2's 'ylwch'."]);
flag("pod-text", "SC08-F01-S03", "English side still says 'You look like a pudding man to me' (old cast); the Welsh is right for Gwen ('dynes bwdin'). Proposed English: 'You look like a pudding woman to me.'");

add("06", "SC08-F01-S05", "Da iawn.", "Very good.",
  [B("Da iawn", "Very good", [R("good"), R("very")], ["very good"])],
  ["Scene 1's s06 word for word: a revisit."]);

add("07", "SC08-F01-S05", "Mi adawa i'r jwg dŵr 'ma yn fan'ma — gawn ni weld fedrwch chi ei orffen o cyn i mi ddod yn ôl.",
  "I'll leave this water jug right here, we'll see if you can finish it before I come back.",
  [B("Mi adawa i'r jwg dŵr 'ma yn fan'ma", "I'll leave this water jug right here",
     [P("mi adawa i", "I'll leave", null, "contains its trigger: 'mi' softens gadawa"), P("y jwg dŵr 'ma", "this water jug", null, "said 'i'r jwg'; kept whole (Welsh says 'the water jug here')"), P("yn fan'ma", "right here", null, "'here' alone is scene 1's 'yma'")],
     ["I'll leave this water jug", "I'll leave this water jug right here"]),
   B("gawn ni weld fedrwch chi ei orffen o", "we'll see if you can finish it",
     [P("gawn ni weld", "we'll see"), R("can you"), P("ei orffen o", "finish it", null, "contains its trigger: 'ei' (his/its) softens gorffen")],
     ["we'll see if you can", "we'll see if you can finish it"]),
   B("cyn i mi ddod yn ôl", "before I come back",
     [P("cyn i mi", "before I"), P("ddod yn ôl", "come back", "dod yn ôl", "met as 'ddod' after 'cyn i mi'; introduced unmutated as 'dod yn ôl'")],
     ["before I come back"])],
  ["3 builds: at the dash and before 'cyn'.", "'gawn ni weld' kept whole as 'we'll see' (the idiom).", "Welsh has no 'if' after 'gawn ni weld'; the chain adds it."]);

// ---- F02 --------------------------------------------------------------------------------------------------------
add("08", "SC08-F02-S01", "Be fasach chi'n licio i ginio — y cyw iâr 'ta'r cawl?", "What would you like for lunch, the chicken or the soup?",
  lunchQ(), ["8.01 word for word: both builds are revisits."]);

add("09", "SC08-F02-S03", "Gadwch i mi tsiecio'r cerdyn...", "Let me check the card...",
  [B("Gadwch i mi tsiecio'r cerdyn", "Let me check the card",
     [P("gadwch i mi", "let me"), R("check"), P("y cerdyn", "the card", null, "said 'tsiecio'r cerdyn'")],
     ["let me check", "let me check the card"])],
  ["Built as the pod has it ('Gadwch'); see the pod-text flag."]);
flag("pod-text", "SC08-F02-S03", "'Gadwch i mi' looks like the clipped form; scene 1 taught 'gadewch i ni'. Proposed: 'Gadewch i mi tsiecio'r cerdyn...'. If you change it, the 8.09 piece becomes 'gadewch i mi' (let me).");

add("10", "SC08-F02-S03", "Mae 'na hufen yn y cawl, felly mi gadwn ni draw.", "There's cream in the soup, so we'll steer clear.",
  [B("Mae 'na hufen yn y cawl", "There's cream in the soup", [R("there's"), P("hufen", "cream"), P("yn y cawl", "in the soup")],
     ["there's cream", "there's cream in the soup"]),
   B("felly mi gadwn ni draw", "so we'll steer clear", [R("so"), P("mi gadwn ni draw", "we'll steer clear", null, "kept whole: 'cadw draw' is the idiom; contains its trigger ('mi' softens cadwn)")],
     ["so we'll steer clear"])],
  ["2 builds at the comma.", "'yn y cawl' kept whole as 'in the soup', so plain 'in' stays unclaimed."]);

add("11", "SC08-F02-S03", "Mae'r cyw iâr yn saff.", "The chicken's safe.",
  [B("Mae'r cyw iâr yn saff", "The chicken's safe", [P("mae'r cyw iâr", "the chicken is"), P("yn saff", "safe")], ["the chicken's safe"])],
  ["'mae'r cyw iâr' as one piece, like scene 1's 'mae'r bobl' (the people are)."]);

add("12", "SC08-F02-S03", "Ac mi ddeuda i wrth y gegin am y llefrith, fel ei fod o ar eich prydau chi i gyd o hyn ymlaen.",
  "And I'll tell the kitchen about the milk, so that it's on all your meals from now on.",
  [B("Ac mi ddeuda i wrth y gegin am y llefrith", "And I'll tell the kitchen about the milk",
     [R("and I'll say"), P("wrth y gegin", "to the kitchen", null, "contains its trigger: 'y' softens the feminine cegin"), R("about"), P("y llefrith", "the milk")],
     ["and I'll tell the kitchen", "and I'll tell the kitchen about", "and I'll tell the kitchen about the milk"]),
   B("fel ei fod o ar eich prydau chi i gyd", "so that it's on all your meals",
     [P("fel", "so that"), X.thatIts, R("on"), R("your"), P("prydau chi", "meals", null, "the chi goes with eich, as scene 2's 'manylion chi'"), P("i gyd", "all")],
     ["so that it's", "so that it's on", "so that it's on your", "so that it's on your meals", "so that it's on all your meals"]),
   B("o hyn ymlaen", "from now on", [P("o hyn ymlaen", "from now on")], [])],
  ["3 builds: at the comma and before 'o hyn ymlaen'.", "'ac mi ddeuda i' is scene 1's 'and I'll say'; the chain says 'tell the kitchen', as scene 2's date-of-birth build did.",
   "'fel' is 'so that' ('so' is scene 1's 'felly')."]);

add("13", "SC08-F02-S05", "Ddim tra bydda i yma.", "Not while I'm here.",
  [B("Ddim tra bydda i yma", "Not while I'm here", [R("not", "ddim", "said 'ddim' here; scene 1's 'dim'"), P("tra bydda i", "while I'm"), R("here")],
     ["not while I'm", "not while I'm here"])],
  ["English 'not while I'm here' (pod 'not on my watch'), which is what the Welsh says."]);

add("14", "SC08-F02-S05", "Cyw iâr amdani — ac mi wna i'n siŵr ei fod o wedi'i nodi'n iawn.", "Chicken it is, and I'll make sure it's been noted properly.",
  [B("Cyw iâr amdani", "Chicken it is", [X.chickenItIs], []),
   B("ac mi wna i'n siŵr ei fod o wedi'i nodi'n iawn", "and I'll make sure it's been noted properly",
     [P("ac mi wna i'n siŵr", "and I'll make sure"), X.thatIts, P("wedi'i nodi", "been noted"), P("yn iawn", "properly")],
     ["and I'll make sure that it's", "and I'll make sure it's been noted", "and I'll make sure it's been noted properly"])],
  ["2 builds at the dash. The first is 8.03 word for word: a revisit.", "'ac mi wna i'n siŵr' kept whole: 'mi wna i' alone would sit beside scene 1's 'I will' (y gwna i).",
   "'yn iawn' is 'properly' here; scene 1's 'very' is plain 'iawn'."]);

// ---- F03 --------------------------------------------------------------------------------------------------------
add("15", "SC08-F03-S01", "Be fasach chi'n licio i ginio — y cyw iâr 'ta'r cawl?", "What would you like for lunch, the chicken or the soup?",
  lunchQ(), ["8.01 word for word: both builds are revisits."]);

add("16", "SC08-F03-S03", "Mae'n ddrwg gen i glywed.", "I'm sorry to hear that.",
  [B("Mae'n ddrwg gen i glywed", "I'm sorry to hear that",
     [P("mae'n ddrwg gen i", "I'm sorry"), P("glywed", "hear", "clywed", "met as 'glywed' after 'gen i'; introduced unmutated as 'clywed'")],
     ["I'm sorry to hear that"])],
  ["'to hear' is scene 1's 'i'w glywed', so this 'clywed' is taught as plain 'hear'."]);

add("17", "SC08-F03-S03", "Pryd ddechreuodd y salwch?", "When did the sickness start?",
  [B("Pryd ddechreuodd y salwch?", "When did the sickness start?",
     [P("pryd", "when"), P("ddechreuodd", "started", "dechreuodd", "met as 'ddechreuodd' after 'pryd'; introduced unmutated as 'dechreuodd'"), P("y salwch", "the sickness")],
     ["when did it start", "when did the sickness start?"])],
  ["Welsh says 'when started the sickness', so the chain English is authored."]);

add("18", "SC08-F03-S03", "Mi fedra i nôl rhywbeth i chi at hynny, ac ella y triwn ni chydig o dost sych.", "I can fetch you something for that, and maybe we'll try a little dry toast.",
  [B("Mi fedra i nôl rhywbeth i chi at hynny", "I can fetch you something for that",
     [R("I can"), P("nôl", "fetch"), R("something"), R("you"), P("at hynny", "for that")],
     ["I can fetch", "I can fetch something", "I can fetch you something", "I can fetch you something for that"]),
   B("ac ella y triwn ni chydig o dost sych", "and maybe we'll try a little dry toast",
     [P("ac ella", "and maybe"), P("y triwn ni", "we'll try"), R("a little"), P("dost", "toast", "tost", "met as 'dost' after 'chydig o'; introduced unmutated as 'tost'"), P("sych", "dry")],
     ["and maybe we'll try", "and maybe we'll try a little", "and maybe we'll try a little toast", "and maybe we'll try a little dry toast"])],
  ["2 builds at the comma.", "'i chi' is scene 1's 'you' (with your own intro); 'nôl' is 'fetch'.",
   "'a little' (chydig o) is scene 7's. 'y triwn ni' is shaped like scene 1's 'y gwna i' after 'ella'."]);

add("19", "SC08-F03-S05", "Mi wna i sortio'r stwff gwrth-salwch gynta, wedyn y tost.", "I'll sort the anti-sickness stuff first, after that the toast.",
  [B("Mi wna i sortio'r stwff gwrth-salwch gynta", "I'll sort the anti-sickness stuff first",
     [P("mi wna i sortio", "I'll sort"), P("y stwff", "the stuff", null, "said 'sortio'r stwff'"), P("gwrth-salwch", "anti-sickness"), R("first", "gynta")],
     ["I'll sort the stuff", "I'll sort the anti-sickness stuff", "I'll sort the anti-sickness stuff first"]),
   B("wedyn y tost", "after that, the toast", [P("wedyn", "after that"), P("y tost", "the toast")], ["after that, the toast"])],
  ["2 builds at the comma.", "'mi wna i sortio' kept whole as 'I'll sort' (see 8.14 on 'mi wna i').",
   "English 'after that' for 'wedyn' (pod 'then'): 'then' is scene 2's ''ta'."]);

add("20", "SC08-F03-S05", "Ac mi ro i wybod i'r doctor, jesd fel ei fod o'n gwybod.", "And I'll let the doctor know, just so they know.",
  [B("Ac mi ro i wybod i'r doctor", "And I'll let the doctor know",
     [P("ac mi ro i wybod", "and I'll let them know"), P("i'r doctor", "to the doctor")], ["and I'll let the doctor know"]),
   B("jesd fel ei fod o'n gwybod", "just so they know",
     [P("jesd", "just"), P("fel ei fod o'n gwybod", "so they know", null, "kept whole; see the pod-text flag")], ["just so they know"])],
  ["2 builds at the comma.", "The pod says 'jyst'; the build says 'jesd' (your ruling), as scene 2 did.",
   "'ac mi ro i wybod' is like scene 1's 'rhowch wybod i mi' (let me know): Welsh leaves 'them' out, so the piece's English says it."]);
flag("pod-text", "SC08-F03-S05", "'fel ei fod o'n gwybod' makes the doctor a man (English 'so they're aware'). If this is the female Doctor of scenes 13-23: 'fel ei bod hi'n gwybod'. The build keeps that bit as one piece, 'so they know', so either way only that piece changes.");

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
