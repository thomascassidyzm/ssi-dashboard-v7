# Hebrew (heb_for_eng): the 38 held phrase sets

**38 held sets read, every phrase in both languages: 22 are B (good phrases, wrong check), 9 are A (poor phrases), 7 are C (the LEGO pair itself is wrong).** The gate is the bigger problem, but not the only one: one set in four is poor writing and one in five is a bad LEGO that no phrase writer can rescue.

## How the sets got held

- All 38 went through the v4 phrase door on 13 Dec between 06:22 and 10:09 UTC. Each had exactly **2 attempts**: one Opus call, then one retry. 76 Opus calls, 0 sets landed.
- The retry is not a blind restart. It is a fresh Opus call with the same brief plus the refused set and the gate's reasons, told to "rewrite the whole set, keep what was fine" (`phrase-generation.cjs`, `retryPrompt`; `MAX_GATE_RETRIES = 1`).
- No set was held twice and none was re-held under a different split.
- The hold keeps only the second attempt. The first attempt's phrases are not stored anywhere I can read, so I cannot say what the retry changed.

## What the check does (the part that matters)

The variety check reads **one English word either side of the LEGO** (`tools/frame-layer/pattern-diversity.cjs`):

- NEIGH = (different left words + different right words) ÷ (2 × number of phrases), must reach 0.30
- JUNCT = different left-and-right pairs ÷ number of phrases, must reach 0.50
- POS = the LEGO must sit in at least 2 of start / middle / end of the English sentence
- FRAME = different sentence shapes ÷ number of phrases, must reach 0.34

Three facts follow, all read from the code:

1. **The bar rises with every extra phrase.** Both sums divide by the number of phrases written. Tom's floor is 4 BUILD + 5 USE = 9 phrases, which needs 6 different edge words and 5 different pairs. A 13-phrase set needs 8 and 7. The builders wrote 9 to 13 phrases, so writing more than the floor is punished.
2. **The v4 brief never tells the writer these rules.** The older brief listed the neighbour and position floors; the v4 brief replaces that block and mentions frames only. The writer first hears "NEIGH" in the refusal, with one retry left.
3. **"Contains the LEGO" is tested word by word** (`checkWordContainment`), and Hebrew joins ש, כש, ו to the next word. So "שהיא" is not counted as containing "היא", and a correct sentence is refused.

## B: good phrases, wrong check (22 sets)

Eleven of these clear both floors with the edge words they already have, if the sum is taken over a 9-phrase set: S303 L1, S312 L2, S408 L1, S427 L2, S469 L1, S476 L2, S508 L2, S510 L1, S533 L1, S540 L1, S577 L2. (S303 and S540 each also carry a refused "but …" opener, and S303 two joined-prefix refusals; nine of the eleven are held on these two numbers alone.) The rest: joined-prefix refusals (S361 L1, S502 L1, S667 L1), a frame score that misses by a hair (S528 L1, S565 L1, S597 L1), position read on the English side (S592 L1, S620 L4), and LEGOs where English grammar fixes the next word as "to" (S354 L1, S579 L1, S586 L1).

**1. S502 L1 "she almost got lost" / היא כמעט הלכה לאיבוד.** Variety is perfect: NEIGH 14/20 = 0.70, JUNCT 10/10 = 1.00. It is held only because 7 of 10 phrases "do not contain the LEGO". They do:

- "they thought she almost got lost" / הם חשבו שהיא כמעט הלכה לאיבוד
- "he said she almost got lost in italy" / הוא אמר שהיא כמעט הלכה לאיבוד באיטליה
- "nobody told me she almost got lost" / אף אחד לא אמר לי שהיא כמעט הלכה לאיבוד

The word test sees "שהיא", not "היא". This is the same fault as French "qu'il", already fixed for component rows by using a plain substring test.

**2. S303 L1 "I think that he wants" / אני חושב שהוא רוצה** (13 phrases). NEIGH 6/26 = 0.23, JUNCT 5/13 = 0.38: refused. The same 6 edge words and 5 pairs in a 9-phrase set give 6/18 = 0.33 and 5/9 = 0.56: passed. Two more phrases were refused for containment (ש joined to אני) and one as a "stapled opener" for starting with "but", which is exactly the kind of different left word the check is asking for.

- "i think that he wants to find out what to say" / אני חושב שהוא רוצה לגלות מה להגיד
- "although i think that he wants to pay" / אף על פי שאני חושב שהוא רוצה לשלם (refused: containment)
- "but i think that he wants to read" / אבל אני חושב שהוא רוצה לקרוא (refused: opener)

**3. S565 L1 "I'd have thought about it" / הייתי חושב על זה.** Exactly Tom's floor, 4 + 5. NEIGH 0.44 and JUNCT 0.78 pass. Held on FRAME alone: 3 shapes ÷ 9 phrases = 0.333 against a floor of 0.34. It misses by 0.007.

- "I'd never have thought about it" / אף פעם לא הייתי חושב על זה
- "instead of giving an excuse I'd have thought about it years ago" / במקום לתת תירוץ הייתי חושב על זה לפני שנים

S597 L1 "I suspect that he's heard" fails the same way: 4 shapes ÷ 12 = 0.333.

**4. S620 L4 "last" / בפעם האחרונה.** Refused on POS: "the LEGO sits in 1 position, put 'last' initially, medially AND finally." English "we last saw" can only hold "last" in the middle. In the Hebrew the LEGO already sits in all three places:

- "we last talked about how it all started" / בפעם האחרונה דיברנו על איך הכול התחיל (start)
- "since we last saw each other we moved" / מאז שראינו אחד את השני בפעם האחרונה עברנו (middle)
- "it's a long time since we last saw each other" / עבר הרבה זמן מאז שראינו אחד את השני בפעם האחרונה (end)

The learner speaks the Hebrew. The check counts the English.

**5. S476 L2 "for the end of" / לסוף** (12 phrases). JUNCT 6/12 passes. NEIGH 6/24 = 0.25 fails; over 9 phrases it is 6/18 = 0.33 and passes. A LEGO that ends in "of" can only be followed by "the" or "this"; the real variety is the noun after it (meal, film, games, war, year), which the check does not look at.

- "we would like to stay for the end of the meal" / אנחנו היינו רוצים להישאר לסוף הארוחה
- "why don't you want to wait for the end of this year" / למה אתה לא רוצה לחכות לסוף השנה

## A: poor phrases (9 sets)

S311 L4, S369 L2, S492 L3, S518 L3, S526 L1, S531 L1, S536 L1, S557 L1, S666 L1. The gate was right to refuse these, though it often gave the wrong reason.

**1. S518 L3 "exactly the same problem" / בדיוק אותה בעיה.** A grammar error in five phrases: בעיה is feminine, so "they had" must be הייתה להם, not היה להם. One phrase is also written twice, as a BUILD and as a USE.

- "they had exactly the same problem years ago" / היה להם בדיוק אותה בעיה לפני שנים (twice)
- "before we moved they had exactly the same problem" / לפני שעברנו היה להם בדיוק אותה בעיה

The gate caught the repeat. It did not catch the grammar.

**2. S536 L1 "I used to think" / פעם חשבתי.** Ten of eleven phrases are the same sentence with a new tail: NEIGH 3/22 = 0.14, two sentence shapes.

- "i used to think that she was right" / פעם חשבתי שהיא צודקת
- "i used to think that it was stupid" / פעם חשבתי שזה היה טיפשי
- "i used to think that they're not serious" / פעם חשבתי שהם לא רציניים

**3. S666 L1 "what do you all think" / מה כולכם חושבים.** Six of seven USE phrases are "(any sentence) but what do you all think".

- "he's heard a thousand stories but what do you all think" / הוא שמע אלף סיפורים אבל מה כולכם חושבים
- "maybe we should open the door but what do you all think" / אולי אנחנו צריכים לפתוח את הדלת אבל מה כולכם חושבים

**4. S531 L1 "it isn't true" / זה לא נכון.** Seven of ten phrases are "if it isn't true", and the USE sentences are tangled double negatives.

- "I'm going to find out if it isn't true that they're not serious" / אני הולך לגלות אם זה לא נכון שהם לא רציניים
- "do you mind if it isn't true" / אכפת לך אם זה לא נכון

**5. S369 L2 "I saw several horses" / ראיתי כמה סוסים.** One phrase appears as both BUILD and USE, and the set has 3 sentence shapes in 10. Two further phrases were refused wrongly (ש joined to ראיתי), but the set fails without them.

- "I saw several horses and I wanted her to know" / ראיתי כמה סוסים ואני רציתי שהיא תדע (twice)
- "even if I saw several horses that's not a problem" / גם אם ראיתי כמה סוסים זו לא בעיה

## C: the LEGO pair is wrong (7 sets)

S490 L3, S535 L3, S536 L3, S544 L1, S573 L3, S626 L1, S655 L1. No rewrite of the phrases can pass these. The split or the translation has to change first.

**1. S544 L1 "whoever said" / מי שלא אמר.** The Hebrew says "whoever did not say". Every phrase carries the opposite meaning. The English seed is "I want to find whoever said that you can't win but it's getting late".

- "I must agree with whoever said that it's very important" / אני חייב להסכים עם מי שלא אמר שזה מאוד חשוב

**2. S536 L3 "was bad" / זה רע.** The Hebrew is "it is bad": present tense, with a pronoun the English lacks. The English seed is "I think that it was bad but we can change it".

- "he wanted to know if watching television was bad" / הוא רצה לדעת אם לראות טלוויזיה זה רע

**3. S573 L3 "very special" / למיוחדים מאוד.** The Hebrew carries a joined ל that only fits after להפוך (to turn into). The writer used להיות, so ten of eleven phrases are ungrammatical.

- "they need to become very special" / הם צריכים להיות למיוחדים מאוד

**4. S490 L3 "anyone ever again" / על אף אחד שוב.** The Hebrew includes על (about) and means "no one", which needs a negative. The left word can only ever be "about" or "for", and the phrase can only end a sentence: NEIGH 4/22 = 0.18. Without a negative it is wrong Hebrew:

- "could they speak about anyone ever again" / הם יכולים לדבר על אף אחד שוב

**5. S655 L1 "I think that you're doing" / אני חושב שאת מצליחה.** מצליחה means "succeeding", so the LEGO only completes with one word. All ten phrases end the LEGO with "great":

- "life isn't easy but I think that you're doing great" / החיים לא קלים אבל אני חושב שאת מצליחה נהדר

The other two: S535 L3 "the wrong job" / בעבודה הלא נכונה (the Hebrew includes "in", the English does not, so every one of 12 phrases has "in" on the left), and S626 L1 "no I'm not thirsty" / לא אני לא צמא (a whole utterance as a LEGO; it can only be quoted: "I told her no I'm not thirsty a moment ago").

## The one change that unblocks the most sets

**Score NEIGH and JUNCT against Tom's floor of 9 phrases, not against however many were written.** In code: divide by `min(n, 9)` in `pattern-diversity.cjs`. That clears the variety refusal on 11 of the 38 (half of the B sets; 9 of them have no other refusal), lets none of the A or C sets through on their numbers, and stops punishing a builder for writing 13 phrases instead of 9. It is one line and makes the check simpler.

Runner-up, specific to Hebrew and any script that joins small words: test "contains the LEGO" as a plain substring. That clears S502 and S361 outright, removes refusals inside S303 and S369, and frees the writer to use ש-clauses, which is where different left words come from in Hebrew. One writer was already dodging it by adding a pronoun: "אני בטוח שאנחנו ניסינו הרבה פעמים".

Neither change touches the 7 C sets. Those need the LEGO pairs re-cut, and S518's היה להם + feminine noun needs a rule of its own.

## What I could not do

- **Seed sentences.** The course builder stopped answering (502) partway through, so I could not pull the Hebrew seed sentences. C rulings rest on the LEGO pair and its phrases; the two English seeds quoted come from a committed Welsh file. Restarting the service was outside my brief.
- **"Unbuilt seeds."** For the same reason I could not confirm which of seeds 303 to 667 are built. All 38 live holds are ruled.
- **No gate re-run.** Every figure is recomputed from the stored phrases with the gate's own committed neighbour reader, and matches the gate's stored numbers on every set. The "passes at 9" figures assume the 9 kept phrases keep the edge words the set already has. The revalidate route was not used because it can call a model.
- **S586 L1 "I want" / אני רוצה** is ruled B on its numbers, but "I want" as a new LEGO at seed 586 looks like a re-cut of something taught at the start. Worth one look by whoever re-cuts the C sets.

Builds on "Popty: where it spends without making progress" (/d/eae7d28d), which found most holds fail on variety, not correctness. This page adds the per-set reading for Hebrew and the reason why.
