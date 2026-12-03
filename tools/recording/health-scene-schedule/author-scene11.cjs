#!/usr/bin/env node
// author-scene11.cjs: the hand-authored scene 11 proposal (North health pod, cym_n_for_eng, pod "health"): Nyrs Rhys
// prepares Gwen Hughes for tomorrow's operation (nil by mouth, gown, tablets, nerves). Only Nyrs Rhys's 9 lines are
// practised; Gwen's 9 are listened to. Built through scene-lib.cjs on every earlier scene that has a file (scenes 5-8
// had none when written: re-run once they exist). Text only.   node author-scene11.cjs [scene11-proposed.json]
"use strict";
const A = require("./scene-lib.cjs").scene(11);
const { P, R, B, add, flag } = A;
const M = {};
const Q = (cy, en, introCy, note) => (M[`${en}|${introCy || cy}`] ||= P(cy, en, introCy, note));

const GLOSS = {};
const glossOffer = {};

const nilByMouth = () => B("Dim byd i'w fwyta nac i'w yfed ar ôl hanner nos", "Nothing to eat or drink after midnight",
  [R("nothing", "dim byd"), Q("i'w fwyta", "to eat", null, "contains its trigger: i'w softens bwyta, as 'i'w gneud' (scene 2)"),
   Q("nac", "nor", null, "the 'or' after a negative"), Q("i'w yfed", "to drink"), R("after"), Q("hanner nos", "midnight")],
  ["nothing to eat", "nothing to eat or", "nothing to eat or drink", "nothing to eat or drink after", "nothing to eat or drink after midnight"]);
const fetchYou = () => B("Mi ddôn nhw i'ch nôl chi tua naw", "They'll come to fetch you about nine",
  [Q("mi ddôn nhw", "they'll come", null, "contains its trigger: mi softens dôn"), Q("i'ch nôl chi", "to fetch you", null, "scene 10's nôl (fetch); eich … chi wraps round it"),
   Q("tua naw", "about nine", null, "kept whole: 'about' alone is scene 5's 'am'; tua is 'about' with a time or number")],
  ["they'll come to fetch you", "they'll come to fetch you about nine"]);
const gown = () => Q("y ŵn 'ma", "this gown", "y gŵn 'ma", "met as 'r ŵn 'ma (gŵn softened after y); introduced as 'y gŵn 'ma'");
const onYou = (cy) => { const p = Q("amdanoch", "on you", "amdanoch chi", "met without the chi first; introduced as 'amdanoch chi'"); return cy === p.cy ? p : { ...p, cy }; };
const morning = () => Q("yn y bore", "in the morning");
const youllBe = () => Q("mi fyddwch chi", "you'll be", null, "the twin of scene 3's 'y byddwch chi' (you will), as a statement");

add("01", "SC11-F01-S01", "Dim byd i'w fwyta nac i'w yfed ar ôl hanner nos, iawn?", "Nothing to eat or drink after midnight, alright?",
  [nilByMouth()],
  ["The tag 'iawn?' (alright?) is left out of the build, as a filler.", "'nac' is 'nor'; the chain says 'or', as natural English."]);
add("02", "SC11-F01-S01", "Mi ddôn nhw i'ch nôl chi tua naw.", "They'll come to fetch you about nine.", [fetchYou()],
  ["English 'come to fetch you' (pod 'come for you'): nôl is fetch (scene 10)."]);
add("03", "SC11-F01-S01", "Mi fydd raid i chi dynnu'ch gemwaith a rhoi'r ŵn 'ma amdanoch.", "You'll have to take your jewellery off and put this gown on.",
  [B("Mi fydd raid i chi dynnu'ch gemwaith", "You'll have to take your jewellery off",
     [Q("mi fydd raid i chi", "you'll have to", null, "kept whole, the twin of scene 1's 'bydd raid i mi' (I'll have to)"),
      Q("dynnu", "take off", "tynnu", "met as 'dynnu' after 'i chi'; introduced unmutated"), R("your", "eich", "said 'dynnu'ch'"), Q("gemwaith", "jewellery")],
     ["you'll have to take off", "you'll have to take off your", "you'll have to take your jewellery off"]),
   B("a rhoi'r ŵn 'ma amdanoch", "and put this gown on",
     [R("and", "a", "'a' before a consonant"), Q("rhoi", "put"), gown(), onYou("amdanoch")],
     ["and put", "and put this gown", "and put this gown on"])],
  ["2 builds, before 'a rhoi'.", "English 'put this gown on' (pod 'pop this gown on')."]);

add("04", "SC11-F01-S03", "Da iawn.", "Very good.", [B("Da iawn", "Very good", [R("good"), R("very")], ["very good"])], ["Word for word scene 9's 9.04: a revisit."]);
add("05", "SC11-F01-S03", "Mi ddaw rhywun peth cynta i roi band enw amdanoch chi ac i fynd drwy'r rhestr efo chi.",
  "Someone will come first thing to put a name band on you and to go through the list with you.",
  [B("Mi ddaw rhywun peth cynta", "Someone will come first thing",
     [Q("mi ddaw rhywun", "someone will come", null, "kept whole: 'someone' alone is scene 1's 'ar rywun'"), Q("peth cynta", "first thing", null, "kept whole, as 'y peth cynta'n gynta' (scene 1)")],
     ["someone will come first thing"]),
   B("i roi band enw amdanoch chi", "to put a name band on you",
     [Q("i roi", "to put", null, "contains its trigger: i softens rhoi"), Q("band enw", "a name band"), onYou("amdanoch chi")],
     ["to put a name band", "to put a name band on you"]),
   B("ac i fynd drwy'r rhestr efo chi", "and to go through the list with you",
     [R("and"), Q("i fynd", "to go", null, "contains its trigger: i softens mynd"), R("through"), Q("y rhestr", "the list", null, "said 'drwy'r rhestr'"), R("with you")],
     ["and to go", "and to go through", "and to go through the list", "and to go through the list with you"])],
  ["3 builds, before 'i roi' and at 'ac'.", "English 'the list' (pod 'the checklist'): rhestr is list."]);

add("06", "SC11-F01-S05", "Perffaith.", "Perfect.", [B("Perffaith", "Perfect", [R("perfect")], [])], ["Word for word scene 3's 3.05: a revisit."]);
add("07", "SC11-F01-S05", "Unrhyw bryderon yn y nos, canwch y gloch — mae'r staff nos yn gwybod y cwbl am fory.",
  "Any worries in the night, ring the bell, the night staff know all about tomorrow.",
  [B("Unrhyw bryderon yn y nos, canwch y gloch", "Any worries in the night, ring the bell",
     [R("any"), Q("bryderon", "worries", "pryderon", "met as 'bryderon' after unrhyw; introduced unmutated"), Q("yn y nos", "in the night"), R("ring"), R("the bell")],
     ["any worries", "any worries in the night", "any worries in the night, ring", "any worries in the night, ring the bell"]),
   B("mae'r staff nos yn gwybod y cwbl am fory", "the night staff know all about tomorrow",
     [Q("mae'r staff nos", "the night staff are", null, "kept whole like 'mae'r bobl' (the people are)"), Q("yn gwybod", "knowing"),
      Q("y cwbl", "the lot", null, "'all' alone is scene 8's 'i gyd'; 'y cwbl' is the whole lot"), Q("am fory", "about tomorrow", null, "contains its trigger: am softens yfory, said fory")],
     ["the night staff know", "the night staff know all", "the night staff know all about tomorrow"])],
  ["2 builds at the dash."]);

add("08", "SC11-F02-S01", "Dim byd i'w fwyta nac i'w yfed ar ôl hanner nos.", "Nothing to eat or drink after midnight.", [nilByMouth()], ["Word for word 11.01: a revisit."]);
add("09", "SC11-F02-S01", "Mi ddôn nhw i'ch nôl chi tua naw.", "They'll come to fetch you about nine.", [fetchYou()], ["Word for word 11.02: a revisit."]);

add("10", "SC11-F02-S03", "Cwestiwn da.", "Good question.",
  [B("Cwestiwn da", "Good question", [Q("cwestiwn", "question"), R("good")], ["good question"])]);
add("11", "SC11-F02-S03", "Mae rhai tabledi dach chi'n dal i'w cymryd efo llymaid bach o ddŵr, ac mae rhai dan ni'n eu dal yn ôl.",
  "Some tablets you still take with a little sip of water, and some we hold back.",
  [B("Mae rhai tabledi dach chi'n dal i'w cymryd", "Some tablets you still take",
     [Q("mae rhai tabledi", "some tablets", null, "kept whole like 'mae'r bobl': 'mae' has no English here"), R("you are"),
      R("still", "yn dal", "scene 6's 'yn dal i', here before i'w (to … them); said 'chi'n dal'"), Q("i'w cymryd", "to take", null, "i'w (them) before cymryd (take)")],
     ["some tablets you", "some tablets you still", "some tablets you still take"]),
   B("efo llymaid bach o ddŵr", "with a little sip of water",
     [R("with"), Q("llymaid bach", "a little sip"), Q("o ddŵr", "of water", null, "contains its trigger: o softens dŵr")],
     ["with a little sip", "with a little sip of water"]),
   B("ac mae rhai dan ni'n eu dal yn ôl", "and some we hold back",
     [R("and"), Q("mae rhai", "some", null, "'mae rhai tabledi' cut short"), Q("dan ni'n eu dal yn ôl", "we hold back", null, "kept whole: eu (them) sits before dal")],
     ["and some", "and some we hold back"])],
  ["3 builds, at 'efo' and at the comma."]);
add("12", "SC11-F02-S03", "Mi wna i tsiecio'ch siart chi efo'r doctor heno ac ysgrifennu'r cwbl i lawr i chi, fel nad oes 'na ddyfalu yn y bore.",
  "I'll check your chart with the doctor tonight and write it all down for you, so there's no guessing in the morning.",
  [B("Mi wna i tsiecio'ch siart chi efo'r doctor heno", "I'll check your chart with the doctor tonight",
     [R("I'll"), R("check"), R("your", "eich", "said 'tsiecio'ch'"), Q("siart chi", "chart", null, "the chi goes with eich, as 'pwysau gwaed chi'"),
      Q("efo'r doctor", "with the doctor"), R("tonight")],
     ["I'll check", "I'll check your", "I'll check your chart", "I'll check your chart with the doctor", "I'll check your chart with the doctor tonight"]),
   B("ac ysgrifennu'r cwbl i lawr i chi", "and write it all down for you",
     [R("and"), R("write", "ysgrifennu", "the pod says 'ysgrifennu' here; scene 3 taught 'sgwennu' (see the pod-text flag)"), Q("y cwbl", "the lot"), R("down"), R("you")],
     ["and write", "and write it all", "and write it all down", "and write it all down for you"]),
   B("fel nad oes 'na ddyfalu yn y bore", "so there's no guessing in the morning",
     [Q("fel nad oes 'na", "so there's no", null, "kept whole"), Q("ddyfalu", "guessing", "dyfalu", "met as 'ddyfalu' after 'na; introduced unmutated"), morning()],
     ["so there's no guessing", "so there's no guessing in the morning"])],
  ["3 builds, at 'ac' and at the comma."]);

add("13", "SC11-F02-S05", "Gadwch o efo fi — mi fydd o yna'n ddu a gwyn wrth ymyl eich gwely chi.", "Leave it with me, it'll be there in black and white next to your bed.",
  [B("Gadwch o efo fi", "Leave it with me",
     [Q("gadwch o", "leave it", null, "as the pod has it ('gadewch' in full; see scene 4's flag on 'Gadwch i mi')"), R("with me")], ["leave it with me"]),
   B("mi fydd o yna'n ddu a gwyn", "it'll be there in black and white",
     [Q("mi fydd o yna", "it'll be there", null, "kept whole: 'there' alone is fan'na (scene 3)"), Q("yn ddu a gwyn", "in black and white", null, "kept whole: an idiom; contains its trigger")],
     ["it'll be there in black and white"]),
   B("wrth ymyl eich gwely chi", "next to your bed",
     [Q("wrth ymyl", "next to"), R("your"), Q("gwely chi", "bed", null, "the chi goes with eich")], ["next to your", "next to your bed"])],
  ["3 builds, at the dash and before 'wrth ymyl'."]);

add("14", "SC11-F03-S01", "Dim byd i'w fwyta nac i'w yfed ar ôl hanner nos, ac mi rowch chi'r ŵn 'ma amdanoch yn y bore.",
  "Nothing to eat or drink after midnight, and you'll put this gown on in the morning.",
  [nilByMouth(),
   B("ac mi rowch chi'r ŵn 'ma amdanoch yn y bore", "and you'll put this gown on in the morning",
     [R("and"), Q("mi rowch chi", "you'll put", null, "contains its trigger: mi softens rhowch"), gown(), onYou("amdanoch"), morning()],
     ["and you'll put", "and you'll put this gown", "and you'll put this gown on", "and you'll put this gown on in the morning"])],
  ["2 builds at the comma; the first is word for word 11.01 (a revisit)."]);

add("15", "SC11-F03-S03", "Mi fyddwch chi'n cysgu drwy'r cwbl, ac mi fydd rhywun efo chi bob munud.", "You'll be asleep through it all, and someone will be with you every minute.",
  [B("Mi fyddwch chi'n cysgu drwy'r cwbl", "You'll be asleep through it all",
     [youllBe(), Q("yn cysgu", "asleep", null, "said 'chi'n cysgu'; scene 3's cysgu (sleep)"), R("through"), Q("y cwbl", "the lot")],
     ["you'll be asleep", "you'll be asleep through", "you'll be asleep through it all"]),
   B("ac mi fydd rhywun efo chi bob munud", "and someone will be with you every minute",
     [R("and"), Q("mi fydd rhywun", "someone will be", null, "kept whole: 'someone' alone is scene 1's 'ar rywun'"), R("with you"),
      Q("bob munud", "every minute", "pob munud", "met as 'bob munud' (softened, as 'bob dydd'); introduced unmutated")],
     ["and someone will be", "and someone will be with you", "and someone will be with you every minute"])],
  ["2 builds at the comma."]);
add("16", "SC11-F03-S03", "Mae bod yn nerfus yn hollol normal.", "Being nervous is completely normal.",
  [B("Mae bod yn nerfus yn hollol normal", "Being nervous is completely normal",
     [Q("mae bod", "being", null, "kept whole: 'mae' has no English here"), Q("yn nerfus", "nervous"), Q("yn hollol", "completely"), Q("normal", "normal")],
     ["being nervous", "being nervous is completely", "being nervous is completely normal"])]);

add("17", "SC11-F03-S05", "Rhyw awr, wedyn rhyw ddwyawr yn dod atoch chi'ch hun a ninnau'n cadw golwg arnoch chi.",
  "About an hour, then about two hours coming round, with us keeping an eye on you.",
  [B("Rhyw awr, wedyn rhyw ddwyawr", "About an hour, then about two hours",
     [Q("rhyw awr", "about an hour", null, "kept whole like 'rhyw flwyddyn' (scene 1)"), R("after that"),
      Q("rhyw ddwyawr", "about two hours", null, "kept whole; contains its trigger: rhyw softens dwyawr")],
     ["about an hour, after that", "about an hour, then about two hours"]),
   B("yn dod atoch chi'ch hun", "coming round", [Q("yn dod atoch chi'ch hun", "coming round", null, "kept whole: an idiom ('coming to yourself')")], []),
   B("a ninnau'n cadw golwg arnoch chi", "with us keeping an eye on you",
     [Q("a ninnau", "and us", null, "kept whole: 'and we', with ninnau for 'we too'"), Q("yn cadw golwg", "keeping an eye", null, "kept whole: an idiom ('keeping a look')"),
      R("at you", "arnoch chi", "said here 'on you'")],
     ["with us keeping an eye", "with us keeping an eye on you"])],
  ["3 builds.", "'wedyn' is scene 4's 'after that'; the chain says 'then'.", "'a ninnau' (and us) gives 'with us' in natural English."]);
add("18", "SC11-F03-S05", "Mi fyddwch chi'n ôl ar y ward erbyn cinio.", "You'll be back on the ward by lunch.",
  [B("Mi fyddwch chi'n ôl ar y ward erbyn cinio", "You'll be back on the ward by lunch",
     [youllBe(), R("back"), Q("ar y ward", "on the ward"), Q("erbyn", "by"), R("lunch")],
     ["you'll be back", "you'll be back on the ward", "you'll be back on the ward by", "you'll be back on the ward by lunch"])]);

flag("pod-text", "SC11-F02-S03", "Rhys says 'ysgrifennu'r cwbl i lawr'; scene 3 taught 'sgwennu' and Gwen answers with 'sgwennu'. Built as the pod has it (as a revisit of 'write'); should the pod say 'sgwennu'r cwbl i lawr' (spoken register)?");

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
