# Russian (rus_for_eng): the 32 held phrase sets, ruled

**32 held sets read, all 32 ruled: 7 A (phrases poor), 17 B (phrases good, the check is wrong for this LEGO), 8 C (the seed or its LEGO cut must change).**

Read-only audit, 13 Dec 2026, job #744·AV. Nothing was built, retried or written.

## The verdict for Russian

The gate is the larger problem, but not for the reason in the brief. This is not a late-seed effect.

- The build did not stop at seed 636. It built 636 of 668 seeds and ended early. The 32 empty seeds are scattered from 311 to 668. One held LEGO empties its whole seed: 31 of the 32 empty seeds each carry exactly one hold. The 32nd is seed 668, which has no hold on record.
- Vocabulary is not short at seed 311 and beyond. What predicts a hold is the **shape of the LEGO**, not the seed number: a LEGO that is a whole clause, a sentence opener, or half of a fixed English collocation.
- 28 of the 32 holds cite one of four variety floors (FRAME, POS, NEIGH, JUNCT). Those floors are in the gate but **not in the brief the model is given**. The v4 brief replaced the older section that printed them. The model first learns they exist in the reasons for its one and only retry.
- The floors are worker-set numbers (marked `[SPEC:worker]` in `tools/frame-layer/pattern-diversity.cjs`), not Tom's. Tom's floor of 4 BUILD and 5 USE was met by every one of the 32 sets.

## Attempts

Every set: exactly 2 attempts, both on the night of 12 to 13 Dec (20:27Z to 00:42Z). The code allows one retry (`MAX_GATE_RETRIES = 1`). The retry is **not from scratch**: it is a fresh Opus call that carries the first set and the gate's reasons, with the instruction "Rewrite the whole set. Keep what was fine, replace what is named below." After the second refusal the set is held and no model is called again until a person asks.

**Gap:** the hold record keeps only the second attempt. First-attempt phrases and reasons are not retained anywhere I can read, so I cannot say what the retry changed.

## What each floor demands

All four are measured on the **English** side, on the single word either side of the LEGO, n = phrases in the set.

| Floor | Rule | What it takes |
|---|---|---|
| FRAME ≥ 0.34 | distinct frame shapes of the main clause ÷ n | 4 shapes at n = 9 to 11; 5 at n = 12 or 13. More phrases raises the bar |
| POS ≥ 0.34 | positions used (first, middle, last) ÷ 3 | one position scores 0.333 and fails; two needed |
| NEIGH ≥ 0.30 | (distinct words to the left + distinct words to the right) ÷ 2n | 6 distinct neighbours at n = 10; 7 at n = 11 |
| JUNCT ≥ 0.50 | distinct left-and-right pairs ÷ n | 5 pairs at n = 10; 6 at n = 11 |

I recomputed every set with the gate's own scoring function. All 32 reproduce the gate's numbers.

## B: phrases good, check wrong (17)

S409, S426, S430, S437, S469, S476, S483, S503, S506, S510, S519, S520, S565, S572, S602, S649, S654.

**1. S520 "it might have happened | это могло случиться". FRAME 3 ÷ 10 = 0.30, needs 0.34.**
Every other measure is at or near the top: all three positions, NEIGH 0.60, JUNCT 1.00 (ten different neighbour pairs in ten phrases).
- it might have happened last night | это могло случиться вчера вечером
- whatever he says, it might have happened under the bridge | что бы он ни говорил, это могло случиться под мостом
- who said that it might have happened during the war? | кто сказал, что это могло случиться во время войны?
- sounds as though it might have happened on the road | звучит так, как будто это могло случиться на дороге

Why the check is wrong: the LEGO is itself a main clause, so whenever it leads, the frame shape is the LEGO's own, every time. When it sits under "I heard that", "who said that", "sounds as though", "she said that", all of those score as the same empty shape. Five different openers count as one. The same arithmetic holds S409, S476, S506, S510, S519, S572 and S469.

**2. S565 "more carefully | более внимательно". POS 1 ÷ 3 = 0.333, needs 0.34.**
Twelve phrases, FRAME 0.75 (nine shapes), NEIGH 0.42, JUNCT 0.75. The gate says: put "more carefully" initially, medially AND finally.
- I would like you to think more carefully | я бы хотел, чтобы ты думал более внимательно
- next time he'll choose the job more carefully | в следующий раз он выберет работу более внимательно
- they need to listen to every word more carefully | им нужно более внимательно слушать каждое слово

English puts this adverb last. The Russian does move it (7 of the 12 targets have it mid-sentence), but position is measured on the English. S602 "in the first place | вначале" is held the same way.

**3. S503 "I hate | я ненавижу". Every variety floor passes. Held for one comma.**
- i hate the way you try | я ненавижу, как ты пытаешься (refused as a "comma-tag")
- i hate when they're not ready yet | я ненавижу, когда они ещё не готовы
- i'm sure that i hate to live in a city | я уверен, что я ненавижу жить в городе

Russian punctuation requires a comma before a subordinate clause. The gate already knows this about Slovak (`REQUIRED_COMMA_CLAUSE_OPENERS` in `validation.cjs` lists Slovak only, after 26 of 28 Slovak rejects proved false). Russian has the same rule and no entry. Ukrainian will too.

**4. S426 "they're unhappy | они несчастны". Every variety floor passes. Held for one duplicate.**
- BUILD: why they're unhappy | почему они несчастны
- USE: why are they unhappy? | почему они несчастны?

4 BUILD + 7 USE. Drop the USE copy: 4 + 6, still above Tom's 4 + 5. The gate drops other single bad phrases and re-judges; a duplicate it treats as fatal to the whole basket. S654 "I'm not sure if | я не уверен, что" is the same: 4 + 7, one phrase written twice, 4 + 6 without it.

**5. S430 "wouldn't be possible | было бы невозможно". NEIGH (2 left + 4 right) ÷ 22 = 0.27, needs 0.30. JUNCT 4 ÷ 11 = 0.36.**
- it wouldn't be possible to win everything | было бы невозможно выиграть всё
- even if he wanted to, it wouldn't be possible to kill those ants | даже если бы он хотел, было бы невозможно убить тех муравьёв
- we need to get ready because later it wouldn't be possible | нам нужно приготовиться, потому что позже было бы невозможно

The Russian is impersonal and needs no subject. English needs "it", so the left neighbour is "it" in ten of eleven phrases and can be nothing else. S437 "they wanted" (always followed by "to"), S483 "it's not meant" (always "to") and S649 "are you ready" (always "to") fail on the same fixed English continuation.

One honest caution on the B sets: nearly all of them lean on the same stock wrappers ("I'm sure that", "she said that", "who said that", "your friend said that"). The gate's instinct to want more varied main clauses is sound. The fault is that the model was never told, and that the measure cannot see variety when it is there.

## A: phrases poor (7)

S311, S370, S436, S472, S541, S553, S651.

**1. S370 "that I knew | кого знаю". Repetitive.** All ten phrases are "I met someone that I knew" re-wrapped.
- I met someone that I knew | я встретил кого-то, кого знаю
- who said that I met someone that I knew | кто сказал, что я встретил кого-то, кого знаю
- I met someone that I knew and he's happy to help you | я встретил кого-то, кого знаю, и он рад тебе помочь

**2. S436 "minimum | минимальное". Repetitive, and one phrase broken.** Nine of ten are "the minimum number" or "a minimum number", seven of them "of students".
- they already know the minimum number of students | они уже знают минимальное количество студентов
- this year they take the minimum number of students | в этом году они принимают минимальное количество студентов
- they could cut the minimum | они могли бы сократить минимальное (a neuter adjective left with no noun)

**3. S541 "it's a good idea | хорошая идея". Ungrammatical Russian when embedded.** The LEGO drops "это", which works at the head of a sentence and nowhere else.
- I'm sure that it's a good idea | я уверен, что хорошая идея (needs "что это хорошая идея")
- it isn't true that it's a good idea to sell the company | это неправда, что хорошая идея продавать компанию

**4. S651 "what do you think | что вы думаете". Repetitive.** Two tails in BUILD, one stamp in USE.
- what do you think about what they were doing | что вы думаете о том, что они делали (four times, with a time phrase added)
- it's getting late but what do you think | становится поздно, но что вы думаете ("… but what do you think" five times)

**5. S311 "three | три". Repetitive.** Thirteen phrases, two nouns.
- she sent three emails last week | она прислала три письма на прошлой неделе
- he said that she sent three emails | он сказал, что она прислала три письма
- i'm worried because she sent three emails | беспокоюсь, потому что она прислала три письма

Also A: S472 "is that | в том, что" (only two subjects, "the question" and "part of the problem", across eleven phrases) and S553 "is very ugly | очень некрасивая" (bed, dog, she; the seed's own "church" never used).

## C: the seed or its LEGO cut must change (8)

S419, S449, S502, S518, S524, S536, S618, S635.

**1. S419. The seed's Russian means the opposite.**
Seed: If they want people to like them. | Если они хотят, чтобы люди им нравились.
"чтобы люди им нравились" says that *they* like *people*. "People to like them" is "чтобы они нравились людям". Every one of the eleven phrases repeats the error. No phrase set should pass this.

**2. S502. The seed's Russian is not grammatical, and the LEGO has no subject.**
Seed: She almost got lost because she turned left instead of right. | Она почти потерялась, потому что повернула налево вместо правого.
"вместо правого" is not Russian for "instead of right" (it wants "а не направо"). The LEGO "she turned left | повернула налево" drops "она", so outside the seed the phrases have no subject:
- i'm sure that she turned left | я уверен, что повернула налево

(It also failed FRAME at 3 ÷ 9 = 0.333 against 0.34.)

**3. S449 and S536. The LEGO bakes in English reported-speech tense.**
"they were almost ready | они почти готовы": English past, Russian present. That is right only after a past reporting verb, which is why all ten phrases are "… said that they were almost ready", and why this one is wrong:
- I'm sure that they were almost ready | я уверен, что они почти готовы

S536 "was bad | это плохо" is the same fault:
- to lose hope was bad | терять надежду - это плохо

**4. S618 "a long time | долгим временем". A case-bound calque.**
Seed: It doesn't feel like a long time. | Это не кажется долгим временем.
The LEGO is in the instrumental case and only fits after "be" or "seem", so twelve phrases all end "be a long time":
- twenty years won't be a long time | двадцать лет не будет долгим временем
- why is it meant to be a long time | почему она должна быть долгим временем

**5. S524 "or four minutes | или четыре минуты". The cut makes no sense alone.**
Seed: I'll call you back in three or four minutes. Cut away from "three", the model can only pair it with "an hour":
- we had to sit an hour or four minutes | нам пришлось сидеть час или четыре минуты
- the news took an hour or four minutes to reach everyone | новости заняли час или четыре минуты, чтобы дойти до всех

(The gate's stated reason was a "stapled opener" on "or four minutes ago", which is the LEGO's own first word. Wrong reason, right refusal.)

Also C: S518 "myself having | что у меня будет" (not something a learner means; "i don't think of myself having real hope") and S635, where the single LEGO is the whole seed sentence "that is Jane's bag".

## The one change that would unblock the most sets

**Tell the model the four floors before its first attempt.** Put the scored-against section back into the v4 brief, with the numbers for the size of set it is about to write. 28 of 32 Russian holds cite a floor the model was not shown until its last chance. This is a prompt change, not a loosening of the gate.

I did not test it: this job could not call the model. So it is the best-supported change, not a proven one.

Smaller changes, in order of sets freed for Russian:
1. FRAME: count the opener the learner hears, so "I heard that" and "sounds as though" are two shapes, not one. Frees up to 8.
2. NEIGH and JUNCT: do not count a side the English fixes ("it" before, "to" after). Frees 4.
3. POS: do not ask an English sentence-final adverb to move. Frees 2.
4. Duplicates: drop the copy and re-judge, as the gate already does for other single bad phrases. Frees 2.
5. Add Russian to the required-comma list. Frees 1 here, and the same rule exists in Ukrainian.
6. Hold the LEGO, not the seed. Frees no set, but 31 Russian seeds are empty for the sake of 31 LEGOs.

The 8 C seeds need Kai's builder, not the gate: S419 and S502 need their Russian corrected, the rest need a different cut. The 7 A sets should clear on a normal retry once the floors are in the brief.

## Gaps

- First attempts are not kept, so "what did the retry change" is unanswered.
- The S483 hold is stale: the seed has since been saved with the same LEGO at a different position. Counted as B.
- Seed 668 is empty with no hold on record. Cause not found.
- The Russian rulings are one model's reading, not a native speaker's. The two I am surest of, and which matter most, are S419 (meaning reversed) and S541 (missing "это").
