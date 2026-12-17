# Pass 4 plan (cs #828). Proposed only — nothing here is applied to any course; apply4.py is a dry run that writes
# seeds-2026-12-16-pass4-proposed.json + changes4.json. One entry per seed: fam = the plan's family letter,
# en = new seed English (only where reworded), legos = full new LEGO list in TAMIL order "tamil=gloss · ..."
# (the seed Tamil becomes their join), tamil_change = True where the Tamil words themselves change (not just order),
# note = why. Kinship (233/234/284/316/332/462/594) is Kai's ruling: only glosses/syllable counts are touched there.
#
# Family A (L35, HARD, Kai 2026-12-01): a known prompt has no "…" gap. Moves, in order of preference:
#   A1 split the gapped LEGO into contiguous pieces (subject pronoun / infinitive / need-verb / எண்டு=that);
#   A2 grow or merge where the result fits 8 syllables; A3 reword the English (seed words only, meaning kept);
#   A4 reorder the Tamil (word order Jaffna Tamil allows) so the pieces become contiguous.
EDITS4 = {
 # ---- A1 need/want-to pattern: subject, infinitive, need-verb, எண்டு each its own contiguous piece ----
 210: dict(fam='A', legos='பிரச்சினையை பற்றி=the problem · நாங்கள்=we · கலந்து கதைக்க=to discuss · வேணும்=need · எண்டு=that · நினைக்கினம்=they think', note='A1.'),
 319: dict(fam='A', legos='வேறை நாட்டுக்கு=to a different country · அவா=she · மாறிப்போக=to move · வேணும்=needs', note='A1.'),
 320: dict(fam='A', legos='இந்த வருஷம்=this year · இன்னொரு ரீவி=another television · அவர்=he · வாங்க=to buy · தேவையில்லை=doesn\'t need', note='A1.'),
 322: dict(fam='A', legos='அதே புத்தகத்தை=the same book · அவா=she · வாசிக்க=to read · வேணும்=needs · எண்டு=that · சொன்னா=she said', note='A1.'),
 323: dict(fam='A', legos='பள்ளிக்கூடத்துக்கு=to school · அவர்=he · நடந்து போக=to walk · தேவையில்லை=doesn\'t need · எண்டு=that · சொன்னார்=he said', note='A1.'),
 325: dict(fam='A', legos='நடக்கக்கூடிய=possible · பத்து பிரச்சினைகளை=ten problems · அவர்=he · யோசிக்க=to consider · வேணும்=needs · எண்டு=that · நினைக்கிறன்=I think', note='A1.'),
 326: dict(fam='A', legos='கொம்பனியை=the company · அவா=she · விக்க=to sell · வேணும்=needs · எண்டு=that · நினைக்கேல்லை=I don\'t think', note='A1.'),
 327: dict(fam='A', legos='இன்னொரு வழியை=another way · அவா=she · சொல்ல=to offer · வேணும்=needs · எண்டு நினைக்கிறீங்களா=do you think that', note='A1.'),
 353: dict(fam='A', legos='மைதானத்தை சுத்தி=around the field · அவா=she · ஓட=to run · வேண்டி இருந்தது=needed to', note='A1.'),
 354: dict(fam='A', legos='கோவமாய்=angry · அவர்=he · தெரிய=to appear · வேண்டி இருக்கேல்லை=didn\'t need to', note='A1.'),
 425: dict(fam='A', legos='ஓம்=yes · அவைக்கு விளங்குறதை=they understand · அவை=they · உறுதிப்படுத்த=to make sure · வேணும்=need', note='A1.'),
 610: dict(fam='A', legos='அவர்=he · வேலை தேட=to look for work · வேணும்=needs to', note='A1.'),
 # ---- A1 other splits ----
 456: dict(fam='A', legos='அவர்=he · அங்கை=there · இருக்கலாம்=might be · ஆனால்=but · அதுக்கு வாய்ப்பு குறைவு=it\'s not very likely', note='A1.'),
 498: dict(fam='A', legos='அவர்=he · அங்கை=there · வாசலுக்கு உள்ளை=inside the entrance · தனிய=alone · நிக்கிறார்=he\'s standing', note='A1; அங்கை=there as 456 (அங்கை இருக்கிற=over there is taken, 258/389); "over" is left to the phrases.'),
 164: dict(fam='A', legos='சுவாரசியமான=interesting · ஒரு=an · புத்தகம்=book', note='A1: growing to the adjective is 12 syllables; ஒரு=an is a bare article (L6 is SOFT, "usually").'),
 396: dict(fam='A', en='We don\'t need to stand until everybody else gets ready.', legos='மற்ற எல்லாரும்=everybody else · ஆயத்தமாகும்=gets ready · வரைக்கும்=until · எழும்ப=to stand · தேவையில்லை=we don\'t need', note='A1: the whole until-clause is 13; வரைக்கும்=until stands alone (L7 risk noted, as 251 grew it where it fitted).'),
 433: dict(fam='A', legos='அந்த படம்=the film · எப்ப=when · தொடங்கினது=started · எண்டு அறிய=find out · அவையாலை முடியேல்லை=they couldn\'t', note='A1 + the pass-2 Q move (quotative closing a question rides with its verb).'),
 457: dict(fam='A', legos='பிரச்சினையின்ரை=of the problem · ஒரு பகுதி=part · வேறை வேறை=different · இடங்களின்ரை=areas · எண்ணிக்கை=the number of', note='A1: "of" moves to the number.'),
 491: dict(fam='A', legos='நீங்கள்=you · உதவ பாக்கிற=try to help · விதம்=the way · எனக்கு நல்லாய் பிடிக்கும்=I love', note='A1.'),
 492: dict(fam='A', legos='அந்த இடங்களிலை=of those places · எது=which one · ஆக=the most · சுவாரசியமானது=interesting · எண்டு=that · நினைக்கிறீங்கள்=do you think', en='Which one of those places do you think is the most interesting?', note='A1 + A3: "which one", because ஆர்=which (283); interesting stays in the pass-2 ACCEPTED list.'),
 502: dict(fam='A', legos='அவா=she · கிட்டத்தட்ட=almost · வழி தவறிட்டா=got lost · ஏனெண்டால்=because · வலப்பக்கத்துக்கு=right · பதிலாய்=instead of · இடப்பக்கம் திரும்பினா=she turned left', note='A1.'),
 536: dict(fam='A', legos='விசராய் இருக்கிறது=being crazy · மோசம்=was bad · எண்டு=that · முந்தி நினைச்சன்=I used to think', note='A1 + A2 (used to think, 5).'),
 572: dict(fam='A', legos='போன முறை=the last time · அவை=they · எங்களை வந்து பாத்தப்ப=visited us · என்ன நடந்தது எண்டு=what happened · மறந்திட்டீங்களா=have you forgotten', note='A1 + A2 (visited us, 8).'),
 601: dict(fam='A', legos='எல்லாம்=it all · எப்பிடி=how · தொடங்கினது=started · எண்டு=that · கதைச்சுக்கொண்டிருந்தம்=we were talking about', note='A1.'),
 602: dict(fam='A', legos='அது=it · முதலிலை=in the first place · எப்பிடி=how · தொடங்கினது=started', note='A1.'),
 619: dict(fam='A', legos='ஒருத்தரை ஒருத்தர்=each other · கண்டு=since we saw · கன காலம் ஆச்சுது=it\'s a long time', note='A2 (7).'),
 620: dict(fam='A', en="It's a long time since we last saw each other.", tamil_change=True,
           legos='கடைசியாய்=last · ஒருத்தரை ஒருத்தர்=each other · கண்டு=since we saw · கன காலம் ஆச்சுது=it\'s a long time',
           note='A2 + A3: "a very long time" with it\'s is 11; "very" (சரியான) goes, so 620 = 619 plus last. NOTE: loses "very".'),
 449: dict(fam='A', tamil_change=True, legos='கிட்டத்தட்ட ஆயத்தம்=they were almost ready · எண்டு=that · சொல்லிச்சினம்=they said',
           note='A1: தாங்கள் dropped (the verb ending carries they; தாங்கள்=they would clash with அவை=they).'),
 # ---- A2 grow / merge ----
 150: dict(fam='A', legos='உங்கடை பேர் என்ன எண்டு=what your name is · எனக்கு சொல்லுவீங்களா=can you tell me', note='A2 (8).'),
 423: dict(fam='A', legos='இவ்வளவு தெளிவான=such an obvious · கேள்வியை=question · அவை கேக்க வேணுமா=do they need to ask', note='A2 (7).'),
 663: dict(fam='A', legos='எல்லாரும் சொன்னது=what you all said', note='A2 (6).'),
 # ---- A3 reword the English ----
 34:  dict(fam='A', en="He doesn't want to be quiet when people are here", tamil_change=True,
           legos='ஆக்கள் இஞ்சை இருக்கேக்கை=when people are here · அமைதியாய் இருக்க=to be quiet · அவர் விரும்பேல்லை=he doesn\'t want',
           note='A3: "other people … here" is 10 syllables; dropping "other" (மற்ற) makes one 8-syllable when-clause. Meaning barely moves.'),
 117: dict(fam='A', en="I'm definitely doing better than when we talked to each other last time",
           legos='போன முறை=last time · ஒருத்தரோடை ஒருத்தர்=to each other · நாங்கள் கதைச்சதை விட=than when we talked · நிச்சயமாய்=definitely · இன்னும் நல்லாய்=better · செய்யிறன்=I\'m doing', note='A3.'),
 138: dict(fam='A', en='This was the place where my friend wanted to meet us',
           legos='இதுதான்=this was · என்ரை நண்பர்=my friend · எங்களை சந்திக்க=to meet us · விரும்பின=wanted · இடம்=the place where', note='A3 + A1.'),
 260: dict(fam='A', en='I have no idea at all', legos='கொஞ்சமும்=at all · எனக்கு தெரியாது=I have no idea',
           note='A3: "the faintest idea" whole is 10 syllables; "no idea at all" says the same in seed words.'),
 324: dict(fam='A', en='That student has raised both of her hands.', legos='அந்த மாணவி=that student · ரெண்டு கையையும்=both of her hands · தூக்கி வைச்சிருக்கிறா=has raised', note='A3.'),
 355: dict(fam='A', en='Does she need to talk to the woman that you know?', tamil_change=True,
           legos='உங்களுக்கு தெரிஞ்ச=that you know · அந்த மனிசியோடை=to the woman · அவா கதைக்க வேணுமா=does she need to talk',
           note='A3 + A2: past "did … need" (11 syllables whole) becomes present, as 423; the past need-to stays taught at 353/354.'),
 415: dict(fam='A', en="It wouldn't be a problem if you ask me.", legos='என்னிட்டை கேட்டால்=if you ask me · அது=it · பிரச்சினையாய்=a problem · இருக்காது=wouldn\'t be',
           note='A3: "that" is எண்டு everywhere, so அது takes "it".'),
 474: dict(fam='A', en="I don't want it even as a free offer.", legos='சும்மா தந்தாலும்=even as a free offer · எனக்கு அது வேண்டாம்=I don\'t want it', note='A3.'),
 490: dict(fam='A', en="Then I won't trust anyone ever again.", legos='அப்ப=then · இனி ஒருநாளும்=ever again · ஆரையும் நம்ப மாட்டன்=I won\'t trust anyone', note='A3.'),
 505: dict(fam='A', en="So that you don't leave me behind.", legos='என்னை விட்டிட்டு=leave me behind · போகாதபடி=so that you don\'t',
           note='A3: the Tamil says "so that (you) don\'t go leaving me"; the English follows it. Perspective moves from passive to active.'),
 547: dict(fam='A', en='Because it has been playing in the mud.', legos='ஏனெண்டால்=because · அது=it · சேத்துக்குள்ளை=in the mud · விளையாடிச்சுது=has been playing',
           note='A3: அது is "it" (an animal); the English said "he".'),
 571: dict(fam='A', en="I'm not convinced that it would be a very good idea.",
           legos='அது=it · சரியான=very · நல்ல யோசனையாய்=good idea · இருக்கும்=would be · எண்டு=that · எனக்கு நம்பிக்கை இல்லை=I\'m not convinced',
           note='A3 + A1; "a" is left to the phrases.'),
 580: dict(fam='A', en="We've often wanted to take the children to a warmer place.", tamil_change=True,
           legos='அடிக்கடி=often · பிள்ளையளை=the children · சூடான இடத்துக்கு=to a warmer place · கூட்டிக்கொண்டு போக=to take · விரும்பினம்=we wanted',
           note='A3: "somewhere a little warmer" whole is 9 and "somewhere warmer" is 578\'s இன்னும் சூடான இடம்; கொஞ்சம்/"a little" go, the dative reads "to a … place".'),
 # ---- A4 reorder the Tamil ----
 360: dict(fam='A', legos='வேறை ஏதாவது=anything else · உங்கடை நண்பர் சொன்னாரா=did your friend say', note='A4 + A2 (8): object first, natural in Jaffna Tamil.'),
 420: dict(fam='A', legos='அவை=they · அவற்றை வயசு என்ன=how old he is · எண்டு கேக்க=to ask · தேவையில்லை=don\'t need',
           note='A4: subject first; the quotative rides with ask (pass-2 Q move), since the English has no "that".'),
 450: dict(fam='A', legos='இல்லை=no · தாங்களே=themselves · ரெயிலை பிடிக்க=to catch the train · வேணும்=have to', note='A4.'),
 512: dict(fam='A', tamil_change=True, legos='திறப்புகளை=the keys · நான் எடுக்கும்வரைக்கும்=while I fetch · கதவை திறந்தபடி=the door open · பிடிப்பீங்களா=can you hold',
           note='A4: object first, and எடுத்து வரும்வரைக்கும் → எடுக்கும்வரைக்கும் so "while I fetch" fits (7). NATIVE CHECK.'),
 531: dict(fam='A', legos='விளையாட்டிலை=the game · ஆரும் வெல்லலாம்=anyone can win · எண்டது உண்மை இல்லை=it isn\'t true that', note='A4 + A2.'),
 566: dict(fam='A', legos='என்ரை தெரிவாய்=my choice · அது இருந்திருந்தால்=if it had been · கூடுதலாய்=more · யோசிச்சிருப்பன்=I\'d have thought', note='A4. NATIVE CHECK on the order.'),
 # ---- A + dialect (family D) ----
 510: dict(fam='A', tamil_change=True, legos='காரை நிப்பாட்ட=to park the car · பாதுகாப்பான இடம்=somewhere safe · தேடி போட்டா=she\'s gone to look for',
           note='A1: அவா dropped (the verb ending says "she", the gloss already does); also D: போயிட்டா → போட்டா.'),
 356: dict(fam='A', legos='ஓம்=yes · அவை=they · கலந்து கதைக்க=to discuss · முக்கியமான விஷயம்=something important · இருந்தது=had',
           note='L26 twin of 210: அவை sat inside "to discuss"; split so to discuss is one form.'),
 607: dict(fam='A', legos='எனக்கு தெரிஞ்சிருந்தால்=if I\'d known · அதை வேறை மாதிரி=it differently · செய்திருப்பன்=I\'d have done',
           note='A2: அதை grows with differently (7) so bare it = அது everywhere.'),
 # ---- B: tags/brackets left in glosses (L19) ----
 284: dict(fam='B', legos='என்ரை தங்கச்சியின்ரை=my sister\'s · நண்பரை=friend · உங்களுக்கு தெரியுமா=do you know', note='tag gone; நண்பரை joins the pass-2 "case on a noun" list. Kinship untouched.'),
 316: dict(fam='B', legos='திங்கக்கிழமை=on Monday · அவாவின்ரை அண்ணனை=her brother · கூட்டிக்கொண்டு வர=to bring · அவாவாலை முடியும்=she could · எண்டு நினைக்கிறீங்களா=do you think that',
           note='tags gone; yes/no "do you think" grows with its quotative (8) exactly as 327/337 did in pass 2. Kinship untouched.'),
 332: dict(fam='B', legos='அவற்றை தங்கச்சிக்கு=for his sister · புது வாழ்க்கை=a new life · அமைச்சு குடுக்க=to build · அவராலை முடியும்=he can', note='tag gone. Kinship untouched.'),
 # ---- D: Indian perfect -யிட்ட- → Jaffna -ட்ட- ----
 517: dict(fam='D', tamil_change=True, legos='ஆனால்=but · அவை ஒண்டாய்=together · போட்டினம்=they left', note='D: போயிட்டினம் → போட்டினம். NATIVE CHECK.'),
}
# Held: L35 gaps no move closes inside 8 syllables without losing the seed's point. Default = leave as drafted;
# Kai or the builder decides. (485, 501, 524, 573, 587, 599, 614)
HELD = {
 485: '"nothing else … me" / "would make … happier": எனக்கு சந்தோஷம் தராது is 9.',
 501: '"if only … could": என்னாலை முடிஞ்சால் நல்லாய் இருக்கும் is 11 (pass 2 split it on purpose, as 11/563/564).',
 524: '"in … minutes": மூண்டு நாலு நிமிஷத்திலை is 9.',
 573: '"that makes … special": the holidays and very sit inside; whole is 15.',
 587: '"she … insist" / "that … should": முந்தி கட்டாயப்படுத்துவா is 9.',
 599: '"I\'d have been … drive": சந்தோஷமாய் கார் ஓட்டியிருப்பன் is 10.',
 614: '"where … live": உங்கடை குடும்பம் இருக்கிற இடத்துக்கு is 14.',
}
