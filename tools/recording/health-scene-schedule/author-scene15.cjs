#!/usr/bin/env node
// author-scene15.cjs: the hand-authored scene 15 proposal (North health pod, cym_n_for_eng, pod "health"): the GP's
// history questions. The Doctor's 9 lines practised (the GP Patient's 9 listened to). Shaped like author-scene2.cjs,
// built with scene-lib.cjs on every earlier scene. Text only.   node author-scene15.cjs [scene15-proposed.json]
"use strict";
const A = require("./scene-lib.cjs").scene(15);
const { P, R, B, dupe, add, flag } = A;

const GLOSS = {
  "that|honno": ["meaning a feminine thing, like the pain", "'that' has more than one Welsh form (hwnna, honno, hynny); this one points back to 'y boen'"],
};
const glossOffer = {};

const X = {
  pryd: P("pryd", "when"),
  un: P("un", "one"),
};

const whenStart = () => B("Pryd ddechreuodd o?", "When did it start?",
  [X.pryd, R("started"), R("it")], ["when started", "when did it start?"]);
const thereAllTime = () => B("Ydy o yna drwy'r amser", "Is it there all the time",
  [P("ydy o yna", "is it there", null, "kept whole: 'is it' alone is 'ydy hi' (scene 5)"), P("drwy'r amser", "all the time")],
  ["is it there all the time"]);
const comeAndGo = () => B("'ta ydy o'n mynd ac yn dod?", "or is it coming and going?",
  [P("'ta ydy o", "or is it", null, "'ta here joins two questions; 'or' alone is 'neu' (scene 13)"),
   P("yn mynd ac yn dod", "coming and going", null, "kept whole: Welsh says 'going and coming'")],
  ["or is it coming and going?"]);
const betterWorse = () => B("Oes 'na rywbeth yn ei neud o'n well neu'n waeth?", "Is there anything making it better or worse?",
  [R("is there"), R("something", "rywbeth", "met as 'rywbeth' after 'oes 'na' (scene 2)"), P("yn ei neud o", "making it", null, "said 'rywbeth yn ei neud o'"),
   R("better", null, "said 'o'n well'"), R("or"), R("worse", null, "said 'neu'n waeth'")],
  ["is there anything", "is there anything making it", "is there anything making it better", "is there anything making it better or", "is there anything making it better or worse?"]);

// ---- SC15-F01-S01 ----
add("01", "SC15-F01-S01", "Pryd ddechreuodd o?", "When did it start?", [whenStart()],
  ["Welsh says 'when started it', so the chain is authored English."]);
add("02", "SC15-F01-S01", "Ydy o yna drwy'r amser, 'ta ydy o'n mynd ac yn dod?", "Is it there all the time, or is it coming and going?",
  [thereAllTime(), comeAndGo()],
  ["2 builds at the comma.", "Pod English 'or does it come and go?'; the Welsh is 'or is it going and coming?'."]);
add("03", "SC15-F01-S01", "Oes 'na rywbeth yn ei neud o'n well neu'n waeth?", "Is there anything making it better or worse?", [betterWorse()],
  ["One build of 6, every piece but 'yn ei neud o' met.", "Pod English 'Does anything make it better or worse?'."]);

// ---- SC15-F01-S03 ----
add("04", "SC15-F01-S03", "A phan mae o ar ei waetha, pa mor ddrwg — un i ddeg?", "And when it's at its worst, how bad, one to ten?",
  [B("A phan mae o ar ei waetha", "And when it's at its worst",
     [P("a phan", "and when", null, "contains its trigger: 'a' changes pan to phan"), R("it's"), P("ar ei waetha", "at its worst")],
     ["and when it's", "and when it's at its worst"]),
   B("pa mor ddrwg — un i ddeg?", "how bad, one to ten?",
     [P("pa mor ddrwg", "how bad"), X.un, R("to ten")], ["how bad, one", "how bad, one to ten?"])],
  ["2 builds at the comma."]);

add("05", "SC15-F01-S03", "Ydy o wedi'ch stopio chi rhag gneud rhywbeth?", "Has it stopped you from doing anything?",
  [B("Ydy o wedi'ch stopio chi rhag gneud rhywbeth?", "Has it stopped you from doing anything?",
     [P("ydy o wedi", "has it"), P("eich stopio chi", "stopped you", null, "said 'wedi'ch stopio chi'; Welsh wraps you round it"),
      P("rhag gneud", "from doing"), R("something")],
     ["has it stopped you", "has it stopped you from doing", "has it stopped you from doing anything?"])],
  ["One build of 4.", "'rhywbeth' is 'something'; in the question the English says 'anything'."]);

add("06", "SC15-F01-S03", "Gwaith, cysgu, y grisiau?", "Work, sleep, the stairs?",
  [B("Gwaith, cysgu, y grisiau?", "Work, sleep, the stairs?", [P("gwaith", "work"), P("cysgu", "sleep"), P("y grisiau", "the stairs")],
     ["work, sleep", "work, sleep, the stairs?"])],
  ["One build of 3."]);

// ---- SC15-F01-S05 ----
add("07", "SC15-F01-S05", "Mae hynna'n help mawr.", "That's a big help.",
  [B("Mae hynna'n help mawr", "That's a big help", [R("that's"), P("yn help", "a help", null, "said 'hynna'n help'"), R("big")],
     ["that's a help", "that's a big help"])],
  ["Welsh says 'help big', so C2 is 'a big help'.", "Pod English 'That's really helpful'."]);

add("08", "SC15-F01-S05", "Un peth arall — ydach chi wedi cael rhywbeth fel hyn o'r blaen?", "One more thing, have you had anything like this before now?",
  [B("Un peth arall", "One more thing", [P("un peth", "one thing"), R("another")], ["one more thing"]),
   B("ydach chi wedi cael rhywbeth fel hyn o'r blaen?", "have you had anything like this before now?",
     [R("are you", null, "with 'wedi': 'have you'"), P("wedi cael", "had"), R("something"), P("fel hyn", "like this"), P("o'r blaen", "before now", null, "'before' alone is 'cyn' (19)")],
     ["have you had", "have you had anything", "have you had anything like this", "have you had anything like this before now?"])],
  ["2 builds at the dash.", "Welsh says 'one thing other': the English is 'one more thing'."]);

// ---- SC15-F02-S01 ----
add("09", "SC15-F02-S01", "Pryd ddechreuodd o?", "When did it start?", [dupe(whenStart(), "15.01a")], ["Word for word 1: a revisit."]);
add("10", "SC15-F02-S01", "Oes 'na rywbeth yn ei neud o'n well neu'n waeth?", "Is there anything making it better or worse?",
  [dupe(betterWorse(), "15.03a")], ["Word for word 3: a revisit."]);

// ---- SC15-F02-S03 ----
add("11", "SC15-F02-S03", "Pwynt da — dewch i ni eu cymryd nhw un ar y tro.", "Good point, let's take them one at a time.",
  [B("Pwynt da", "Good point", [P("pwynt", "point"), R("good")], ["good point"]),
   B("dewch i ni eu cymryd nhw un ar y tro", "let's take them one at a time",
     [P("dewch i ni eu cymryd nhw", "let's take them", null, "kept whole: 'let's' alone is 'gadewch i ni' (scene 1)"), X.un, P("ar y tro", "at a time")],
     ["let's take them one", "let's take them one at a time"])],
  ["2 builds at the dash.", "Welsh says 'point good': the English is 'good point'."]);

add("12", "SC15-F02-S03", "Y boen gynta.", "The pain first.",
  [B("Y boen gynta", "The pain first", [R("the pain"), R("first")], ["the pain first"])], ["Both pieces met."]);

add("13", "SC15-F02-S03", "Pryd ddechreuodd honno?", "When did that start?",
  [B("Pryd ddechreuodd honno?", "When did that start?", [X.pryd, R("started"), P("honno", "that")], ["when started", "when did that start?"])],
  ["'honno' is 'that' for a feminine thing (the pain): on the gloss list.", "Pod English 'When did that begin?'."]);

// ---- SC15-F02-S05 ----
add("14", "SC15-F02-S05", "Mae hynna'n wahaniaeth defnyddiol.", "That's a useful difference.",
  [B("Mae hynna'n wahaniaeth defnyddiol", "That's a useful difference",
     [R("that's"), P("yn wahaniaeth", "a difference", null, "contains its trigger: 'yn' softens gwahaniaeth"),
      R("useful", "defnyddiol", "after a noun, no 'yn'")],
     ["that's a difference", "that's a useful difference"])],
  ["Welsh says 'difference useful', so C2 is 'a useful difference'.", "Pod English 'distinction'."]);

add("15", "SC15-F02-S05", "Oes 'na fod colli pwysau, unrhyw wres, chwysu yn y nos?", "Any weight loss, any fever, sweating at night?",
  [B("colli pwysau, unrhyw wres", "losing weight, any fever",
     [P("colli pwysau", "losing weight"), R("any"), P("wres", "fever", "gwres", "met as 'wres' after 'unrhyw'; introduced unmutated")],
     ["losing weight, any", "losing weight, any fever"]),
   B("chwysu yn y nos", "sweating at night", [P("chwysu", "sweating"), P("yn y nos", "at night")], ["sweating at night"])],
  ["2 builds at the second comma.", "'Oes 'na fod' is left out of the builds until the pod line is fixed (see the pod-text note)."]);
flag("pod-text", "SC15-F02-S05", "'Oes 'na fod colli pwysau' doesn't read right (a word missing). Proposed: 'Ydach chi wedi colli pwysau, wedi cael unrhyw wres, chwysu yn y nos?' or 'Oes 'na golli pwysau wedi bod …'. Its builds leave 'Oes 'na fod' out until it is fixed; a fix needs a re-record.");

// ---- SC15-F03-S01 ----
add("16", "SC15-F03-S01", "Pryd ddechreuodd o?", "When did it start?", [dupe(whenStart(), "15.01a")], ["Word for word 1: a revisit."]);
add("17", "SC15-F03-S01", "Ydy o yna drwy'r amser, 'ta ydy o'n mynd ac yn dod?", "Is it there all the time, or is it coming and going?",
  [dupe(thereAllTime(), "15.02a"), dupe(comeAndGo(), "15.02b")], ["Word for word 2: revisits."]);

// ---- SC15-F03-S03 ----
add("18", "SC15-F03-S03", "Mae bras yn iawn.", "Roughly is fine.",
  [B("Mae bras yn iawn", "Roughly is fine", [P("mae bras", "roughly is", null, "'bras' is rough, approximate"), P("yn iawn", "fine")], ["roughly is fine"])],
  ["One build of 2."]);

add("19", "SC15-F03-S03", "Oedd o yna adeg y Nadolig, deudwch?", "Was it there at Christmas, say?",
  [B("Oedd o yna adeg y Nadolig, deudwch?", "Was it there at Christmas, say?",
     [P("oedd o yna", "was it there"), P("adeg y Nadolig", "at Christmas"), R("tell", null, "scene 14's 'deudwch', here 'say'")],
     ["was it there at Christmas", "was it there at Christmas, say?"])],
  ["One build of 3."]);

add("20", "SC15-F03-S03", "Cyn yr haf?", "Before the summer?",
  [B("Cyn yr haf?", "Before the summer?", [P("cyn", "before"), P("yr haf", "the summer")], ["before the summer?"])], []);

// ---- SC15-F03-S05 ----
add("21", "SC15-F03-S05", "Mae hynna'n fy helpu i fwy nag y basach chi'n feddwl.", "That helps me more than you'd think.",
  [B("Mae hynna'n fy helpu i fwy nag y basach chi'n feddwl", "That helps me more than you'd think",
     [R("that's", null, "with 'yn fy helpu i': 'that helps me'"), P("yn fy helpu i", "helps me", null, "said 'hynna'n fy helpu i'"),
      P("fwy", "more", "mwy", "met as 'fwy' (softened as an adverb); introduced unmutated"),
      P("nag y basach chi'n feddwl", "than you'd think", null, "kept whole: 'than' alone is 'na' (scene 5)")],
     ["that helps me", "that helps me more", "that helps me more than you'd think"])],
  ["One build of 4."]);

add("22", "SC15-F03-S05", "Gadwch i mi ofyn chydig mwy, wedyn mi gymra i olwg iawn.", "Let me ask a little more, after that I'll take a proper look.",
  [B("Gadwch i mi ofyn chydig mwy", "Let me ask a little more", [R("let me"), R("ask"), R("a little more")], ["let me ask", "let me ask a little more"]),
   B("wedyn mi gymra i olwg iawn", "after that I'll take a proper look",
     [P("wedyn", "after that"), P("mi gymra i", "I'll take"), R("a look", "olwg", "met as 'olwg' after 'gymra i'"),
      P("iawn", "proper", null, "after a noun 'iawn' is 'proper'")],
     ["after that, I'll take", "after that, I'll take a look", "after that, I'll take a proper look"])],
  ["2 builds at the comma.", "Pod English 'a few more'; the Welsh 'chydig mwy' is 'a little more' (scene 14)."]);

module.exports = { out: A.main({ GLOSS, glossOffer, EXACT_INTROS: {} }, module) };
