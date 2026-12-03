#!/usr/bin/env node
// author-scene16.cjs: the hand-authored scene 16 proposal (North health pod, cym_n_for_eng, pod "health"): the GP's
// medicines and allergies questions. The Doctor's 9 lines practised (the GP Patient's 9 listened to). Shaped like
// author-scene2.cjs, built with scene-lib.cjs on every earlier scene. Text only.   node author-scene16.cjs [scene16-proposed.json]
"use strict";
const A = require("./scene-lib.cjs").scene(16);
const { P, R, B, dupe, add, flag } = A;

const GLOSS = {};
const glossOffer = {};

const X = {
  foddion: P("foddion", "medicine", "moddion", "met as 'foddion' after 'unrhyw'; introduced unmutated"),
  alergeddau: P("alergeddau", "allergies"),
};

const takingMeds = () => B("Ydach chi'n cymryd unrhyw foddion ar y funud?", "Are you taking any medicine at the moment?",
  [R("are you"), P("yn cymryd", "taking", null, "said 'chi'n cymryd'"), R("any"), X.foddion, R("at the moment")],
  ["are you taking", "are you taking any", "are you taking any medicine", "are you taking any medicine at the moment?"]);
const allergies = () => B("Unrhyw alergeddau dach chi'n gwybod amdanyn nhw?", "Any allergies you know about?",
  [R("any"), X.alergeddau, P("dach chi'n gwybod", "you know", null, "kept whole: 'dach chi' is 'you are', with 'yn gwybod' it is 'you know'"),
   P("amdanyn nhw", "about them")],
  ["any allergies", "any allergies you know", "any allergies you know about?"]);

// ---- SC16-F01-S01 ----
add("01", "SC16-F01-S01", "Ydach chi'n cymryd unrhyw foddion ar y funud?", "Are you taking any medicine at the moment?", [takingMeds()],
  ["One build of 5.", "Pod English 'medication'."]);
add("02", "SC16-F01-S01", "Unrhyw beth dros y cownter?", "Anything over the counter?",
  [B("Unrhyw beth dros y cownter?", "Anything over the counter?", [P("unrhyw beth", "anything"), P("dros y cownter", "over the counter")],
     ["anything over the counter?"])], []);
add("03", "SC16-F01-S01", "Unrhyw alergeddau dach chi'n gwybod amdanyn nhw?", "Any allergies you know about?", [allergies()],
  ["Welsh says 'about them': the English drops it.", "Pod English 'that you know of'."]);

// ---- SC16-F01-S03 ----
add("04", "SC16-F01-S03", "Amlodipine, dyna hi.", "Amlodipine, that's the one.",
  [B("dyna hi", "that's the one", [P("dyna hi", "that's the one", null, "'hi' is the tablet (feminine)")], [])],
  ["The drug name is left out of the build (like a bare name)."]);

add("05", "SC16-F01-S03", "Ac ydach chi'n ei chymryd hi bob dydd?", "And are you taking it every day?",
  [B("Ac ydach chi'n ei chymryd hi bob dydd?", "And are you taking it every day?",
     [P("ac", "and"), R("are you"), P("yn ei chymryd hi", "taking it", null, "'hi' is the tablet; 'ei' before it changes cymryd to chymryd"),
      R("every day", "bob dydd", "said 'bob dydd' (scene 1)")],
     ["and are you", "and are you taking it", "and are you taking it every day?"])],
  ["One build of 4.", "Pod English 'And you're taking it every day?'; the Welsh asks it as a question."]);

add("06", "SC16-F01-S03", "Dim traffarth efo hi?", "No trouble with it?",
  [B("Dim traffarth efo hi?", "No trouble with it?",
     [R("not", null, "here 'no'"), R("trouble", "traffarth", "said 'traffarth', the spoken form of scene 1's 'trafferth'"), P("efo hi", "with it", null, "'hi' is the tablet")],
     ["no trouble", "no trouble with it?"])],
  ["One build of 3.", "The pod writes 'traffarth' (scene 1 taught 'trafferth'); built as the pod has it."]);

// ---- SC16-F01-S05 ----
add("07", "SC16-F01-S05", "Da iawn.", "Very good.", [B("Da iawn", "Very good", [R("good"), R("very")], ["very good"])], ["Scene 1's 'Da iawn': a revisit."]);

add("08", "SC16-F01-S05", "Reit — mae gen i bob dim dw i ei angen.", "Right, I've got everything I need.",
  [B("Reit — mae gen i bob dim dw i ei angen", "Right, I've got everything I need",
     [R("right"), R("I've got"), R("everything"), R("I need", "dw i ei angen", "with 'ei' (it): 'that I need'")],
     ["right, I've got", "right, I've got everything", "right, I've got everything I need"])],
  ["One build of 4, every piece met."]);

add("09", "SC16-F01-S05", "Dewch i ni gael golwg arnoch chi.", "Let's have a look at you.",
  [B("Dewch i ni gael golwg arnoch chi", "Let's have a look at you", [R("let's have"), R("a look"), R("at you")],
     ["let's have a look", "let's have a look at you"])],
  ["Scene 1's 29 without 'Rŵan 'ta': its own build, every piece met."]);

// ---- SC16-F02-S01 ----
add("10", "SC16-F02-S01", "Unrhyw alergeddau dach chi'n gwybod amdanyn nhw?", "Any allergies you know about?", [dupe(allergies(), "16.03a")],
  ["Word for word 3: a revisit."]);
add("11", "SC16-F02-S01", "Unrhyw foddion dach chi'n eu cymryd?", "Any medicine you're taking?",
  [B("Unrhyw foddion dach chi'n eu cymryd?", "Any medicine you're taking?",
     [R("any"), X.foddion, P("dach chi'n eu cymryd", "you're taking", null, "kept whole; 'eu' (them) is not said in English")],
     ["any medicine", "any medicine you're taking?"])],
  ["One build of 3, 'foddion' from 1."]);

// ---- SC16-F02-S03 ----
add("12", "SC16-F02-S03", "Brech penisilin — dw i'n rhoi hynny mewn llythrennau bras ar eich cofnod chi rŵan.",
  "Penicillin rash, I'm putting that in big letters on your record now.",
  [B("Brech penisilin", "Penicillin rash", [P("brech", "rash"), P("penisilin", "penicillin")], ["penicillin rash"]),
   B("dw i'n rhoi hynny mewn llythrennau bras", "I'm putting that in big letters",
     [P("dw i'n rhoi hynny", "I'm putting that", null, "kept whole: 'that' alone is 'honno' (scene 15)"), P("mewn llythrennau bras", "in big letters")],
     ["I'm putting that in big letters"]),
   B("ar eich cofnod chi rŵan", "on your record now", [R("on"), R("your"), P("cofnod chi", "record", null, "chi goes with eich, not said in English"), R("now")],
     ["on your", "on your record", "on your record now"])],
  ["3 builds at the dash and before 'ar'.", "Welsh says 'rash penicillin': the English is 'penicillin rash'."]);

add("13", "SC16-F02-S03", "Be'n union sy'n digwydd?", "What happens exactly?",
  [B("Be'n union sy'n digwydd?", "What happens exactly?", [P("be'n union", "what exactly"), P("sy'n digwydd", "happens")], ["what happens exactly?"])],
  []);

add("14", "SC16-F02-S03", "Dim ond y frech, neu unrhyw chwyddo, unrhyw drafferth anadlu?", "Only the rash, or any swelling, any trouble breathing?",
  [B("Dim ond y frech", "Only the rash", [R("only"), P("y frech", "the rash", null, "contains its trigger: 'y' softens brech (a feminine word)")], ["only the rash"]),
   B("neu unrhyw chwyddo, unrhyw drafferth anadlu?", "or any swelling, any trouble breathing?",
     [R("or"), R("any"), P("chwyddo", "swelling"), R("any"), R("trouble"), P("anadlu", "breathing")],
     ["or any", "or any swelling", "or any swelling, any", "or any swelling, any trouble", "or any swelling, any trouble breathing?"])],
  ["2 builds at the first comma.", "Pod English 'just the rash'; 'dim ond' is 'only' (scene 6)."]);

// ---- SC16-F02-S05 ----
add("15", "SC16-F02-S05", "Mae hynna wedi'i nodi.", "That's been noted.",
  [B("Mae hynna wedi'i nodi", "That's been noted", [R("that's"), P("wedi'i nodi", "been noted")], ["that's been noted"])], ["Pod English 'That's noted'."]);

add("16", "SC16-F02-S05", "Mae o'n golygu bod 'na un neu ddau wrthfiotig y byddwn ni'n eu hosgoi — a digon o rai eraill y medrwn ni eu defnyddio'n saff.",
  "It means there are one or two antibiotics that we'll avoid, and plenty of others we can use safely.",
  [B("Mae o'n golygu", "It means", [R("it's", null, "with 'yn golygu': 'it means'"), P("yn golygu", "means", null, "said 'o'n golygu'")], ["it means"]),
   B("bod 'na un neu ddau wrthfiotig", "there are one or two antibiotics",
     [P("bod 'na", "there are", null, "after 'golygu': 'that there are'"), R("one"), R("or"), P("ddau", "two", "dau", "met as 'ddau' after 'neu'; introduced unmutated"),
      P("wrthfiotig", "antibiotics", "gwrthfiotig", "met as 'wrthfiotig' after 'dau'; introduced unmutated (Welsh keeps it singular after a number)")],
     ["there are one", "there are one or", "there are one or two", "there are one or two antibiotics"]),
   B("y byddwn ni'n eu hosgoi", "that we'll avoid",
     [P("y byddwn ni", "that we'll"), P("yn eu hosgoi", "avoid", null, "said 'ni'n eu hosgoi'; 'eu' (them) before it adds the h")],
     ["that we'll avoid"]),
   B("a digon o rai eraill", "and plenty of others",
     [P("a digon o", "and plenty of"), P("rai eraill", "others", "rhai eraill", "met as 'rai eraill' after 'o'; introduced unmutated")],
     ["and plenty of others"]),
   B("y medrwn ni eu defnyddio'n saff", "we can use safely",
     [R("we can"), P("eu defnyddio", "use them", null, "'eu' before it is 'them'"), P("yn saff", "safely", null, "said 'defnyddio'n saff'")],
     ["we can use them", "we can use them safely"])],
  ["5 builds: after 'golygu', before each 'y' and at the dash.", "Pod English 'antibiotics' (Welsh singular after 'dau')."]);

// ---- SC16-F03-S01 ----
add("17", "SC16-F03-S01", "Ydach chi'n cymryd unrhyw foddion ar y funud?", "Are you taking any medicine at the moment?", [dupe(takingMeds(), "16.01a")],
  ["Word for word 1: a revisit."]);

// ---- SC16-F03-S03 ----
add("18", "SC16-F03-S03", "Mae hynny'n iawn — oes gynnoch chi'r rhestr ailadrodd efo chi?", "That's okay, have you got the repeat list with you?",
  [B("Mae hynny'n iawn", "That's okay", [P("mae hynny'n iawn", "that's okay", null, "the statement form of scene 13's 'ydy hynny'n iawn'")], []),
   B("oes gynnoch chi'r rhestr ailadrodd efo chi?", "have you got the repeat list with you?",
     [R("have you got"), P("y rhestr ailadrodd", "the repeat list", null, "said 'gynnoch chi'r rhestr'"), R("with you")],
     ["have you got the repeat list", "have you got the repeat list with you?"])],
  ["2 builds at the dash.", "Pod English 'That's alright'."]);

// ---- SC16-F03-S05 ----
add("19", "SC16-F03-S05", "Mae'r rhestr yna'n aur — gadwch i mi ei chopïo hi i mewn.", "That list is gold, let me copy it in.",
  [B("Mae'r rhestr yna'n aur", "That list is gold", [P("mae'r rhestr yna", "that list is"), P("yn aur", "gold", null, "said 'yna'n aur'")], ["that list is gold"]),
   B("gadwch i mi ei chopïo hi i mewn", "let me copy it in",
     [R("let me"), P("ei chopïo hi", "copy it", null, "'hi' is the list; 'ei' before it changes copïo to chopïo"), R("in")],
     ["let me copy it", "let me copy it in"])],
  ["2 builds at the dash."]);

add("20", "SC16-F03-S05", "Wedyn mae gen i bob dim, ac mi fedrwn ni gael golwg arnoch chi.", "After that I've got everything, and we can have a look at you.",
  [B("Wedyn mae gen i bob dim", "After that I've got everything", [R("after that"), R("I've got"), R("everything")],
     ["after that, I've got", "after that, I've got everything"]),
   B("ac mi fedrwn ni gael golwg arnoch chi", "and we can have a look at you",
     [P("ac mi fedrwn ni", "and we can"), P("gael", "have", "cael", "met as 'gael' after 'fedrwn ni'; introduced unmutated"), R("a look"), R("at you")],
     ["and we can have", "and we can have a look", "and we can have a look at you"])],
  ["2 builds at the comma.", "Pod English 'Then'; 'wedyn' is 'after that' (scene 15)."]);

flag("pod-text", "SC16-F01-S03", "'Dim traffarth efo hi?' spells it 'traffarth'; scene 1 has 'trafferth'. Built as the pod has it (a spoken form). If it should be 'trafferth', it is a text-only fix, the take is kept.");

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
