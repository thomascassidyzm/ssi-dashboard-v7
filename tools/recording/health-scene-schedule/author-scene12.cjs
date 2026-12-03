#!/usr/bin/env node
// author-scene12.cjs: the hand-authored scene 12 proposal (North health pod, cym_n_for_eng, pod "health"): Nyrs Rhys
// sends Gwen Hughes home (medicine, district nurse, follow-up letter, who to ring). Only Nyrs Rhys's 9 lines are
// practised; Gwen's 9 are listened to. Built through scene-lib.cjs on every earlier scene that has a file (scenes 5-8
// had none when written: re-run once they exist). Text only.   node author-scene12.cjs [scene12-proposed.json]
"use strict";
const A = require("./scene-lib.cjs").scene(12);
const { P, R, B, add, flag } = A;
const M = {};
const Q = (cy, en, introCy, note) => (M[`${en}|${introCy || cy}`] ||= P(cy, en, introCy, note));

const GLOSS = {};
const glossOffer = {};

const medicine = () => Q("moddion chi", "medicine", "moddion", "the chi goes with eich, as 'siart chi' (scene 11); introduced as plain 'moddion'");
const yourMedicine = () => B("Dyma'ch moddion chi", "Here's your medicine", [R("here's"), R("your", "eich", "said 'Dyma'ch'"), medicine()], ["here's your", "here's your medicine"]);
const doses = () => B("Un yn y bore, un gyda'r nos, efo bwyd", "One in the morning, one at night, with food",
  [Q("un", "one"), R("in the morning"), Q("un", "one"), Q("gyda'r nos", "at night", null, "'in the night' is 'yn y nos' (scene 11)"), R("with"), Q("bwyd", "food")],
  ["one in the morning", "one in the morning, one", "one in the morning, one at night", "one in the morning, one at night, with", "one in the morning, one at night, with food"]);
const anyQuestions = () => B("Unrhyw gwestiynau", "Any questions",
  [R("any"), Q("gwestiynau", "questions", "cwestiynau", "met as 'gwestiynau' after unrhyw; introduced unmutated")], ["any questions"]);
const anyQuestionsBefore = () => B("Unrhyw gwestiynau cyn i chi fynd", "Any questions before you go",
  [R("any"), Q("gwestiynau", "questions", "cwestiynau", "met as 'gwestiynau' after unrhyw; introduced unmutated"),
   Q("cyn i chi", "before you", null, "the twin of 'cyn i mi' (scene 10)"), R("go", "fynd", "said 'fynd' after 'i chi'")],
  ["any questions", "any questions before you", "any questions before you go"]);
const willCome = () => Q("mi ddaw", "will come", null, "contains its trigger: mi softens daw; 'mi ddaw rhywun' (scene 11) cut short");
const thePost = () => Q("y post", "the post", null, "said 'drwy'r post'");
const leaflet = (cy, en, introCy, note) => Q(cy, en, introCy, note);

add("01", "SC12-F01-S01", "Dyma'ch moddion chi i fynd adra.", "Here's your medicine to go home with.",
  [B("Dyma'ch moddion chi i fynd adra", "Here's your medicine to go home with",
     [R("here's"), R("your", "eich", "said 'Dyma'ch'"), medicine(), R("to go"), R("home")],
     ["here's your", "here's your medicine", "here's your medicine, to go", "here's your medicine to go home with"])],
  ["English 'medicine' (pod 'medication'): moddion is medicine.", "'i fynd adra' is 'to go home'; the chain says 'to go home with', as natural English."]);
add("02", "SC12-F01-S01", "Un yn y bore, un gyda'r nos, efo bwyd.", "One in the morning, one at night, with food.", [doses()]);
add("03", "SC12-F01-S01", "Mi ddaw'ch llythyr dilynol chi drwy'r post.", "Your follow-up letter will come through the post.",
  [B("Mi ddaw'ch llythyr dilynol chi drwy'r post", "Your follow-up letter will come through the post",
     [willCome(), Q("eich llythyr dilynol chi", "your follow-up letter", null, "kept whole: eich … chi wraps round it; said 'ddaw'ch'"), R("through"), thePost()],
     ["your follow-up letter will come", "your follow-up letter will come through", "your follow-up letter will come through the post"])],
  ["English 'through the post' (pod 'in the post'): drwy is through."]);
add("04", "SC12-F01-S01", "Unrhyw gwestiynau cyn i chi fynd?", "Any questions before you go?", [anyQuestionsBefore()]);

add("05", "SC12-F01-S03", "Perffaith.", "Perfect.", [B("Perffaith", "Perfect", [R("perfect")], [])], ["Word for word scene 3's 3.05: a revisit."]);
add("06", "SC12-F01-S03", "Ac mi ddaw'r nyrs ardal ddydd Iau i tsiecio'r rhwymyn — does dim angen i chi wneud dim byd, mi ddaw hi i'r tŷ.",
  "And the district nurse will come on Thursday to check the dressing, you don't need to do anything, she'll come to the house.",
  [B("mi ddaw'r nyrs ardal ddydd Iau i tsiecio'r rhwymyn", "the district nurse will come on Thursday to check the dressing",
     [willCome(), Q("y nyrs ardal", "the district nurse", null, "said 'ddaw'r nyrs ardal'"),
      Q("ddydd Iau", "on Thursday", "dydd Iau", "met softened ('on' a day); introduced unmutated"),
      Q("i tsiecio", "to check", null, "scene 4's tsiecio (check) after i"), Q("y rhwymyn", "the dressing", null, "said 'tsiecio'r rhwymyn'")],
     ["the district nurse will come", "the district nurse will come on Thursday", "the district nurse will come on Thursday to check", "the district nurse will come on Thursday to check the dressing"]),
   B("does dim angen i chi wneud dim byd", "you don't need to do anything",
     [Q("does dim angen i chi", "you don't need", null, "kept whole: scene 10's 'dim angen' (no need) with 'does' and 'i chi'"),
      Q("wneud", "do", "gwneud", "met as 'wneud' after 'i chi'; introduced unmutated"), R("nothing", "dim byd", "the chain says 'anything', after a negative")],
     ["you don't need to do", "you don't need to do anything"]),
   B("mi ddaw hi i'r tŷ", "she'll come to the house",
     [willCome(), Q("hi", "she"), Q("i'r tŷ", "to the house")], ["she'll come", "she'll come to the house"])],
  ["3 builds at the dash and the comma.", "'Ac' (and) is left out of the first build: the chain would start 'and will come'.",
   "English 'will come' (pod 'will call') and 'she'll come' (pod 'she'll just come'): no 'jesd' in the Welsh."]);

add("07", "SC12-F01-S05", "Reit 'ta, Mrs Hughes — cymrwch ofal ohonoch chi'ch hun.", "Right then, Mrs Hughes, take care of yourself.",
  [B("Reit 'ta", "Right then", [R("right then")], []),
   B("cymrwch ofal ohonoch chi'ch hun", "take care of yourself",
     [Q("cymrwch ofal ohonoch chi'ch hun", "take care of yourself", null, "kept whole: an idiom; 'cymrwch' stays inside it, as 'cymrwch eich amser' (scene 9)")], [])],
  ["The name 'Mrs Hughes' is left out of the builds.", "2 builds either side of the name."]);
add("08", "SC12-F01-S05", "A dim cario dim byd trwm am bythefnos.", "And no carrying anything heavy for two weeks.",
  [B("A dim cario dim byd trwm am bythefnos", "And no carrying anything heavy for two weeks",
     [R("and", "a", "'a' before a consonant"), Q("dim cario", "no carrying", null, "kept whole like 'dim gorwneud hi' (scene 9)"),
      R("nothing", "dim byd", "the chain says 'anything', after a negative"), Q("trwm", "heavy"),
      Q("am bythefnos", "for two weeks", null, "contains its trigger: am softens pythefnos")],
     ["and no carrying", "and no carrying anything", "and no carrying anything heavy", "and no carrying anything heavy for two weeks"])]);

add("09", "SC12-F02-S01", "Dyma'ch moddion chi.", "Here's your medicine.", [yourMedicine()]);
add("10", "SC12-F02-S01", "Un yn y bore, un gyda'r nos, efo bwyd.", "One in the morning, one at night, with food.", [doses()], ["Word for word 12.02: a revisit."]);
add("11", "SC12-F02-S01", "Unrhyw gwestiynau?", "Any questions?", [anyQuestions()]);

add("12", "SC12-F02-S03", "Os anghofiwch chi, cymrwch yr un nesa ar yr amser arferol.", "If you forget, take the next one at the usual time.",
  [B("Os anghofiwch chi", "If you forget", [R("if"), Q("anghofiwch chi", "you forget", null, "the 'os' form of anghofio (forget)")], ["if you forget"]),
   B("cymrwch yr un nesa ar yr amser arferol", "take the next one at the usual time",
     [Q("cymrwch yr un nesa", "take the next one", null, "kept whole: 'take' alone is cymryd (scene 3)"), R("on", "ar", "the chain says 'at'"),
      Q("yr amser arferol", "the usual time", null, "kept whole: scene 3's amser (time) with arferol (usual)")],
     ["take the next one at", "take the next one at the usual time"])],
  ["2 builds at the comma.", "English 'the usual time' (pod 'the normal time'): arferol is usual; normal (scene 11) is normal."]);
add("13", "SC12-F02-S03", "Peidiwch byth â dyblu.", "Never double up.",
  [B("Peidiwch byth â dyblu", "Never double up",
     [Q("peidiwch byth â", "never", null, "kept whole: scene 4's 'peidiwch â' (don't) with byth (ever) inside it"), Q("dyblu", "double up")], ["never double up"])]);
add("14", "SC12-F02-S03", "Mae 'na daflen yn y bocs sy'n deud yr un peth.", "There's a leaflet in the box that says the same.",
  [B("Mae 'na daflen yn y bocs sy'n deud yr un peth", "There's a leaflet in the box that says the same",
     [R("there's"), leaflet("daflen", "a leaflet", "taflen", "met as 'daflen' after 'mae 'na'; introduced unmutated"),
      Q("yn y bocs", "in the box"), Q("sy'n deud", "that says", null, "scene 1's deud (say) after sy'n"), Q("yr un peth", "the same")],
     ["there's a leaflet", "there's a leaflet in the box", "there's a leaflet in the box that says", "there's a leaflet in the box that says the same"])],
  ["English 'leaflet' all through the scene (pod 'leaflet' here, 'sheet' later): taflen is a leaflet."]);

add("15", "SC12-F02-S05", "Da iawn.", "Very good.", [B("Da iawn", "Very good", [R("good"), R("very")], ["very good"])], ["Word for word scene 9's 9.04: a revisit."]);
add("16", "SC12-F02-S05", "Ac mi ddaw'r llythyr dilynol drwy'r post — ffoniwch ni os nad ydy o yma o fewn pythefnos.",
  "And the follow-up letter will come through the post, phone us if it's not here within two weeks.",
  [B("mi ddaw'r llythyr dilynol drwy'r post", "the follow-up letter will come through the post",
     [willCome(), Q("y llythyr dilynol", "the follow-up letter", null, "said 'ddaw'r llythyr dilynol'"), R("through"), thePost()],
     ["the follow-up letter will come", "the follow-up letter will come through", "the follow-up letter will come through the post"]),
   B("ffoniwch ni os nad ydy o yma o fewn pythefnos", "phone us if it's not here within two weeks",
     [Q("ffoniwch", "phone", null, "'ring' is canwch, for the bell (scene 3); ffoniwch is to phone"), R("us"), R("if not"), R("here"),
      Q("o fewn pythefnos", "within two weeks")],
     ["phone us", "phone us if it's not", "phone us if it's not here", "phone us if it's not here within two weeks"])],
  ["2 builds at the dash.", "'Ac' (and) is left out of the first build, as in 12.06.", "English 'phone us' (pod 'ring us')."]);

add("17", "SC12-F03-S01", "Dyma'ch moddion chi a'ch taflen ryddhau.", "Here's your medicine and your discharge leaflet.",
  [B("Dyma'ch moddion chi a'ch taflen ryddhau", "Here's your medicine and your discharge leaflet",
     [R("here's"), R("your", "eich", "said 'Dyma'ch'"), medicine(), R("and", "a", "said 'a'ch'"), R("your", "eich", "said 'a'ch'"),
      Q("taflen ryddhau", "discharge leaflet", null, "taflen (leaflet) with rhyddhau (release), softened after it")],
     ["here's your", "here's your medicine", "here's your medicine and", "here's your medicine and your", "here's your medicine and your discharge leaflet"])],
  ["English 'discharge leaflet' (pod 'discharge sheet')."]);
add("18", "SC12-F03-S01", "Unrhyw gwestiynau cyn i chi fynd?", "Any questions before you go?", [anyQuestionsBefore()], ["Word for word 12.04: a revisit."]);

add("19", "SC12-F03-S03", "Mae'r cwbl ar y daflen 'ma, ylwch.", "It's all on this leaflet, look.",
  [B("Mae'r cwbl ar y daflen 'ma, ylwch", "It's all on this leaflet, look",
     [Q("mae'r cwbl", "it's all", null, "kept whole: scene 11's 'y cwbl' (all) with mae"), R("on"),
      leaflet("y daflen 'ma", "this leaflet", null, "contains its trigger: y softens taflen"), R("look")],
     ["it's all on", "it's all on this leaflet", "it's all on this leaflet, look"])],
  ["English 'leaflet' (pod 'sheet')."]);
add("20", "SC12-F03-S03", "Mae rhif y ward yn fan'ma, eich meddyg teulu chi, a 111 y tu allan i oriau.", "The ward number's right here, your GP, and 111 for out of hours.",
  [B("Mae rhif y ward yn fan'ma", "The ward number's right here",
     [Q("mae rhif y ward", "the ward number is", null, "kept whole like 'mae'r staff nos' (scene 11)"),
      Q("yn fan'ma", "right here", null, "'here' alone is yma (scene 1); fan'ma is the spot pointed at, the twin of fan'na")],
     ["the ward number's right here"]),
   B("eich meddyg teulu chi", "your GP", [R("your"), Q("meddyg teulu chi", "GP", null, "the chi goes with eich")], ["your GP"]),
   B("y tu allan i oriau", "out of hours", [Q("y tu allan i oriau", "out of hours", null, "kept whole: a set phrase; contains its trigger")], [])],
  ["3 builds at the commas.", "'a 111' is left out of the builds: the number is in figures (see the flag)."]);
add("21", "SC12-F03-S03", "Os ydy hi'n boen yn y frest neu os fedrwch chi ddim anadlu, 999 amdani — dim oedi.",
  "If it's chest pain or you can't breathe, it's 999, no hesitating.",
  [B("Os ydy hi'n boen yn y frest", "If it's chest pain",
     [Q("os ydy hi", "if it's", null, "kept whole: 'it's' alone is 'mae o' (scene 3)"), Q("yn boen yn y frest", "chest pain", null, "kept whole; contains its trigger: yn softens poen, y softens brest")],
     ["if it's chest pain"]),
   B("neu os fedrwch chi ddim anadlu", "or if you can't breathe",
     [R("or"), R("if"), R("you can't"), Q("anadlu", "breathe")],
     ["or if", "or if you can't", "or if you can't breathe"]),
   B("dim oedi", "no hesitating", [Q("dim oedi", "no hesitating", null, "kept whole like 'dim angen' (no need)")], [])],
  ["3 builds.", "'999 amdani' is left out of the builds: the number is in figures (see the flag)."]);

add("22", "SC12-F03-S05", "Rhowch y daflen yn rhywle y gwelwch chi'ch dau hi.", "Put the leaflet somewhere you'll both see it.",
  [B("Rhowch y daflen yn rhywle y gwelwch chi'ch dau hi", "Put the leaflet somewhere you'll both see it",
     [Q("rhowch y daflen", "put the leaflet", null, "kept whole: 'put' alone is rhoi (scene 11); contains its trigger"),
      Q("yn rhywle", "somewhere"), Q("y gwelwch chi'ch dau hi", "you'll both see it", null, "kept whole: 'chi'ch dau' is 'you two'")],
     ["put the leaflet somewhere", "put the leaflet somewhere you'll both see it"])],
  ["English 'leaflet' (pod 'sheet')."]);
add("23", "SC12-F03-S05", "Ac rydach chi wedi gneud yn dda iawn — ffwrdd â chi adra rŵan.", "And you've done very well, off you go home now.",
  [B("Ac rydach chi wedi gneud yn dda iawn", "And you've done very well",
     [R("and"), Q("rydach chi wedi gneud", "you've done", null, "kept whole; 'gneud' as the pod has it (spoken)"), Q("yn dda", "well", null, "da (good) softened after yn"), R("very")],
     ["and you've done", "and you've done well", "and you've done very well"]),
   B("ffwrdd â chi adra rŵan", "off you go home now",
     [Q("ffwrdd â chi", "off you go", null, "the twin of scene 9's 'ffwrdd â ni' (off we go)"), R("home"), R("now")],
     ["off you go home", "off you go home now"])],
  ["2 builds at the dash."]);

flag("gender-fixed", "SC12-F01-S05", "English 'Mr Hughes' -> 'Mrs Hughes' (Welsh likewise). English queued for re-voicing (ops/health-pod-english-revoice/north-english-approved.json); the Welsh is #917's approved swap, taken when the booth take is filed.");
flag("gender-fixed", "SC12-F03-S04", "English 'My wife will remember' -> 'My husband will remember' (Welsh 'fy ngwraig' -> 'fy ngŵr'). English queued for re-voicing (ops/health-pod-english-revoice/north-english-approved.json); the Welsh is #917's approved swap, taken when the booth take is filed.");
flag("other", "SC12-F03-S03", "111 and 999 are in figures in the pod, so they are left out of the builds; the rest of each sentence is built.");

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
