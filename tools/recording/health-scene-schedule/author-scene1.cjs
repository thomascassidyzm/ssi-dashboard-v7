// piece: [cy (as in sentence), en, gloss, introCy?(standalone form if it differs), note?]
const P=(cy,en,gloss,intro,note)=>({cy,en,gloss,...(intro?{introCy:intro}:{}),...(note?{note}:{})});
const B=(id,cy,en,pieces,chains,extra={})=>({id,cy,en,pieces,chains,...extra});
// shared pieces (ZUT: one English -> one Welsh, reuse the same object everywhere)
const X={
 dwIDysgu:P("dw i'n dysgu","I'm learning","talking about yourself, something you're doing these days"),
 cymraeg:P("Cymraeg","Welsh","the language"),
 arYFunud:P("ar y funud","at the moment","meaning right now, these days"),
 felly:P("felly","so","meaning and because of that"),
 miDria:P("mi dria i","I'll try","saying what you're going to try to do"),
 aros:P("aros","stay","to stay, to keep on being somewhere"),
 ynYGymraeg:P("yn y Gymraeg","in Welsh","talking in the language, staying inside it"),
 ond:P("ond","but","turning the sentence the other way"),
 os:P("os","if","putting a condition on something"),
 awnSownd:P("awn ni'n sownd","we get stuck","literally we go stuck, when two people can't get any further"),
 ella:P("ella","maybe","the everyday northern word for perhaps"),
 byddRaid:P("bydd raid i mi","I'll have to","literally there will be a need for me"),
 ofyn:P("ofyn","ask","to ask someone something","gofyn","met as 'ofyn' after 'i mi' or 'gwna i' in the chain; introduced unmutated as 'gofyn'"),
 iChi:P("i chi","you","the person you're asking, as in ask you to"),
 siarad:P("siarad","speak","to speak, to talk"),
 saesneg:P("Saesneg","English","the language"),
 osIawn:P("os ydy hynny'n iawn","if that's okay","asking if something is alright with someone"),
 diolch:P("diolch","thank you","saying thanks"),
 maeHynna:P("mae hynna","that's","pointing at what someone has just said or done"),
 ynGlen:P("yn glên","nice","describing someone or something as nice and kind; glên is clên, softened after yn",null,"contains its trigger: 'yn' softens clên to glên inside the piece"),
 iawn:P("iawn","very","after the word, making it stronger"),
 dwIDeud:P("dw i'n deud","I say","talking about what you say"),
 rhywbeth:P("rhywbeth","something","any one thing, not saying which"),
 ddimYnGlir:P("sydd ddim yn glir","that isn't clear","describing something that's hard to follow"),
 stopiwchFi:P("stopiwch fi","stop me","as an order, asking someone politely to stop you"),
 cymryd:P("cymryd","take","to take something"),
 eich:P("eich","your","when you're being polite, or talking to more than one person"),
 pwysau:P("pwysau gwaed chi","blood pressure","literally the weight of blood; the chi at the end goes with eich, so it isn't said in English"),
 reit:P("reit","right","starting something new, getting on with it"),
 dechra:P("ddechra","start","to start, to make a start","dechra","met as 'ddechra' after 'wnawn ni' in the chain; introduced unmutated as 'dechra'"),
 dewchDdechra:P("dewch i ni ddechra","let's start","inviting the other person to start with you; literally come, let us start",null,"chunked whole so bare \"let's\" only ever means 'gadewch i ni' (ZUT)"),
 dachChi:P("dach chi","you are","talking to someone politely, saying what they are"),
 plis:P("plîs","please","asking nicely"),
 dachChiCael:P("dach chi'n cael","you get","here it means you have, as in you have trouble"),
 fyNallt:P("fy nallt i","understanding me","following what I say; dallt becomes nallt after fy",null,"contains its trigger: 'fy' nasalises dallt to nallt inside the piece"),
 ynGliriach:P("yn gliriach","more clearly","doing something in a clearer way",null,"said ''n gliriach' after 'esbonia i' (vowel + yn contracts)"),
 acMiEsbonia:P("ac mi esbonia i","and I'll explain","saying what you'll do next to help"),
 maenBwysig:P("mae'n bwysig","it's important","saying something matters"),
 eichBodChi:P("eich bod chi","that you","literally your being, joining on what the other person does"),
 ynDallt:P("yn dallt","understand","the everyday northern word for understanding",null,"said 'chi'n dallt' after 'eich bod chi' (vowel + yn contracts)"),
 bobDim:P("bob dim","everything","every single thing","pob dim","met as 'bob dim' in the chain; introduced unmutated as 'pob dim'"),
 ers:P("ers","for","counting time up to now, as in for a year"),
 rwan:P("rŵan","now","the northern word for now"),
 dimCymraeg:P("dim","not","put in front of the thing you're saying it isn't"),
 ydy:P("ydy","is","in this kind of sentence, after the thing you've put first"),
 fyIaith:P("fy iaith gynta i","my first language","the language you grew up with; cynta becomes gynta after iaith",null,"contains its trigger: feminine 'iaith' softens cynta to gynta inside the piece"),
 unrhyw:P("unrhyw","any","any at all, it doesn't matter which"),
};
const dimBuild=()=>B(null,"Dim Cymraeg ydy fy iaith gynta i","Welsh isn't my first language",
  [X.dimCymraeg,X.cymraeg,X.ydy,X.fyIaith],["not Welsh","it isn't Welsh","Welsh isn't my first language"]);
const dysguBuild=()=>B(null,"Dw i'n dysgu Cymraeg ar y funud","I'm learning Welsh at the moment",
  [X.dwIDysgu,X.cymraeg,X.arYFunud],["I'm learning Welsh","I'm learning Welsh at the moment"]);
const sowndBuild=()=>B(null,"ond os awn ni'n sownd","but if we get stuck",[X.ond,X.os,X.awnSownd],["but if","but if we get stuck"]);
const dupe=(b,id,of)=>({...b,id,duplicateOf:of});

const S=[];
const add=(id,line,cy,en,builds,notes=[])=>S.push({id,line,cy,en,builds:builds.map((b,i)=>({...b,id:b.id||(builds.length>1?id+"abcdefg"[i]:id)})),notes});

add("s01","SC01-F01-S01","Dw i'n dysgu Cymraeg ar y funud, felly mi dria i aros yn y Gymraeg gymaint â phosib — ond os awn ni'n sownd, ella bydd raid i mi ofyn i chi siarad Saesneg, os ydy hynny'n iawn.",
 "I'm learning Welsh at the moment, so I'll try to stay in Welsh as much as possible, but if we get stuck I might need to ask you to speak English, if that's okay.",
 [dysguBuild(),
  B(null,"felly mi dria i aros yn y Gymraeg gymaint â phosib","so I'll try to stay in Welsh as much as possible",
   [X.felly,X.miDria,X.aros,X.ynYGymraeg,P("gymaint â phosib","as much as possible","as much as you possibly can","cymaint â phosib","met as 'gymaint' in the chain; introduced unmutated as 'cymaint â phosib'")],
   ["so I'll try","so I'll try to stay","so I'll try to stay in Welsh","so I'll try to stay in Welsh as much as possible"]),
  sowndBuild(),
  B(null,"ella bydd raid i mi ofyn i chi siarad Saesneg, os ydy hynny'n iawn","maybe I'll have to ask you to speak English, if that's okay",
   [X.ella,X.byddRaid,X.ofyn,X.iChi,X.siarad,X.saesneg,X.osIawn],
   ["maybe I'll have to","maybe I'll have to ask","maybe I'll have to ask you","maybe I'll have to ask you to speak","maybe I'll have to ask you to speak English","maybe I'll have to ask you to speak English, if that's okay"])],
 ["Proposed as 4 builds (split at the comma, the dash and the comma). One build would be 20 pieces. Own wording can merge them (each split adds one block).","Chain English says 'I'll have to' for 'bydd raid i mi' (the pod English says 'I might need to'), so the English matches the Welsh piece by piece."]);

add("s02","SC01-F01-S01","Os nad ydy o, mi fedra i alw ar rywun sy'n siarad Cymraeg yn fwy hyderus na fi.","If not, I can call someone who speaks Welsh more confidently than me.",
 [B(null,"Os nad ydy o, mi fedra i alw ar rywun","If not, I can call someone",
   [P("os nad ydy o","if not","literally if it isn't, when the answer is no"),P("mi fedra i","I can","saying you're able to do something; medra becomes fedra after mi"),
    P("alw","call","to call someone, to get them to come","galw","met as 'alw' after 'mi fedra i' in the chain; introduced unmutated as 'galw'"),
    P("ar rywun","someone","after call, Welsh calls ON someone; rhywun becomes rywun after ar")],
   ["if not, I can","if not, I can call","if not, I can call someone"]),
  B(null,"sy'n siarad Cymraeg yn fwy hyderus na fi","who speaks Welsh more confidently than me",
   [P("sy'n siarad","who speaks","describing a person by what they speak"),X.cymraeg,P("yn fwy hyderus","more confidently","doing it with more confidence"),P("na fi","than me","comparing with yourself")],
   ["who speaks Welsh","who speaks Welsh more confidently","who speaks Welsh more confidently than me"])],
 ["Split into 2 builds at 'rywun | sy'n', the same joint as health seed HG03's chunks ('mi fedra i alw ar rywun' | 'sy'n siarad Cymraeg yn fwy hyderus na fi'). One build would be 8 pieces."]);

add("s03","SC01-F01-S03","Diolch, mae hynna'n glên iawn.","Thank you, that's very nice.",
 [B(null,"Diolch, mae hynna'n glên iawn","Thank you, that's very nice",[X.diolch,X.maeHynna,X.ynGlen,X.iawn],["thank you, that's","thank you, that's nice","thank you, that's very nice"])],
 ["Contraction: 'yn glên' is said 'hynna'n glên' (vowel + yn).","ZUT: 'glên' is prompted as 'nice', because 'kind' is kept for 'caredig' (s15). The pod English 'Diolch, that's very kind' starts in Welsh, so the build English is 'Thank you, that's very nice'."]);

add("s04","SC01-F01-S03","A chofiwch — os dw i'n deud rhywbeth sydd ddim yn glir, stopiwch fi.","And remember, if I say something that isn't clear, stop me.",
 [B(null,"A chofiwch — os dw i'n deud rhywbeth sydd ddim yn glir, stopiwch fi","And remember, if I say something that isn't clear, stop me",
   [P("a chofiwch","and remember","as an order, telling someone to keep something in mind; cofiwch becomes chofiwch after a",null,"contains its trigger: 'a' changes cofiwch to chofiwch inside the piece"),
    X.os,X.dwIDeud,X.rhywbeth,X.ddimYnGlir,X.stopiwchFi],
   ["and remember, if","and remember, if I say","and remember, if I say something","and remember, if I say something that isn't clear","and remember, if I say something that isn't clear, stop me"])],
 ["Nested inside health seed HG01's chunks ('os dw i'n deud' | 'rhywbeth sydd ddim yn glir' | 'stopiwch fi').","English drops 'just' (no 'jesd' in the Welsh) and says 'something' to match 'rhywbeth'."]);

add("s05","SC01-F01-S03","Unrhyw bryd o gwbl.","Any time at all.",
 [B(null,"Unrhyw bryd o gwbl","Any time at all",[P("unrhyw bryd","any time","whenever you like; pryd becomes bryd after unrhyw",null,"contains its trigger: 'unrhyw' softens pryd to bryd inside the piece"),P("o gwbl","at all","making it as wide as it can be")],["any time at all"])],
 ["'unrhyw bryd' is kept whole: standalone 'pryd' means 'when?', so introducing it alone as 'time' would mislead."]);

add("s06","SC01-F01-S05","Da iawn.","Very good.",
 [B(null,"Da iawn","Very good",[P("da","good","saying something is good"),X.iawn],["very good"])],
 ["Build English 'Very good' (pod English 'Good.') so the English carries 'iawn'."]);

add("s07","SC01-F01-S05","Reit 'ta — y peth cynta'n gynta: dw i angen cymryd eich pwysau gwaed chi.","Right then, first things first: I need to take your blood pressure.",
 [B(null,"Reit 'ta — y peth cynta'n gynta: dw i angen cymryd eich pwysau gwaed chi","Right then, first things first: I need to take your blood pressure",
   [P("reit 'ta","right then","getting on with things"),P("y peth cynta'n gynta","first things first","literally the first thing first; said as one fixed phrase"),
    P("dw i angen","I need","saying what you need to do"),X.cymryd,X.eich,X.pwysau],
   ["right then, first things first","right then, first things first: I need","right then, first things first: I need to take","right then, first things first: I need to take your","right then, first things first: I need to take your blood pressure"])],
 ["Same chunking as health seed HG31 ('reit 'ta' | 'y peth cynta'n gynta' | 'dw i angen' | 'cymryd eich pwysau gwaed chi'), with the last chunk cut to Aran's word size.","'chi' folded into 'pwysau gwaed chi' (plan 3.2: a trailing chi has no English of its own).","6 pieces in one build (46 lines). Own wording could split it at the colon."]);

add("s08","SC01-F02-S01","Dw i'n dysgu Cymraeg ar y funud, felly mi dria i aros yn y Gymraeg gymaint ag y medra i — ond ella bydd raid i mi ofyn am help rŵan ac yn y man, os ydy hynny'n iawn.",
 "I'm learning Welsh at the moment, so I'll try to stay in Welsh as much as I can, but maybe I'll have to ask for help now and then, if that's okay.",
 [dupe(dysguBuild(),null,"s01a"),
  B(null,"felly mi dria i aros yn y Gymraeg gymaint ag y medra i","so I'll try to stay in Welsh as much as I can",
   [X.felly,X.miDria,X.aros,X.ynYGymraeg,P("gymaint ag y medra i","as much as I can","as much as you're able to","cymaint ag y medra i","met as 'gymaint' in the chain; introduced unmutated as 'cymaint ag y medra i'")],
   ["so I'll try","so I'll try to stay","so I'll try to stay in Welsh","so I'll try to stay in Welsh as much as I can"]),
  B(null,"ond ella bydd raid i mi ofyn am help rŵan ac yn y man, os ydy hynny'n iawn","but maybe I'll have to ask for help now and then, if that's okay",
   [X.ond,X.ella,X.byddRaid,X.ofyn,P("am help","for help","asking for something, here help"),P("rŵan ac yn y man","now and then","every so often"),X.osIawn],
   ["but maybe","but maybe I'll have to","but maybe I'll have to ask","but maybe I'll have to ask for help","but maybe I'll have to ask for help now and then","but maybe I'll have to ask for help now and then, if that's okay"])],
 ["3 builds. s08a is word for word s01a: proposed as a build again (the plain rule is one build per sentence part). Own wording 'skip s08a' would drop it; say so if you want that.","Chain English 'if that's okay' for 'os ydy hynny'n iawn' every time (pod English varies: 'alright' / 'okay')."]);

add("s09","SC01-F02-S03","Drwy'r gwaith, gan fwya — rhyw chydig bob dydd.","Through work, mostly — a little bit every day.",
 [B(null,"Drwy'r gwaith, gan fwya — rhyw chydig bob dydd","Through work, mostly, a little bit every day",
   [P("drwy'r gwaith","through work","how you're doing it, by way of your job"),P("gan fwya","mostly","for the most part; mwya becomes fwya after gan"),
    P("rhyw chydig","a little bit","a small amount, nothing much"),P("bob dydd","every day","each and every day","pob dydd","met as 'bob dydd' in the chain; introduced unmutated as 'pob dydd'")],
   ["through work, mostly","through work, mostly, a little bit","through work, mostly, a little bit every day"])],
 ["Nested in health seed HG08's chunks ('drwy'r gwaith, gan fwya' | 'rhyw chydig bob dydd').","Question for you: 'bob dydd' is an adverb that is always said mutated; the standalone rule gives 'pob dydd' as the intro. Own wording if you'd rather introduce 'bob dydd' as it is."]);

add("s10","SC01-F02-S03","Dw i wrthi ers rhyw flwyddyn rŵan.","I've been at it for about a year now.",
 [B(null,"Dw i wrthi ers rhyw flwyddyn rŵan","I've been at it for about a year now",
   [P("dw i wrthi","I'm at it","busy at something and keeping at it"),X.ers,P("rhyw flwyddyn","about a year","roughly a year; blwyddyn becomes flwyddyn after rhyw"),X.rwan],
   ["I've been at it for","I've been at it for about a year","I've been at it for about a year now"])],
 ["Same chunking as health seed HG08 ('dw i wrthi' | 'ers rhyw flwyddyn rŵan'), with the second chunk cut to word size.","The piece is 'I'm at it'; with 'ers' the English chain becomes 'I've been at it for', as Welsh uses the present here."]);

add("s11","SC01-F02-S05","Mae hynna'n hyfryd i'w glywed.","That's lovely to hear.",
 [B(null,"Mae hynna'n hyfryd i'w glywed","That's lovely to hear",[X.maeHynna,P("yn hyfryd","lovely","describing something as lovely"),P("i'w glywed","to hear","literally to its hearing; clywed becomes glywed after i'w")],["that's lovely","that's lovely to hear"])],
 ["Contraction: 'yn hyfryd' is said 'hynna'n hyfryd' (vowel + yn)."]);

add("s12","SC01-F02-S05","Reit — wnawn ni ddechra?","Right, shall we start?",
 [B(null,"Reit — wnawn ni ddechra?","Right, shall we start?",[X.reit,P("wnawn ni","shall we","asking if we'll do something together"),X.dechra],["right, shall we","right, shall we start?"])],
 ["Same chunking as health seed HG11 ('reit' | 'wnawn ni ddechra'), cut to word size.","Question for you: 'wnawn ni' is the question form (gwnawn softened because it is a question). It is proposed as heard, since the radical 'gwnawn ni' is not what anyone says here. Own wording if you want it otherwise.","'dechra' is introduced unmutated and met as 'ddechra' in the chain."]);

add("s13","SC01-F02-S05","Stopiwch fi os dw i'n eich colli chi.","Stop me if I lose you.",
 [B(null,"Stopiwch fi os dw i'n eich colli chi","Stop me if I lose you",[X.stopiwchFi,X.os,P("dw i'n eich colli chi","I lose you","when you can't follow me any more; Welsh wraps you round the verb, eich before and chi after")],["stop me if","stop me if I lose you"])],
 ["Same joint as health seed HG11 ('stopiwch fi' | 'os dw i'n eich colli chi').","'dw i'n eich colli chi' is a longer piece (6 syllables) because 'dw i'n' is not proposed as a bare piece anywhere: it would clash with 'dw i' = 'I am' (s26). Own wording could cut it as 'dw i'n' / 'eich colli chi'."]);

add("s14","SC01-F03-S01","Dw i'n dysgu Cymraeg ar y funud, felly mi dria i aros yn y Gymraeg — ond os awn ni'n sownd, ella y gwna i ofyn i chi siarad Saesneg, os ydy hynny'n iawn.",
 "I'm learning Welsh at the moment, so I'll try to stay in Welsh, but if we get stuck maybe I'll ask you to speak English, if that's okay.",
 [dupe(dysguBuild(),null,"s01a"),
  B(null,"felly mi dria i aros yn y Gymraeg","so I'll try to stay in Welsh",[X.felly,X.miDria,X.aros,X.ynYGymraeg],["so I'll try","so I'll try to stay","so I'll try to stay in Welsh"]),
  dupe(sowndBuild(),null,"s01c"),
  B(null,"ella y gwna i ofyn i chi siarad Saesneg, os ydy hynny'n iawn","maybe I'll ask you to speak English, if that's okay",
   [X.ella,P("y gwna i","I will","saying you will do something; after ella"),X.ofyn,X.iChi,X.siarad,X.saesneg,X.osIawn],
   ["maybe I will","maybe I'll ask","maybe I'll ask you","maybe I'll ask you to speak","maybe I'll ask you to speak English","maybe I'll ask you to speak English, if that's okay"])],
 ["4 builds. s14a is word for word s01a and s14c is word for word s01c: proposed as builds again. Own wording 'skip s14a' / 'skip s14c' would drop them.","7 pieces in s14d. 'y gwna i' is prompted 'I will' to keep it apart from 'I'll try' and 'I'll have to'."]);

add("s15","SC01-F03-S03","Dach chi'n garedig iawn.","You're very kind.",
 [B(null,"Dach chi'n garedig iawn","You're very kind",[X.dachChi,P("yn garedig","kind","describing someone as kind; caredig becomes garedig after yn"),X.iawn],["you're kind","you're very kind"])],
 ["Contraction: 'yn garedig' is said 'chi'n garedig' (vowel + yn).","ZUT: 'kind' is kept for 'caredig' only; 'clên' is 'nice' (s3, s28)."]);

add("s16","SC01-F03-S03","Iawn 'de, gadewch i ni weld be ydi be.","Okay then, let's see what's what.",
 [B(null,"Iawn 'de, gadewch i ni weld be ydi be","Okay then, let's see what's what",
   [P("iawn 'de","okay then","agreeing and moving on"),P("gadewch i ni","let's","inviting the other person to do something with you; literally let us"),
    P("weld","see","to see, to have a look","gweld","met as 'weld' after 'i ni' in the chain; introduced unmutated as 'gweld'"),P("be ydi be","what's what","literally what is what, sorting things out")],
   ["okay then, let's","okay then, let's see","okay then, let's see what's what"])],
 ["ZUT: bare \"let's\" is 'gadewch i ni' only. The pod's 'dewch i ni' lines (s22, s29, s34) are kept in bigger pieces with their verb ('dewch i ni ddechra' = let's start, 'dewch i ni gael' = let's have). If you'd rather the pod used one form, that is a pod text change (and a re-record), not something this page does."]);

add("s17","SC01-F03-S05","Gynta, dw i jesd angen cymryd eich pwysau gwaed chi.","First, I just need to take your blood pressure.",
 [B(null,"Gynta, dw i jesd angen cymryd eich pwysau gwaed chi","First, I just need to take your blood pressure",
   [P("gynta","first","before anything else","cynta","met as 'gynta' in the chain; introduced unmutated as 'cynta'"),P("dw i jesd angen","I just need","saying the one small thing you need to do"),X.cymryd,X.eich,X.pwysau],
   ["first, I just need","first, I just need to take","first, I just need to take your","first, I just need to take your blood pressure"])],
 ["The pod text and its recording say 'jyst'; the build uses 'jesd' (your ruling). The pair still plays the recorded pod line, which says 'jyst'.","Question for you: 'gynta' here is the adverb 'firstly', always said mutated; introduced as 'cynta' by the standalone rule. Own wording if you want 'gynta' as it is."]);

add("s18","SC01-F04-S01","Dim Cymraeg ydy fy iaith gynta i, felly os dach chi'n cael unrhyw drafferth fy nallt i, rhowch wybod i mi — ac mi esbonia i'n gliriach.",
 "Welsh isn't my first language, so if you have any trouble understanding me, let me know and I'll explain more clearly.",
 [dimBuild(),
  B(null,"felly os dach chi'n cael unrhyw drafferth fy nallt i","so if you have any trouble understanding me",
   [X.felly,X.os,X.dachChiCael,X.unrhyw,P("drafferth","trouble","difficulty with something","trafferth","met as 'drafferth' after 'unrhyw' in the chain; introduced unmutated as 'trafferth'"),X.fyNallt],
   ["so if","so if you get","so if you get any","so if you have any trouble","so if you have any trouble understanding me"]),
  B(null,"rhowch wybod i mi — ac mi esbonia i'n gliriach","let me know and I'll explain more clearly",
   [P("rhowch wybod i mi","let me know","as an order, literally give knowledge to me; gwybod becomes wybod after rhowch"),X.acMiEsbonia,X.ynGliriach],
   ["let me know and I'll explain","let me know and I'll explain more clearly"])],
 ["3 builds, split at the same joints as health seed HG02's chunks ('… felly' | 'os dach chi'n cael unrhyw drafferth fy nallt i' | 'rhowch wybod i mi …'), with 'felly' moved to start the second build so each build is a clean clause.","Chain English uses 'you get' at C2/C3 (the piece) and 'you have' from C4 on, once 'trouble' makes it natural English."]);

add("s19","SC01-F04-S01","Mae'n bwysig iawn eich bod chi'n dallt bob dim.","It's very important that you understand everything.",
 [B(null,"Mae'n bwysig iawn eich bod chi'n dallt bob dim","It's very important that you understand everything",[X.maenBwysig,X.iawn,X.eichBodChi,X.ynDallt,X.bobDim],
   ["it's very important","it's very important that you","it's very important that you understand","it's very important that you understand everything"])],
 ["Same as health seed HG02's last chunk, cut to word size.","English 'very' (pod 'really') so 'iawn' is always 'very'."]);

add("s20","SC01-F04-S03","Diolch.","Thank you.",[B(null,"Diolch","Thank you",[X.diolch],[])],["One piece: the intro and the piece twice only."]);

add("s21","SC01-F04-S03","Ac os dw i'n deud rhywbeth sydd ddim yn glir, stopiwch fi, plîs — ac mi ddeuda i o eto.","And if I say something that isn't clear, please stop me, and I'll say it again.",
 [B(null,"Ac os dw i'n deud rhywbeth sydd ddim yn glir, stopiwch fi, plîs","And if I say something that isn't clear, please stop me",
   [P("ac os","and if","adding another condition"),X.dwIDeud,X.rhywbeth,X.ddimYnGlir,X.stopiwchFi,X.plis],
   ["and if I say","and if I say something","and if I say something that isn't clear","and if I say something that isn't clear, stop me","and if I say something that isn't clear, please stop me"]),
  B(null,"ac mi ddeuda i o eto","and I'll say it again",[P("ac mi ddeuda i","and I'll say","saying what you'll do next; deuda becomes ddeuda after mi"),P("o eto","it again","the same thing one more time")],["and I'll say it again"])],
 ["2 builds at the dash, the same joints as health seed HG01's chunks."]);

add("s22","SC01-F04-S05","Dewch i ni ddechra efo chydig o tsiecs sydyn.","Let's start with a few quick checks.",
 [B(null,"Dewch i ni ddechra efo chydig o tsiecs sydyn","Let's start with a few quick checks",
   [X.dewchDdechra,P("efo","with","the northern word for with"),P("chydig o","a few","a small number of"),P("tsiecs","checks","quick tests, like temperature"),P("sydyn","quick","fast, not taking long")],
   ["let's start with","let's start with a few","let's start with a few checks","let's start with a few quick checks"])],
 ["Same joint as health seed HG29 ('dewch i ni ddechra efo' | 'chydig o tsiecs sydyn'), cut to word size.","Welsh puts 'sydyn' after 'tsiecs', so C4 is 'a few checks' and C5 'a few quick checks': the authored English, not the glosses glued."]);

add("s23","SC01-F04-S05","Fedrwch chi dorchi'ch llawes i mi?","Can you roll up your sleeve for me?",
 [B(null,"Fedrwch chi dorchi'ch llawes i mi?","Can you roll up your sleeve for me?",
   [P("fedrwch chi","can you","asking someone politely if they can do something"),
    P("dorchi'ch llawes","roll up your sleeve","as an order of sorts, turning your sleeve up out of the way","torchi'ch llawes","met as 'dorchi'ch' after 'fedrwch chi' in the chain; introduced unmutated as 'torchi'ch llawes'"),
    P("i mi","for me","doing it for the person asking")],
   ["can you roll up your sleeve","can you roll up your sleeve for me?"])],
 ["Same as health seed HG29's last chunk, cut to word size.","Question for you: 'fedrwch chi' is the question form (medrwch softened because it is a question), proposed as heard, like 'wnawn ni' (s12)."]);

add("s24","SC01-F05-S01","Dim Cymraeg ydy fy iaith gynta i, felly os dach chi'n cael trafferth fy nallt i, deudwch wrtha i — ac mi esbonia i'n gliriach.",
 "Welsh isn't my first language, so if you have trouble understanding me, tell me and I'll explain more clearly.",
 [dupe(dimBuild(),null,"s18a"),
  B(null,"felly os dach chi'n cael trafferth fy nallt i","so if you have trouble understanding me",
   [X.felly,X.os,X.dachChiCael,P("trafferth","trouble","difficulty with something"),X.fyNallt],
   ["so if","so if you get","so if you have trouble","so if you have trouble understanding me"]),
  B(null,"deudwch wrtha i — ac mi esbonia i'n gliriach","tell me and I'll explain more clearly",
   [P("deudwch wrtha i","tell me","as an order, literally say to me"),X.acMiEsbonia,X.ynGliriach],
   ["tell me and I'll explain","tell me and I'll explain more clearly"])],
 ["3 builds. s24a is word for word s18a: proposed as a build again. Own wording 'skip s24a' would drop it.","Here 'trafferth' is unmutated in the sentence (no 'unrhyw'), so it is heard both ways across s18 and s24."]);

add("s25","SC01-F05-S03","Dw i'n dod o'r Philippines — o Manila.","I'm from the Philippines, from Manila.",
 [B(null,"Dw i'n dod o'r Philippines — o Manila","I'm from the Philippines, from Manila",
   [P("dw i'n dod","I come","literally I come; Welsh says I come from a place"),P("o'r Philippines","from the Philippines","where you come from"),P("o Manila","from Manila","the city you come from")],
   ["I'm from the Philippines","I'm from the Philippines, from Manila"])],
 ["Same first chunk as health seed HG09 ('dw i'n dod o'r Philippines'), cut to word size."]);

add("s26","SC01-F05-S03","Dw i yng Nghymru ers tair blynedd rŵan.","I've been in Wales for three years now.",
 [B(null,"Dw i yng Nghymru ers tair blynedd rŵan","I've been in Wales for three years now",
   [P("dw i","I am","saying where you are"),P("yng Nghymru","in Wales","the country; Cymru becomes Nghymru after yn, and yn becomes yng"),X.ers,P("tair blynedd","three years","the number of years"),X.rwan],
   ["I'm in Wales","I've been in Wales for","I've been in Wales for three years","I've been in Wales for three years now"])],
 ["Same shape as health seed HG09 ('dw i yma' | 'ers tair blynedd rŵan'), with 'yng Nghymru' for 'yma' as the pod has it."]);

add("s27","SC01-F05-S05","Mae isio arfer efo'r tywydd!","You have to get used to the weather!",
 [B(null,"Mae isio arfer efo'r tywydd!","You have to get used to the weather!",
   [P("mae isio","you have to","anyone has to, in general; literally there's a need"),P("arfer","get used","to get used to something"),P("efo'r tywydd","with the weather","Welsh gets used WITH something")],
   ["you have to get used","you have to get used to the weather!"])],
 ["Build English 'You have to get used to the weather!' (pod English 'The weather takes some getting used to!') so each piece has English that lines up."]);

add("s28","SC01-F05-S05","Ond mae'r bobl yn glên.","But the people are nice.",
 [B(null,"Ond mae'r bobl yn glên","But the people are nice",[X.ond,P("mae'r bobl","the people are","the people, here everyone round here; pobl becomes bobl after 'r"),X.ynGlen],["but the people are","but the people are nice"])],
 ["Same as health seed HG10's chunk 'ond mae'r bobl yn glên', cut to word size."]);

add("s29","SC01-F05-S05","Rŵan 'ta — dewch i ni gael golwg arnoch chi.","Now then, let's have a look at you.",
 [B(null,"Rŵan 'ta — dewch i ni gael golwg arnoch chi","Now then, let's have a look at you",
   [P("rŵan 'ta","now then","getting down to things"),P("dewch i ni gael","let's have","inviting the other person to have something with you; cael becomes gael after i ni",null,"chunked with its verb so bare \"let's\" only ever means 'gadewch i ni' (ZUT)"),P("golwg","a look","a look at something"),P("arnoch chi","at you","literally on you, the person being looked at")],
   ["now then, let's have","now then, let's have a look","now then, let's have a look at you"])],
 ["Same joints as health seed HG10 ('rŵan 'ta' | 'dewch i ni gael golwg arnoch chi'), cut to word size."]);

add("s30","SC01-F06-S01","Dim Cymraeg ydy fy iaith gynta i, felly os dw i'n deud rhywbeth sydd ddim yn glir, stopiwch fi, plîs — mae'n bwysig eich bod chi'n dallt bob dim yn glir.",
 "Welsh isn't my first language, so if I say something that isn't clear, please stop me; it's important that you understand everything clearly.",
 [dupe(dimBuild(),null,"s18a"),
  B(null,"felly os dw i'n deud rhywbeth sydd ddim yn glir, stopiwch fi, plîs","so if I say something that isn't clear, please stop me",
   [X.felly,X.os,X.dwIDeud,X.rhywbeth,X.ddimYnGlir,X.stopiwchFi,X.plis],
   ["so if","so if I say","so if I say something","so if I say something that isn't clear","so if I say something that isn't clear, stop me","so if I say something that isn't clear, please stop me"]),
  B(null,"mae'n bwysig eich bod chi'n dallt bob dim yn glir","it's important that you understand everything clearly",
   [X.maenBwysig,X.eichBodChi,X.ynDallt,X.bobDim,P("yn glir","clearly","in a clear way")],
   ["it's important that you","it's important that you understand","it's important that you understand everything","it's important that you understand everything clearly"])],
 ["3 builds. s30a is word for word s18a: proposed as a build again. Own wording 'skip s30a' would drop it.","7 pieces in s30b, all met before in s4 and s18."]);

add("s31","SC01-F06-S03","Wrth gwrs — mae croeso mawr iddi hi.","Of course, she's very welcome.",
 [B(null,"Wrth gwrs — mae croeso mawr iddi hi","Of course, she's very welcome",
   [P("wrth gwrs","of course","saying yes, naturally"),P("mae croeso","there's a welcome","how Welsh says someone is welcome"),P("mawr","big","large, here a big welcome"),P("iddi hi","for her","the woman you're talking about")],
   ["of course, there's a welcome","of course, there's a big welcome","of course, she's very welcome"])],
 ["Same as health seed HG14's chunk 'mae croeso mawr iddi hi', cut to word size.","The full English says 'very welcome' for 'croeso mawr'; 'very' is otherwise always 'iawn'. Own wording if you'd rather the chain say 'a big welcome for her'."]);

add("s32","SC01-F06-S03","Mae dau bâr o glustiau'n well nag un.","Two pairs of ears are better than one.",
 [B(null,"Mae dau bâr o glustiau'n well nag un","Two pairs of ears are better than one",
   [P("mae dau bâr","two pairs","literally there are two pairs; pâr becomes bâr after dau"),P("o glustiau","of ears","clustiau becomes glustiau after o"),P("yn well","better","gwell becomes well after yn",null,"said 'glustiau'n well' (vowel + yn contracts)"),P("nag un","than one","comparing with just one")],
   ["two pairs of ears","two pairs of ears are better","two pairs of ears are better than one"])],
 ["Same as health seed HG14's second chunk, cut to word size."]);

add("s33","SC01-F06-S05","Dyna i be mae teulu.","That's what family's for.",
 [B(null,"Dyna i be mae teulu","That's what family's for",[P("dyna i be mae teulu","that's what family's for","a fixed saying, literally there's for what family is")],[])],
 ["Kept whole as one idiom (health seed HG15 has it whole too): cutting off 'dyna' would give a second Welsh for 'that's', which is 'mae hynna' (s3, s11).","Line SC01-F06-S05 is marked in the pod 'MACHINE-EDITED 2026-09-16 … Aran please read with attention'."]);

add("s34","SC01-F06-S05","Reit — efo chi'ch dau yma, dewch i ni ddechra.","Right, with you two here, let's start.",
 [B(null,"Reit — efo chi'ch dau yma, dewch i ni ddechra","Right, with you two here, let's start",
   [X.reit,P("efo chi'ch dau","with you two","with both of you"),P("yma","here","in this place"),X.dewchDdechra],
   ["right, with you two","right, with you two here","right, with you two here, let's start"])],
 ["Health seed HG15 has 'efo chi'ch dwy' (two women); the pod says 'dau' (Wil and his daughter, mixed). The pod's 'dau' is used.","Line SC01-F06-S05 is the one marked MACHINE-EDITED in the pod: please read it with attention."]);

// fill chain lists: chains[] are C2..Cn; check lengths
for(const s of S)for(const b of s.builds){ if(b.chains.length!==Math.max(0,b.pieces.length-1)) throw new Error(b.id+" chains "+b.chains.length+" pieces "+b.pieces.length);
  const j=b.pieces.map(p=>p.cy).join(" "); const norm=x=>x.toLowerCase().replace(/[—,:?.!]/g," ").replace(/\s+/g," ").trim();
  const contr=norm(b.cy).replace(/'n /g," yn ").replace(/\s+/g," ");
  if(norm(j).replace(/'n /g," yn ")!==contr) console.error("TILE?",b.id,"|",norm(j),"|",norm(b.cy));
}
// ZUT check
const m=new Map();
for(const s of S)for(const b of s.builds){for(const p of b.pieces){const k=p.en.toLowerCase();(m.get(k)||m.set(k,new Set()).get(k)).add(p.introCy||p.cy)}
  b.chains.forEach(c=>{const k=c.toLowerCase().replace(/[?!.]$/,'');(m.get(k)||m.set(k,new Set()).get(k)).add("chain:"+b.id)})}
for(const [k,v] of m){const pv=[...v].filter(x=>!x.startsWith("chain:"));if(pv.length>1)console.error("ZUT",k,[...v]);}
const intro=p=>`The Welsh for ${p.en}, ${p.gloss}, is ${p.introCy||p.cy}. ${(p.introCy||p.cy).replace(/^./,c=>c.toUpperCase())}.`;
for(const s of S)for(const b of s.builds)for(const p of b.pieces)p.intro=intro(p);
const out={scene:1,podId:"cym_n_for_eng:health",readFrom:"GET http://localhost:3470/api/pods/cym_n_for_eng/health (2026-12-01)",status:"proposed",sentences:S};
require('fs').writeFileSync(process.argv[2],JSON.stringify(out,null,1)+"\n");
console.log("sentences",S.length,"builds",S.reduce((a,s)=>a+s.builds.length,0),"pieces",S.reduce((a,s)=>a+s.builds.reduce((x,b)=>x+b.pieces.length,0),0));
