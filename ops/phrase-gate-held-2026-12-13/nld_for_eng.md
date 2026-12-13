# Dutch held phrase sets: 41 read, 9 A, 29 B, 3 C

**41 held phrase sets read on the unbuilt seeds of nld_for_eng. A, phrases genuinely poor: 9. B, phrases good and the check is wrong for this LEGO: 29. C, cannot pass as cut, the seed's LEGO cut has to change: 3.** Seven in ten of Dutch's holds are the gate, not the builder. The gate's variety numbers are measured on the English prompt, and they do not separate the good sets from the padded ones: both fall in the same range.

Built on #692·AV (/d/eae7d28d), which found the spend; this page rules on the content.

## What was read

- The gate: `services/course-builder/lib/phrase-generation.cjs`, `phrase-generation-v4.cjs`, `phrase-scorer.cjs`, `phrase-holds.cjs`, `routes/phrases-v4.cjs`, `validation.cjs` (known-side check), `tools/frame-layer/pattern-diversity.cjs`, `declaration.cjs`, `frame-tagger.cjs`.
- All 47 holds from `GET /api/phrases/held/nld_for_eng`, every phrase in both languages, each against its seed sentence. NEIGH, JUNCT and POS were recomputed by hand from the stored phrases and match the gate's stored numbers.
- Build state: stopped, left stopped. "626 of 668" is a count of finished seeds, not a position. 42 seeds have nothing saved, scattered from 306 to 636. 40 of them carry holds.
- The 47 holds break down as: 41 real sets on unbuilt seeds (ruled below); 6 malformed requests where the builder sent two English words as the LEGO ("dared = to", "I = knew", "had = broken", "a = cup", "or = tea", "that = would"), 4 of them on seeds 621, 623, 624 that have since been saved. Those six are a request fault, neither phrase quality nor gate.

## How the gate works, in numbers

- One retry, then hold: `MAX_GATE_RETRIES = 1`. **All 47 show attempts = 2.**
- **The retry does not start from scratch.** It is a full new Opus call, but it carries the refused set and the gate's reasons with "Rewrite the whole set. Keep what was fine, replace what is named below."
- Tom's floor, at least 4 BUILD + 5 USE, is met by all 41: every set has 4 BUILD and 5 to 10 USE. None is held for volume.
- Variety floors, counted over n = BUILD + USE, all on the **English** text: FRAME 0.34, POS 0.34, NEIGH 0.30, JUNCT 0.50.
  - FRAME = distinct matrix-clause shapes ÷ n. Three shapes fail even at the 9-phrase floor (3 ÷ 9 = 0.33); 9 to 11 phrases need 4 shapes, 12 need 5. Writing more phrases raises the bar.
  - POS = positions used out of initial, medial, final ÷ 3. One position = 0.33, fails.
  - NEIGH = (distinct words to the left + distinct words to the right) ÷ 2n. JUNCT = distinct left-right pairs ÷ n.
- A phrase-level fault (untaught English word, stapled opener, duplicate) drops that phrase and the rest is judged again. A variety miss names no phrase, so nothing can be dropped to cure it.
- What held the 41: variety floors and nothing else 33 (3 of them on POS alone); variety plus a stapled-opener flag 2 (S306, S634); stapled opener alone 2 (S435, S502 L1); untaught English word 3; duplicate 1.

## A: the phrases are poor, the gate was right — 9 sets

Seeds 475, 483 L2, 485, 496, 537, 544, 545, 622 L1 ("I knew that"), 626.

1. **S537 "I was wrong" → "ik had het mis".** Eight of eleven staple the LEGO to an unrelated clause with "and". "they want to travel and i was wrong" → "ze willen reizen en ik had het mis"; "she can't provide all the answers and i was wrong" → "ze kan niet alle antwoorden geven en ik had het mis"; "we moved and i was wrong" → "we verhuisden en ik had het mis". Grammatical in both languages, meaningless as sentences. Held on NEIGH 0.27, JUNCT 0.45.
2. **S545 "it's your turn" → "het is jouw beurt".** Same padding, seven of eleven. "it's your turn and they don't want to travel" → "het is jouw beurt en ze willen niet reizen"; "it's your turn and she can't provide all the answers" → "het is jouw beurt en ze kan niet alle antwoorden geven".
3. **S626 "I'm not thirsty" → "ik heb geen dorst".** All nine are chains of "and". "we've been waiting for the news and I'm not thirsty" → "we wachten op het nieuws en ik heb geen dorst" (the Dutch also drops the English tense); "I'm too tired and I'm not thirsty and I need to lie down" → "ik ben te moe en ik heb geen dorst en ik moet gaan liggen".
4. **S475 "there are" → "er zijn".** Five of ten use an English word the learner has not been given. "how many there are" → "hoeveel er zijn"; "it doesn't matter how many there are" → "het maakt niet uit hoeveel er zijn". The course taught "hoeveel" as "how much". Dropping the five leaves 2 BUILD + 3 USE, under the floor.
5. **S483 L2 "isn't easy" → "is niet makkelijk".** Five of eleven use untaught English gerunds: "climbing isn't easy" → "klimmen is niet makkelijk"; "not being able to change isn't easy" → "niet kunnen veranderen is niet makkelijk". Tom's exact-form ruling of 15 June refuses these, and the gate applied it correctly. Also "what he should do isn't easy" → "wat hij moest doen is niet makkelijk": the Dutch says "had to".

The other four: S485 "nothing would" (six of ten are "nothing would stop him/us…", three verbs across ten phrases); S544 "whoever said" ("it isn't true that whoever said that they're lucky never told the truth" → "het is niet waar dat wie ook zei dat ze geluk hebben nooit de waarheid vertelde"; "told the truth" five times); S496 (one untaught "however", and "zelfs als ze willen, ik ben niet van plan te verhuizen" lacks Dutch inversion); S622 L1 (one phrase appears in both BUILD and USE).

## B: the phrases are good and the check is wrong — 29 sets

Seeds 306, 345, 348, 367, 370, 379, 387, 404, 415, 435, 444, 491, 494 L3, 497, 502 L1, 502 L3, 506, 509, 515, 521 L2, 565, 571 L2, 581, 584 L3, 587, 589, 604, 634, 636 L2.

1. **S604 "she offered" → "ze bood aan".** 4 BUILD + 5 USE, exactly Tom's floor. "she offered to give an excuse" → "ze bood aan een excuus te geven"; "this towel isn't dry and she offered to fetch a new one" → "deze handdoek is niet droog en ze bood aan om een nieuwe te halen". English left neighbours: start, "and" = 2. Right: "to", end = 2. **NEIGH 4 ÷ 18 = 0.22 < 0.30. JUNCT 3 ÷ 9 = 0.33 < 0.50.** The floor wants 6 distinct neighbours; English allows one word after "she offered". The same nine phrases counted on the Dutch, where the learner speaks: NEIGH 0.61, JUNCT 1.00.
2. **S306 "who's talking to your friend" → "die met jouw vriend praat".** "my mother who's talking to your friend couldn't come yesterday" → "mijn moeder die met jouw vriend praat kon gisteren niet komen". **FRAME 4 ÷ 12 = 0.333 < 0.34.** The same four shapes over eleven phrases, 0.36, pass. Held for writing one phrase more. Its second reason is a false alarm: "why is her sister who's talking to your friend unfriendly" was tagged as a stapled opener, and there is none.
3. **S581 "he'd like" → "hij zou graag".** Thirteen phrases. "he'd like to become more patient" → "hij zou graag geduldiger worden"; "he'd like to have seen their new baby" → "hij zou graag hun nieuwe baby hebben gezien". English right neighbour is "to" in twelve of thirteen. **NEIGH (2 + 2) ÷ 26 = 0.15. JUNCT 3 ÷ 13 = 0.23.** On the Dutch, where a different verb or adverb follows each time: 0.58 and 1.00.
4. **S387 "was right" → "gelijk had".** "even if he was right I was angry" → "zelfs als hij gelijk had was ik boos"; "although my sister was right my father was angry" → "hoewel mijn zus gelijk had was mijn vader boos"; "I feel as if nobody was right" → "ik voel me alsof niemand gelijk had". Six different subordinators in ten phrases, counted as 3 shapes. **FRAME 3 ÷ 10 = 0.30.** The LEGO is the verb-final form, so it can only live in subordinate clauses, which is the point of teaching it.
5. **S491 "I love" → "ik hou van".** FRAME, NEIGH, JUNCT all pass. "i love red wine after the meal" → "ik hou van rode wijn na het eten"; "i love whatever he says" → "ik hou van wat hij ook zegt". **POS 1 ÷ 3 = 0.33 < 0.34**: a subject + verb LEGO opens its clause. The only way to a second position is to hang it after "and".

Also in B: S435 "yes they could" → "ja dat konden ze" had three BUILD phrases refused as stapled openers ("but yes they could" → "maar ja dat konden ze") while the same wording inside its USE phrases passed. S497 "that sounds as though" is itself the matrix clause: 2 shapes ÷ 11.

Two faults the gate did not catch inside B sets: "I'm not sure but…" → "ik weet niet zeker maar…" (Dutch needs "het"; S415, S435), and no inversion after a fronted clause in S415 ("zelfs als we te laat komen, een tafel voor vier zou geen probleem zijn"), written that way to keep the LEGO in one piece. Those phrases need fixing; the sets are otherwise sound.

## C: cannot pass as cut — 3 sets (there are only three)

1. **S339 "himself quite badly" → "zichzelf behoorlijk".** Seed: "no I think he's hurt himself quite badly". The LEGO is not a unit of meaning, and the only verb the builder could attach is "forgotten": all ten are "he has forgotten himself quite badly" → "hij heeft zichzelf behoorlijk vergeten" with a new subject. One left word, one right word: NEIGH 2 ÷ 20 = 0.10.
2. **S351 "leave on my own" → "alleen laten".** Seed: "no he didn't want to leave me on my own". The English gloss has a hole in it and is fixed to "my". Every phrase is "not leave her on her own" → "haar niet alleen laten", so the LEGO's own English appears in none of the ten. No phrase set can contain it.
3. **S511 "the news took" → "het nieuws deed er".** Seed: "the news took several hours to reach everyone in the office". The cut welds a noun to half of "er … over doen". Every phrase is "the news took two days on monday" → "het nieuws deed er maandag twee dagen over". It can only open a sentence: POS 1 ÷ 3.

S537, S545 and S626 lean the same way: a whole sentence as one LEGO can only be varied by coordination, which is what produced the padding. S544's seed Dutch, "wie ook zei dat…", is itself doubtful.

## The one change

**Count NEIGH and JUNCT on the Dutch phrase, not on the English prompt.** Of the 20 real sets held on those two floors, 9 pass both at their full size and are released as they stand (348, 379, 494, 502 L3, 515, 565, 581, 584, 604; 634 follows once its one flagged phrase is dropped). The padded sets stay held on the same count: 537 scores 0.27 / 0.45, 545 0.27 / 0.36, 544 0.18 / 0.27, 626 0.22 / 0.33, 339 0.25 / 0.40. On the English, good and padded sets score alike; on the Dutch they separate.

Next largest: make FRAME a count, "at least 3 shapes", instead of a ratio. That releases 8 more (306, 367, 370, 387, 415, 571, 587, 589). Both together clear 17 or 18 of the 29 B sets and none of the A sets.

Not recommended: capping the divisors at the 9-phrase floor releases 5. Turning the variety floors to report-only releases 33, the padded sets 537, 545, 626, 485 and 544 among them.

## Gaps

- Only the last attempt is stored. What the first attempt looked like, and so whether the retry improved or worsened a set, cannot be read.
- When a bad phrase is dropped and the rest judged again, the second verdict is not stored. S496 loses one phrase, is left with 4 BUILD + 5 USE, and was still held; the reason is not on record.
- Seeds 538 and 609 have nothing saved and no hold. Why they are empty is not answered here.
- FRAME shapes come from a model-assigned tag, so those numbers were read from the gate, not recomputed.
