#!/usr/bin/env node
// author-scene3.cjs: the hand-authored scene 3 proposal (North health pod, cym_n_for_eng, pod "health"): Nyrs Rhys settles
// Gwen Hughes onto the ward (call bell, bathroom, belongings, visiting, the night). Only Nyrs Rhys's 9 lines are practised;
// Gwen's 9 are listened to. Built ON scenes 1 and 2 through scene-lib.cjs (revisits, cumulative ZUT, no repeat intros).
// Text only.   node author-scene3.cjs [scene3-proposed.json]
"use strict";
const A = require("./scene-lib.cjs").scene(3);
const { P, R, B, dupe, add, flag } = A;

// The few intros where the plain form might leave the meaning unclear. [proposed gloss or null, why]; null = borderline,
// the default stays plain and the gloss is only offered. Aran words these himself.
const GLOSS = {
  "you will|y byddwch chi": [null, "borderline: the 'y' is there because it follows 'rhag ofn' (in case), as scene 1's 'ella y gwna i'. Left plain; gloss offered"],
  "you tell|deudwch chi": [null, "borderline: 'you tell' as in telling someone to tell you, with the 'chi' said for emphasis. Left plain; gloss offered"],
};
const glossOffer = {
  "you will|y byddwch chi": "after 'in case' or 'maybe', with a y in front",
  "you tell|deudwch chi": "as in 'you tell us', asking someone to",
};

// scene 3 pieces met more than once (one object each, so one Welsh per English)
const X = {
  dyma: P("dyma", "here's"),
  clochAlw: P("cloch alw chi", "call bell", null, "contains its trigger: cloch is a she-word, so galw softens to alw inside the piece; the chi goes with eich (as 'manylion chi')"),
  ni: P("ni", "us"),
  jesd: P("jesd", "just", null, "the pod says 'jyst'; built 'jesd' (your ruling)"),
  drwy: P("drwy", "through"),
  fanna: P("fan'na", "there"),
  ynMynd: P("yn mynd", "going", null, "said 'chi'n mynd' after 'petha chi' (vowel + yn contracts)"),
  fynd: P("fynd", "go", "mynd", "met as 'fynd' (after 'i betha gwerthfawr', and after 'mi fedar hi'); introduced unmutated as 'mynd'"),
  ac: P("ac", "and", null, "'ac' before a vowel, 'a' before a consonant: one piece met in two forms, as 'peidiwch â' / 'peidiwch ag'"),
  dau: P("dau", "two"),
  pwyswch: P("pwyswch", "press"),
  yGloch: P("y gloch", "the bell", null, "contains its trigger: cloch is a she-word, so 'y' softens it to gloch"),
};
const dyma = () => B("Dyma'ch cloch alw chi", "Here's your call bell",
  [X.dyma, R("your", "eich", "said 'dyma'ch' (vowel + eich contracts)"), X.clochAlw], ["here's your", "here's your call bell"]);
const comfy = () => B("Dewch i ni'ch gneud chi'n gyfforddus", "Let's get you comfortable",
  [P("dewch i ni'ch gneud chi", "let's make you", null, "kept whole: the 'ch (your) and chi wrap round gneud"),
   P("yn gyfforddus", "comfortable", null, "said 'chi'n gyfforddus'; contains its trigger: yn softens cyfforddus")],
  ["let's get you comfortable"]);

add("01", "SC03-F01-S01", "Dewch i ni'ch gneud chi'n gyfforddus.", "Let's get you comfortable.",
  [comfy()],
  ["'let's' alone is scene 1's 'gadewch i ni', so 'dewch i ni'ch gneud chi' is a piece of its own, 'let's make you' (gneud = make); the full build says 'let's get you comfortable'."]);

add("02", "SC03-F01-S01", "Dyma'ch cloch alw chi — pwyswch hi unrhyw bryd dach chi angen ni.", "Here's your call bell, press it any time you need us.",
  [dyma(),
   B("pwyswch hi unrhyw bryd dach chi angen ni", "press it any time you need us",
     [P("pwyswch hi", "press it", null, "hi because cloch is a she-word; kept whole so 'it' stays free for the o of 'mae o', 'o eto'"), R("any time"), R("you need"), X.ni],
     ["press it any time", "press it any time you need", "press it any time you need us"])],
  ["2 builds at the dash.", "'dyma' is 'here's' (pod English 'This is'): it is what dyma says."]);

add("03", "SC03-F01-S01", "Mae'r stafell molchi jyst drwy fan'na.", "The bathroom's just through there.",
  [B("Mae'r stafell molchi jesd drwy fan'na", "The bathroom's just through there",
     [P("mae'r stafell molchi", "the bathroom is", null, "kept whole like scene 1's 'mae'r bobl' (the people are): 'mae' has no English of its own here ('is' is ydy)"),
      X.jesd, X.drwy, X.fanna],
     ["the bathroom's just", "the bathroom's just through", "the bathroom's just through there"])],
  ["POD TEXT: the pod says 'jyst'; the build uses 'jesd' (your ruling). Same in 3.09."]);

add("04", "SC03-F01-S03", "Mae'ch petha chi'n mynd i'r cwpwrdd fan'na — ac mae'n well i betha gwerthfawr fynd adra efo'r teulu, os ydy hynny'n bosib.",
  "Your things go into the cupboard there, and it's better for valuables to go home with the family, if that's possible.",
  [B("Mae'ch petha chi'n mynd i'r cwpwrdd fan'na", "Your things go into the cupboard there",
     [P("mae'ch petha chi", "your things are", null, "kept whole like 'mae'r bobl': mae + eich … chi wrapped round petha"), X.ynMynd, P("i'r cwpwrdd", "into the cupboard"), X.fanna],
     ["your things are going", "your things are going into the cupboard", "your things go into the cupboard there"]),
   B("ac mae'n well i betha gwerthfawr fynd adra", "and it's better for valuables to go home",
     [X.ac, P("mae'n well", "it's better", null, "like scene 1's 'mae'n bwysig' (it's important)"),
      P("i betha gwerthfawr", "for valuables", null, "contains its trigger: 'i' softens petha to betha"), X.fynd, P("adra", "home")],
     ["and it's better", "and it's better for valuables", "and it's better for valuables to go", "and it's better for valuables to go home"]),
   B("efo'r teulu, os ydy hynny'n bosib", "with the family, if that's possible",
     [P("efo'r teulu", "with the family"), P("os ydy hynny'n bosib", "if that's possible", null, "kept whole, the twin of scene 1's 'os ydy hynny'n iawn'")],
     ["with the family, if that's possible"])],
  ["3 builds: at the dash, then after 'adra'. One build would be 11 pieces.",
   "'ac' (and) is new as a piece of its own: scenes 1-2 only met it fused ('ac os', 'a be'). It comes back as 'a' in 3.17 and scene 4.",
   "Build English 'it's better for valuables to go home' (pod 'valuables are best going home'), so the English follows the Welsh."]);

add("05", "SC03-F01-S05", "Perffaith.", "Perfect.",
  [B("Perffaith", "Perfect", [P("perffaith", "perfect")], [])]);

add("06", "SC03-F01-S05", "Unrhyw beth dach chi ddim yn siŵr amdano fo — dyna i be mae'r gloch.", "Anything you're not sure about, that's what the bell's for.",
  [B("Unrhyw beth dach chi ddim yn siŵr amdano fo", "Anything you're not sure about",
     [P("unrhyw beth", "anything", null, "contains its trigger: unrhyw softens peth to beth"), P("dach chi ddim", "you're not"),
      P("yn siŵr", "sure"), P("amdano fo", "about it")],
     ["anything you're not", "anything you're not sure", "anything you're not sure about"]),
   B("dyna i be mae'r gloch", "that's what the bell's for", [P("dyna i be mae'r gloch", "that's what the bell's for")], [])],
  ["2 builds at the dash.", "'unrhyw beth' is 'anything' ('rhywbeth' stays 'something', as in scene 2).",
   "'amdano fo' is 'about it'; English drops the 'it' at the end of the chain.",
   "'dyna i be mae'r gloch' is kept whole, the same frame as scene 1's 'dyna i be mae teulu': cut up, 'dyna i be mae' would need the intro 'The Welsh for that's what … is for'."]);

add("07", "SC03-F01-S05", "Peidiwch ag ista'n fan'na'n poeni'n ddistaw.", "Don't sit there worrying quietly.",
  [B("Peidiwch ag ista'n fan'na'n poeni'n ddistaw", "Don't sit there worrying quietly",
     [R("don't", "peidiwch ag", "'ag' before a vowel ('ista'), 'â' before a consonant: scene 2's piece"),
      P("ista'n fan'na", "sit there", null, "kept whole: 'yn fan'na' is the 'there' you sit in"),
      P("yn poeni", "worrying", null, "said 'fan'na'n poeni' (vowel + yn contracts); like scene 2's 'yn hedfan' (flying)"),
      P("yn ddistaw", "quietly", null, "said 'poeni'n ddistaw'; contains its trigger: yn softens distaw")],
     ["don't sit there", "don't sit there worrying", "don't sit there worrying quietly"])]);

add("08", "SC03-F02-S01", "Dewch i ni'ch setlo chi.", "Let's get you settled.",
  [B("Dewch i ni'ch setlo chi", "Let's get you settled", [P("dewch i ni'ch setlo chi", "let's get you settled", null, "kept whole, as 3.01's 'dewch i ni'ch gneud chi'")], [])]);

add("09", "SC03-F02-S01", "Dyma'ch cloch alw chi, ac mae'r stafell molchi jyst drwy fan'na.", "Here's your call bell, and the bathroom's just through there.",
  [dupe(dyma(), "3.02a"),
   B("ac mae'r stafell molchi jesd drwy fan'na", "and the bathroom's just through there",
     [X.ac, P("mae'r stafell molchi", "the bathroom is"), X.jesd, X.drwy, X.fanna],
     ["and the bathroom's", "and the bathroom's just", "and the bathroom's just through", "and the bathroom's just through there"])],
  ["3.09a is word for word 3.02a: a revisit, not a rebuild.", "3.09b is 3.03 with 'ac' in front, so it is built again rather than revisited."]);

add("10", "SC03-F02-S03", "Mae'r oriau ymweld o ddau tan wyth, felly digon o amser.", "Visiting hours are from two till eight, so plenty of time.",
  [B("Mae'r oriau ymweld o ddau tan wyth", "Visiting hours are from two till eight",
     [P("mae'r oriau ymweld", "visiting hours are", null, "kept whole like 'mae'r bobl'"), P("o", "from"),
      P("ddau", "two", "dau", "met as 'ddau' after 'o'; introduced unmutated as 'dau' (met so in 3.11)"), R("till"), R("eight")],
     ["visiting hours are from", "visiting hours are from two", "visiting hours are from two till", "visiting hours are from two till eight"]),
   B("felly digon o amser", "so plenty of time", [R("so"), P("digon o", "plenty of"), P("amser", "time")], ["so plenty of", "so plenty of time"])],
  ["2 builds at the comma.", "'o' is 'from' here (it is also 'of' in 'o'r tîm', and the 'it' of 'mae o'); scene 1's 'from the Philippines' was kept whole."]);

add("11", "SC03-F02-S03", "Dau ymwelydd ar y tro — dyna'r unig reol.", "Two visitors at a time, that's the only rule.",
  [B("Dau ymwelydd ar y tro", "Two visitors at a time", [X.dau, P("ymwelydd", "visitor"), P("ar y tro", "at a time")], ["two visitors", "two visitors at a time"]),
   B("dyna'r unig reol", "that's the only rule", [P("dyna'r unig reol", "that's the only rule", null, "contains its trigger: unig softens rheol")], [])],
  ["2 builds at the dash.", "Welsh says 'two visitor' (a noun stays singular after a number), so C2 is 'two visitors'.",
   "'dyna'r unig reol' kept whole: 'dyna' alone would be a second Welsh for 'that's' (scene 1's 'mae hynna')."]);

add("12", "SC03-F02-S05", "Campus.", "Excellent.",
  [B("Campus", "Excellent", [P("campus", "excellent")], [])],
  ["English 'excellent' (pod 'Grand'): it is what campus means, and 'grand' reads oddly to some learners. Own wording could say 'grand'."]);

add("13", "SC03-F02-S05", "Ac os dach chi angen rhywbeth o gwbl cyn hynny, canwch y gloch.", "And if you need something at all before then, ring the bell.",
  [B("Ac os dach chi angen rhywbeth o gwbl", "And if you need something at all", [R("and if"), R("you need"), R("something"), R("at all")],
     ["and if you need", "and if you need something", "and if you need something at all"]),
   B("cyn hynny, canwch y gloch", "before then, ring the bell", [P("cyn hynny", "before then"), P("canwch", "ring"), X.yGloch], ["before then, ring", "before then, ring the bell"])],
  ["2 builds at the comma.", "3.13a is all revisits.",
   "English keeps 'something' (pod 'anything'): 'anything' is now 'unrhyw beth' (3.06), so 'anything' here would ask for the wrong Welsh.",
   "No 'just' in the build English (pod 'just ring the bell'): the Welsh has none."]);

add("14", "SC03-F03-S01", "Dewch i ni'ch gneud chi'n gyfforddus.", "Let's get you comfortable.",
  [dupe(comfy(), "3.01a")],
  ["Word for word 3.01: a revisit, not a rebuild."]);

add("15", "SC03-F03-S01", "Pwyswch y gloch 'ma unrhyw bryd dach chi angen ni, ddydd neu nos.", "Press this bell any time you need us, day or night.",
  [B("Pwyswch y gloch 'ma unrhyw bryd dach chi angen ni", "Press this bell any time you need us",
     [X.pwyswch, P("y gloch 'ma", "this bell", null, "y … 'ma wraps round the word, as 'bore 'ma'"), R("any time"), R("you need"), X.ni],
     ["press this bell", "press this bell any time", "press this bell any time you need", "press this bell any time you need us"]),
   B("ddydd neu nos", "day or night", [P("ddydd", "day", "dydd", "met as 'ddydd' (softened because it says when); introduced unmutated as 'dydd'"), P("neu", "or"), P("nos", "night")],
     ["day or", "day or night"])],
  ["2 builds at the comma.", "'pwyswch' (press) is new on its own here; 3.02 kept 'pwyswch hi' (press it) whole."]);

add("16", "SC03-F03-S03", "Mi fedar hi fynd braidd yn brysur ambell noson — ddeuda i ddim celwydd wrthach chi.", "It can get rather busy some nights, I won't lie to you.",
  [B("Mi fedar hi fynd braidd yn brysur ambell noson", "It can get rather busy some nights",
     [P("mi fedar hi", "it can", null, "kept whole: hi is 'it' here (a she-word), and 'it' alone would clash with the o of 'mae o'; scene 2's 'mi fedar' (can) is inside it"),
      X.fynd, P("braidd", "rather"), P("yn brysur", "busy", null, "contains its trigger: yn softens prysur"), P("ambell noson", "some nights")],
     ["it can go", "it can go rather", "it can go rather busy", "it can get rather busy some nights"]),
   B("ddeuda i ddim celwydd wrthach chi", "I won't lie to you",
     [P("ddeuda i ddim", "I won't say", null, "the negative starts mutated, as 'fedrwch chi' does in a question"), P("celwydd", "a lie"), P("wrthach chi", "to you")],
     ["I won't tell a lie", "I won't lie to you"])],
  ["2 builds at the dash.", "'braidd' is 'rather' (pod 'a bit'), so 'a bit' stays free for 'rhywfaint' (scene 4).",
   "Welsh says 'I won't say a lie to you': the chain says 'I won't tell a lie', then 'I won't lie to you'.",
   "'fynd' is the 'go' of 3.04; the last step says 'get' as natural English."]);

add("17", "SC03-F03-S03", "Ond dan ni'n cadw'r gola'n isel, a deudwch chi wrthan ni os fedrwch chi ddim cysgu.", "But we keep the light low, and you tell us if you can't sleep.",
  [B("Ond dan ni'n cadw'r gola'n isel", "But we keep the light low",
     [R("but"), P("dan ni'n cadw", "we keep"), P("y gola", "the light", null, "said 'cadw'r gola'"), P("yn isel", "low", null, "said 'gola'n isel'")],
     ["but we keep", "but we keep the light", "but we keep the light low"]),
   B("a deudwch chi wrthan ni os fedrwch chi ddim cysgu", "and you tell us if you can't sleep",
     [P("a", "and", "ac", "'a' before a consonant: the 'ac' of 3.04"), P("deudwch chi", "you tell"), P("wrthan ni", "to us"), R("if"),
      P("fedrwch chi ddim", "you can't", null, "the negative starts mutated, like 'fedrwch chi'"), P("cysgu", "sleep")],
     ["and you tell", "and you tell us", "and you tell us if", "and you tell us if you can't", "and you tell us if you can't sleep"])],
  ["2 builds at the comma.", "English 'the light low' (pod 'the lights down'): gola is one light, isel is low.",
   "'wrthan ni' (to us) joins scene 2's 'wrtha i' (to me) and 3.16's 'wrthach chi' (to you); the chain says 'tell us'."]);

add("18", "SC03-F03-S05", "Cewch, wrth gwrs.", "Yes, you can, of course.",
  [B("Cewch, wrth gwrs", "Yes, you can, of course", [P("cewch", "yes, you can", null, "the answer to 'Ga i …?' (can I …?)"), R("of course")], ["yes, you can, of course"])],
  ["'cewch' is 'yes, you can' (pod 'You can'), so plain 'you can' stays free for 'mi fedrwch chi' if a later scene needs it."]);

add("19", "SC03-F03-S05", "Mi ofynna i i'r doctor sgwennu rhywbeth i lawr, rhag ofn y byddwch chi ei angen o.", "I'll ask the doctor to write something down, in case you need it.",
  [B("Mi ofynna i i'r doctor sgwennu rhywbeth i lawr", "I'll ask the doctor to write something down",
     [P("mi ofynna i i'r doctor", "I'll ask the doctor", null, "kept whole: cut, 'i'r doctor' would need the intro 'The Welsh for the doctor is i'r doctor'; contains its trigger: mi softens gofynna"),
      P("sgwennu", "write"), R("something"), P("i lawr", "down")],
     ["I'll ask the doctor to write", "I'll ask the doctor to write something", "I'll ask the doctor to write something down"]),
   B("rhag ofn y byddwch chi ei angen o", "in case you need it",
     [P("rhag ofn", "in case"), P("y byddwch chi", "you will"), P("ei angen o", "need it", null, "ei … o wraps round angen, as eich … chi does")],
     ["in case you will", "in case you need it"])],
  ["2 builds at the comma.", "Welsh says 'down' (pod English 'write something up'), so the build says 'write something down'.",
   "Welsh says 'in case you will need it': the chain says 'in case you will', then 'in case you need it', as scene 1's 'maybe I will'."]);

// The pod's English side of two patient lines was not recast with the Welsh (#917 made Gwen's partner her husband).
flag("gender-fixed", "SC03-F02-S02", "English 'My wife wants to come this evening' -> 'My husband wants to come this evening' (Gwen's husband; Welsh 'fy ngwraig' -> 'fy ngŵr'). English queued for re-voicing (ops/health-pod-english-revoice/north-english-approved.json); the Welsh is #917's approved swap, taken when the booth take is filed.");
flag("gender-fixed", "SC03-F02-S04", "English 'I'll tell her. She finishes work at five' -> 'I'll tell him. He finishes work at five' (Welsh 'wrthi hi. Mae hi'n' -> 'wrtho fo. Mae o'n'). English queued for re-voicing (ops/health-pod-english-revoice/north-english-approved.json); the Welsh is #917's approved swap, taken when the booth take is filed.");

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
