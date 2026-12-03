#!/usr/bin/env node
// author-scene13.cjs: the hand-authored scene 13 proposal (North health pod, cym_n_for_eng, pod "health"): the GP's
// language openers. The Doctor's 12 lines practised (the GP Patient's 12 listened to). Shaped like author-scene2.cjs,
// built with scene-lib.cjs on every earlier scene. Text only.   node author-scene13.cjs [scene13-proposed.json]
"use strict";
const A = require("./scene-lib.cjs").scene(13);
const { P, R, B, dupe, add, flag } = A;

const GLOSS = {};
const glossOffer = {};

const X = {
  neu: P("neu", "or"),
  basaWell: P("basa'n well gynnoch chi", "you'd prefer", null, "said whole: 'it would be better with you'"),
  ynSaesneg: P("yn Saesneg", "in English"),
  digio: P("digio", "take offence"),
  neud: R("do", "neud", "scene 12's 'gwneud', said short and softened after 'fedra i'"),
  gair: P("gair", "word"),
  syWediDod: P("sy wedi dod â chi", "has brought you", null, "kept whole: 'is come with you'"),
  iMewn: P("i mewn", "in"),
};

const beforeWeStart = () => B("Cyn i ni ddechra", "Before we start", [R("before we"), R("start")], ["before we start"]);
const welshNotFirst = () => B("Dim Cymraeg ydy fy iaith gynta i", "Welsh isn't my first language",
  [R("not"), R("Welsh"), R("is"), R("my first language")], ["not Welsh", "it isn't Welsh", "Welsh isn't my first language"]);
const thanks = () => B("Diolch", "Thank you", [R("thank you")], []);

// ---- SC13-F01-S01 ----
add("01", "SC13-F01-S01", "Cyn i ni ddechra — dw i'n dysgu Cymraeg ar y funud, felly mi dria i aros yn y Gymraeg gymaint â phosib.",
  "Before we start, I'm learning Welsh at the moment, so I'll try to stay in Welsh as much as possible.",
  [beforeWeStart(),
   B("dw i'n dysgu Cymraeg ar y funud", "I'm learning Welsh at the moment", [R("I'm learning"), R("Welsh"), R("at the moment")],
     ["I'm learning Welsh", "I'm learning Welsh at the moment"]),
   B("felly mi dria i aros yn y Gymraeg gymaint â phosib", "so I'll try to stay in Welsh as much as possible",
     [R("so"), R("I'll try"), R("stay"), R("in Welsh"), R("as much as possible")],
     ["so I'll try", "so I'll try to stay", "so I'll try to stay in Welsh", "so I'll try to stay in Welsh as much as possible"])],
  ["3 builds at the dash and the comma. All three are scene 1 and 2 builds word for word: revisits, nothing new."]);

add("02", "SC13-F01-S01", "Os awn ni'n sownd, ella y gwna i ofyn i chi siarad Saesneg, neu alw ar gydweithiwr sy'n fwy hyderus.",
  "If we get stuck, maybe I'll ask you to speak English, or call a colleague who's more confident.",
  [B("Os awn ni'n sownd", "If we get stuck", [R("if"), R("we get stuck")], ["if we get stuck"]),
   B("ella y gwna i ofyn i chi siarad Saesneg", "maybe I'll ask you to speak English",
     [R("maybe"), R("I will"), R("ask"), R("you"), R("speak"), R("English")],
     ["maybe I will", "maybe I'll ask", "maybe I'll ask you", "maybe I'll ask you to speak", "maybe I'll ask you to speak English"]),
   B("neu alw ar gydweithiwr sy'n fwy hyderus", "or call a colleague who's more confident",
     [X.neu, R("call"), P("ar gydweithiwr", "a colleague", null, "contains its trigger: 'ar' softens cydweithiwr (as scene 1's 'ar rywun')"),
      P("sy'n fwy hyderus", "who's more confident", null, "kept whole; scene 1's 'yn fwy hyderus' is 'more confidently'")],
     ["or call", "or call a colleague", "or call a colleague who's more confident"])],
  ["3 builds at the commas. Pieces all met in scene 1 except 'neu', 'ar gydweithiwr' and 'sy'n fwy hyderus'."]);

add("03", "SC13-F01-S01", "Ydy hynny'n iawn?", "Is that okay?",
  [B("Ydy hynny'n iawn?", "Is that okay?", [P("ydy hynny'n iawn", "is that okay", null, "the question form of scene 1's 'os ydy hynny'n iawn'")], [])],
  ["Pod English 'Is that alright?'; 'okay' keeps it in line with scene 1's 'if that's okay'."]);

// ---- SC13-F01-S03 ----
add("04", "SC13-F01-S03", "Diolch.", "Thank you.", [thanks()], ["Scene 1's 'Diolch': a revisit."]);

add("05", "SC13-F01-S03", "Ac os dw i'n defnyddio gair diarth i chi, neu os basa'n well gynnoch chi i mi esbonio rhywbeth yn Saesneg, dim ond deud sydd isio — wna i ddim digio.",
  "And if I use a word that's unfamiliar to you, or if you'd prefer me to explain something in English, you only have to say, I won't take offence.",
  [B("Ac os dw i'n defnyddio gair diarth i chi", "And if I use a word that's unfamiliar to you",
     [R("and if"), P("dw i'n defnyddio", "I use"), X.gair, P("diarth", "unfamiliar"), R("you", null, "here 'to you'")],
     ["and if I use", "and if I use a word", "and if I use an unfamiliar word", "and if I use a word that's unfamiliar to you"]),
   B("neu os basa'n well gynnoch chi i mi esbonio rhywbeth yn Saesneg", "or if you'd prefer me to explain something in English",
     [X.neu, R("if"), X.basaWell, P("i mi esbonio", "me to explain"), R("something"), X.ynSaesneg],
     ["or if", "or if you'd prefer", "or if you'd prefer me to explain", "or if you'd prefer me to explain something", "or if you'd prefer me to explain something in English"]),
   B("dim ond deud sydd isio", "you only have to say",
     [P("dim ond deud sydd isio", "you only have to say", null, "kept whole: an idiom ('only saying is wanted')")], []),
   B("wna i ddim digio", "I won't take offence",
     [P("wna i ddim", "I won't"), X.digio], ["I won't take offence"])],
  ["4 builds at the commas and the dash.", "Welsh says 'word unfamiliar', so C3 is 'an unfamiliar word'.",
   "Pod English 'just say'; 'just' alone is 'jesd' (scene 3), so the prompt is 'you only have to say'.",
   "'diarth' is the spoken form of 'dieithr'; built as the pod has it."]);

// ---- SC13-F01-S05 ----
add("06", "SC13-F01-S05", "Mae hynna'n glên iawn.", "That's very nice.",
  [B("Mae hynna'n glên iawn", "That's very nice", [R("that's"), R("nice"), R("very")], ["that's nice", "that's very nice"])],
  ["Scene 1's 'Diolch, mae hynna'n glên iawn' without the 'Diolch': every piece a revisit.", "Pod English 'That's kind of you'."]);

add("07", "SC13-F01-S05", "Reit — be fedra i neud i chi heddiw?", "Right, what can I do for you today?",
  [B("Reit — be fedra i neud i chi heddiw?", "Right, what can I do for you today?",
     [R("right"), R("what"), R("I can", "fedra i", "said 'fedra i' after 'be'"), X.neud, R("you", null, "here 'for you'"), R("today")],
     ["right, what", "right, what can I", "right, what can I do", "right, what can I do for you", "right, what can I do for you today?"])],
  ["One build of 6."]);

// ---- SC13-F02-S01 ----
add("08", "SC13-F02-S01", "Dw i'n dysgu Cymraeg, felly mi dria i aros yn y Gymraeg os ydy hynny'n iawn — ond deudwch wrtha i os basa'n well gynnoch chi i ni siarad Saesneg.",
  "I'm learning Welsh, so I'll try to stay in Welsh if that's okay, but tell me if you'd prefer us to speak English.",
  [B("Dw i'n dysgu Cymraeg", "I'm learning Welsh", [R("I'm learning"), R("Welsh")], ["I'm learning Welsh"]),
   B("felly mi dria i aros yn y Gymraeg os ydy hynny'n iawn", "so I'll try to stay in Welsh if that's okay",
     [R("so"), R("I'll try"), R("stay"), R("in Welsh"), R("if that's okay")],
     ["so I'll try", "so I'll try to stay", "so I'll try to stay in Welsh", "so I'll try to stay in Welsh if that's okay"]),
   B("ond deudwch wrtha i", "but tell me", [R("but"), R("tell me")], ["but tell me"]),
   B("os basa'n well gynnoch chi i ni siarad Saesneg", "if you'd prefer us to speak English",
     [R("if"), X.basaWell, P("i ni", "for us", null, "'i ni' before a verb: 'for us to'; 'us' alone is scene 3's 'ni'"), R("speak"), R("English")],
     ["if you'd prefer", "if you'd prefer us", "if you'd prefer us to speak", "if you'd prefer us to speak English"])],
  ["4 builds at the comma, the dash and before 'os'.", "Everything but 'i ni' met already (here or in scene 1)."]);

// ---- SC13-F02-S03 ----
add("09", "SC13-F02-S03", "Mae hynna'n hollol gall — dach chi'n iawn i feddwl fel'na.", "That's completely sensible, you're right to think like that.",
  [B("Mae hynna'n hollol gall", "That's completely sensible",
     [R("that's"), P("yn hollol gall", "completely sensible", null, "said 'hynna'n hollol gall'")], ["that's completely sensible"]),
   B("dach chi'n iawn i feddwl fel'na", "you're right to think like that",
     [P("dach chi'n iawn", "you're right", null, "kept whole: 'right' alone is 'reit' (scene 1)"),
      P("i feddwl", "to think", null, "contains its trigger: 'i' softens meddwl"), P("fel'na", "like that")],
     ["you're right to think", "you're right to think like that"])],
  ["2 builds at the dash.", "Pod English 'exactly the right instinct'; the Welsh is 'you're right to think like that'."]);

add("10", "SC13-F02-S03", "Saesneg amdani — bod yn glir sy'n bwysica yma.", "English it is, being clear is what matters most here.",
  [B("Saesneg amdani", "English it is", [P("Saesneg amdani", "English it is", null, "kept whole: the 'X amdani' idiom")], []),
   B("bod yn glir sy'n bwysica yma", "being clear is what matters most here",
     [P("bod yn glir", "being clear"), P("sy'n bwysica", "is what matters most"), R("here")],
     ["being clear is what matters most", "being clear is what matters most here"])],
  ["2 builds at the dash."]);

// ---- SC13-F02-S05 ----
add("11", "SC13-F02-S05", "Dw i ddim wedi digio o gwbl — dach chi 'di gneud ffafr â fi.", "I haven't taken offence at all, you've done me a favour.",
  [B("Dw i ddim wedi digio o gwbl", "I haven't taken offence at all",
     [P("dw i ddim wedi", "I haven't"), X.digio, R("at all")], ["I haven't taken offence", "I haven't taken offence at all"]),
   B("dach chi 'di gneud ffafr â fi", "you've done me a favour",
     [R("you are", null, "with ''di' it means 'you have'"), P("'di gneud ffafr â fi", "done me a favour", null, "kept whole: 'done' alone is scene 7's 'wedi'i neud'; ''di' is 'wedi' said short")],
     ["you've done me a favour"])],
  ["2 builds at the dash.", "'I'm not' is already 'dydw i ddim' (scene 2), so 'dw i ddim wedi' is 'I haven't'.",
   "Pod English 'None taken at all'."]);

const whatBrought = (cy, en, first, chains) => B(cy, en, [first, R("what"), X.syWediDod, X.iMewn], chains);
add("12", "SC13-F02-S05", "Felly — be sy wedi dod â chi i mewn heddiw?", "So, what's brought you in today?",
  [B("Felly — be sy wedi dod â chi i mewn heddiw?", "So, what's brought you in today?",
     [R("so"), R("what"), X.syWediDod, X.iMewn, R("today")],
     ["so, what", "so, what's brought you", "so, what's brought you in", "so, what's brought you in today?"])],
  ["One build of 5."]);

// ---- SC13-F03-S01 ----
add("13", "SC13-F03-S01", "Cyn i ni ddechra — dim Cymraeg ydy fy iaith gynta i.", "Before we start, Welsh isn't my first language.",
  [dupe(beforeWeStart(), "13.01a"), welshNotFirst()],
  ["13a is word for word 1a; 13b is scene 1's 'Dim Cymraeg ydy fy iaith gynta i': revisits."]);

add("14", "SC13-F03-S01", "Os dw i'n deud rhywbeth sydd ddim yn glir, stopiwch fi, plîs, achos mae'n bwysig eich bod chi'n dallt bob dim.",
  "If I say something that isn't clear, please stop me, because it's important that you understand everything.",
  [B("Os dw i'n deud rhywbeth sydd ddim yn glir, stopiwch fi, plîs", "If I say something that isn't clear, please stop me",
     [R("if"), R("I say"), R("something"), R("that isn't clear"), R("stop me"), R("please")],
     ["if I say", "if I say something", "if I say something that isn't clear", "if I say something that isn't clear, stop me", "if I say something that isn't clear, please stop me"]),
   B("achos mae'n bwysig eich bod chi'n dallt bob dim", "because it's important that you understand everything",
     [P("achos", "because"), R("it's important"), R("that you"), R("understand"), R("everything")],
     ["because it's important", "because it's important that you", "because it's important that you understand", "because it's important that you understand everything"])],
  ["2 builds, split before 'achos'.", "Only 'achos' is new; build a is scene 1's 4/21a without 'a chofiwch'/'ac'."]);

add("15", "SC13-F03-S01", "Ac mi wna i'r un peth os dw i ddim yn eich dilyn chi.", "And I'll do the same if I don't follow you.",
  [B("Ac mi wna i'r un peth", "And I'll do the same",
     [P("ac mi wna i", "and I'll do"), P("y un peth", "the same", "yr un peth", "said 'wna i'r un peth'; introduced as 'yr un peth'")],
     ["and I'll do the same"]),
   B("os dw i ddim yn eich dilyn chi", "if I don't follow you",
     [R("if"), P("dw i ddim", "I don't"), P("yn eich dilyn chi", "follow you", null, "Welsh wraps you round it, eich before and chi after")],
     ["if I don't", "if I don't follow you"])],
  ["2 builds, split before 'os'."]);

// ---- SC13-F03-S03 ----
add("16", "SC13-F03-S03", "Diolch.", "Thank you.", [dupe(thanks(), "13.04a")], ["Word for word 4: a revisit."]);

add("17", "SC13-F03-S03", "Os bydd 'na air sydd ddim yn gneud synnwyr, gofynnwch — dydy o byth yn gwestiwn gwirion.",
  "If there's a word that doesn't make sense, do ask, it's never a silly question.",
  [B("Os bydd 'na air sydd ddim yn gneud synnwyr, gofynnwch", "If there's a word that doesn't make sense, do ask",
     [R("if"), P("bydd 'na", "there'll be", null, "'os bydd 'na' is 'if there's (ever)'"), { ...X.gair, cy: "air", introCy: "gair", note: "met as 'air' after 'bydd 'na'; introduced unmutated as 'gair' in 5" },
      P("sydd ddim yn gneud synnwyr", "that doesn't make sense", null, "kept whole, like scene 1's 'sydd ddim yn glir'"),
      P("gofynnwch", "do ask", null, "the telling-you form; 'ask' alone is already 'gofyn' (scene 1)")],
     ["if there's a", "if there's a word", "if there's a word that doesn't make sense", "if there's a word that doesn't make sense, do ask"]),
   B("dydy o byth yn gwestiwn gwirion", "it's never a silly question",
     [P("dydy o byth", "it's never"), P("yn gwestiwn", "a question", null, "contains its trigger: 'yn' softens cwestiwn"), P("gwirion", "silly")],
     ["it's never a question", "it's never a silly question"])],
  ["2 builds at the dash.", "Pod English 'just ask'; 'do ask' because 'ask' and 'just' are both taken.",
   "Welsh says 'question silly', so C2 is 'a silly question'."]);

// ---- SC13-F03-S05 ----
add("18", "SC13-F03-S05", "Reit 'ta.", "Right then.", [B("Reit 'ta", "Right then", [R("right then")], [])], ["Scene 1's 'reit 'ta': a revisit."]);

add("19", "SC13-F03-S05", "Be fedra i neud i chi heddiw?", "What can I do for you today?",
  [B("Be fedra i neud i chi heddiw?", "What can I do for you today?",
     [R("what"), R("I can", "fedra i", "said 'fedra i' after 'be'"), X.neud, R("you", null, "here 'for you'"), R("today")],
     ["what can I", "what can I do", "what can I do for you", "what can I do for you today?"])],
  ["7 without 'Reit': its own build, every piece met."]);

// ---- SC13-F04-S01 ----
add("20", "SC13-F04-S01", "Dim Cymraeg ydy fy iaith gynta i, felly stopiwch fi, plîs, os oes 'na rywbeth sydd ddim yn glir.",
  "Welsh isn't my first language, so please stop me if there's anything that isn't clear.",
  [dupe(welshNotFirst(), "13.13b"),
   B("felly stopiwch fi, plîs", "so please stop me", [R("so"), R("stop me"), R("please")], ["so stop me", "so please stop me"]),
   B("os oes 'na rywbeth sydd ddim yn glir", "if there's anything that isn't clear",
     [R("if"), R("is there", null, "after 'os' it is 'if there's'"), R("something", "rywbeth", "met as 'rywbeth' after 'oes 'na' (scene 2)"), R("that isn't clear")],
     ["if there's", "if there's anything", "if there's anything that isn't clear"])],
  ["3 builds at the commas.", "'rhywbeth' is 'something'; after 'os oes 'na' the English says 'anything'. Every piece met."]);

add("21", "SC13-F04-S01", "Mae'n bwysig eich bod chi'n dallt bob dim dan ni'n ei drafod.", "It's important that you understand everything we're discussing.",
  [B("Mae'n bwysig eich bod chi'n dallt bob dim", "It's important that you understand everything",
     [R("it's important"), R("that you"), R("understand"), R("everything")],
     ["it's important that you", "it's important that you understand", "it's important that you understand everything"]),
   B("dan ni'n ei drafod", "we're discussing",
     [R("we are"), P("yn ei drafod", "discussing", null, "said 'ni'n ei drafod'; 'ei' is 'it' (what we discuss)")], ["we're discussing"])],
  ["2 builds, split before 'dan ni'.", "Build a is scene 1's 19 without 'iawn'."]);

// ---- SC13-F04-S03 ----
add("22", "SC13-F04-S03", "Wrth gwrs — dewch â hi i mewn.", "Of course, bring her in.",
  [B("Wrth gwrs — dewch â hi i mewn", "Of course, bring her in",
     [R("of course"), P("dewch â hi", "bring her"), X.iMewn], ["of course, bring her", "of course, bring her in"])],
  ["One build of 3."]);

add("23", "SC13-F04-S03", "Mae'n helpu i gael rhywun sy'n medru cofio'r cwbl efo chi.", "It helps to have someone who can remember it all with you.",
  [B("Mae'n helpu i gael rhywun", "It helps to have someone",
     [P("mae'n helpu", "it helps"), P("i gael rhywun", "to have someone", null, "kept whole: 'someone' alone is 'ar rywun' (scene 1)")],
     ["it helps to have someone"]),
   B("sy'n medru cofio'r cwbl efo chi", "who can remember it all with you",
     [P("sy'n medru", "who can"), P("cofio", "remember"), P("y cwbl", "it all", null, "said 'cofio'r cwbl'"), R("with you")],
     ["who can remember", "who can remember it all", "who can remember it all with you"])],
  ["2 builds, split before 'sy'n'."]);

// ---- SC13-F04-S05 ----
add("24", "SC13-F04-S05", "Mi awn ni drwyddo fo'n ara bach 'ta — ni'n tri.", "We'll go through it slowly then, the three of us.",
  [B("Mi awn ni drwyddo fo'n ara bach 'ta", "We'll go through it slowly then",
     [P("mi awn ni", "we'll go"), P("drwyddo fo", "through it"), P("yn ara bach", "nice and slowly", null, "said 'fo'n ara bach'; plain 'slowly' is scene 9's 'yn ara deg'"), R("then")],
     ["we'll go through it", "we'll go through it slowly", "we'll go through it slowly then"]),
   B("ni'n tri", "the three of us", [P("ni'n tri", "the three of us", null, "read through #917's swap")], [])],
  ["2 builds at the dash.", "Read through #917's approved swap ('ni'n tri').", "Pod English 'all three of us'."]);

add("25", "SC13-F04-S05", "Rŵan — be sy wedi dod â chi i mewn?", "Now, what's brought you in?",
  [whatBrought("Rŵan — be sy wedi dod â chi i mewn?", "Now, what's brought you in?", R("now"),
     ["now, what", "now, what's brought you", "now, what's brought you in?"])],
  ["12 with 'rŵan' for 'felly' and no 'heddiw': its own build, every piece met."]);

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
