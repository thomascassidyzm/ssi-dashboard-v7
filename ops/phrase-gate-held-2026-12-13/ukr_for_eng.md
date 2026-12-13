# Ukrainian (ukr_for_eng): the held phrase sets, read and ruled

**22 held sets read (every one on file). A: 6 poor phrases. B: 9 good phrases, check wrong. C: 7 cannot pass as cut. Two of the 22 sit on seeds that have since been built another way (303, 318); on the 18 seeds still empty the split is A 6, B 7, C 7.**

Job #743·AV, 13 December 2026. Read-only: nothing was built, retried, released or written. Holds read from `GET /api/phrases/held/ukr_for_eng`, seeds from `GET /api/seeds/ukr_for_eng`, built state from `GET /api/build/seed-grid/ukr_for_eng`, all on the course builder.

## The answer to Monday's question, for Ukrainian

Neither "the gate is too strict for late seeds" nor "the builders write poor phrases" is the main story. The floors do not get harder because a seed is late; nothing in them reads the seed number. What goes wrong is the **shape of the LEGO**, and late seeds have more of the awkward shapes:

- a LEGO that is itself the opening clause ("I think that", "I think that that is"), which the frame floor counts as one frame stamped again;
- a LEGO that is a whole sentence ending in "sir" or "madam", which can only ever sit at the end;
- a LEGO whose English only matches its Ukrainian inside one sentence ("is ready" for не будуть готові, "was bad" for це погано), so every phrase has to rebuild that one sentence.

Add two Ukrainian-specific faults in the checks (below) and that is 16 of the 22. The remaining 6 are honestly poor sets and the gate was right to refuse them.

## Where the course stands

| | |
|---|---|
| Seeds | 668 |
| With LEGOs | 645 |
| Empty | 23: 308, 385, 396, 477, 489, 490, 499, 533, 534, 536, 544, 572, 580, 581, 582, 583, 584, 623, 636, 643, 650, 653, 659 |
| Empty and held at the phrase gate | 18 seeds, 20 holds (308 and 490 carry two each) |
| Empty with no hold | 5: 581, 582, 583, 584, 659. The phrase gate does not explain these |
| Held but already built | 303, 318. The builder recut the LEGO and went on; the old hold is dead weight |

## What the gate asks, from the code

Each LEGO gets **at most two model calls**. The second is not a fresh start: it is the first prompt plus the refused set quoted back plus the reasons, with the instruction "Rewrite the whole set. Keep what was fine, replace what is named below." (`MAX_GATE_RETRIES = 1`, `phrase-generation.cjs`). After the second refusal the LEGO is held, the builder is told to leave the seed and move on, and no model is called again until a person releases it. **All 22 sets show attempts = 2.** The hold stores only the second set and its reasons; the first set is not kept anywhere I could read, so "did the retry improve it" cannot be answered from the record.

The checks that held these sets:

| Check | What it demands | Sets it refused |
|---|---|---|
| NEIGH | distinct words to the left of the LEGO plus distinct words to its right, divided by twice the phrase count, at least 0.30 | 11 |
| JUNCT | distinct left-and-right pairs divided by phrase count, at least 0.50 | 11 |
| POS | the LEGO in at least 2 of start / middle / end (one position scores 0.33 against a floor of 0.34) | 6 |
| FRAME | distinct opening-clause shapes divided by phrase count, at least 0.34 | 5 |
| Stapled opener | no phrase may begin with a detachable word such as "yes," "but", "or" (a model judges this) | 5 |
| Comma tag | a BUILD phrase that is the LEGO plus a comma plus up to 18 characters is refused as filler. Slovak has an exemption for commas its spelling requires. Ukrainian has none | 5 |
| Known side | English words the learner has not been given | 1 |
| Duplicate | two phrases with the same Ukrainian | 1 |

Two things in that table matter more than the rest.

**The four variety floors are ratios over the number of phrases written.** Write more than the minimum and each floor rises. A builder who meets Tom's floor of 4 BUILD and 5 USE and then adds two good sentences can fail a check the shorter set would have passed. Two sets below were held exactly that way.

**15 of the 22 were held by the variety floors and nothing else that would have stopped them** (14 by the floors alone; seed 623 also had one opener refusal, which leaves 3 BUILD and would not have held it). No grammar check, no vocabulary check and no duplicate check fired on any of the 15.

## B: the phrases are good and the check is wrong (9)

**1. Seed 580, "we've often wanted" / ми часто хотіли. Held by one neighbour.**
12 phrases, 7 distinct neighbours: 7 / 24 = 0.29, floor 0.30, needs 8. The same 7 over 11 phrases is 7 / 22 = 0.32 and passes. The twelfth phrase is what failed it.
- we've often wanted to grow tomatoes somewhere warmer → ми часто хотіли вирощувати помідори десь тепліше
- it's the kind of thing that we've often wanted → це саме те, що ми часто хотіли
- why have we often wanted to sell the company → чому ми часто хотіли продавати компанію

**2. Seed 572, "have you forgotten" / ти забув. Held for writing 13 phrases.**
4 frame shapes over 13 phrases = 0.31, floor 0.34, needs 5. The same 4 shapes over 11 = 0.36 and passes.
- have you forgotten why we can't change it → ти забув, чому ми не можемо змінити його
- she was right but have you forgotten why we moved → вона мала рацію, але ти забув, чому ми переїхали
- it's your turn to take the clean clothes upstairs, have you forgotten → тепер твоя черга відносити чистий одяг нагору, ти забув

**3. Seed 636, "I think that that is" / я думаю, що це. The LEGO is the opening clause.**
3 shapes over 10 = 0.30, needs 4. Every phrase that starts with the LEGO has the same opening clause by definition; the only way to vary the frame is to put something in front, which the set does four times.
- I think that that is Jane's ticket but she forgot it → я думаю, що це квиток Джейн, але вона його забула
- they said that they were almost ready but I think that that is unlikely → вони сказали, що були майже готові, але я думаю, що це малоймовірно
- if you ask me I think that that is a mistake → якщо ти питаєш мене, я думаю, що це помилка

Seed 303, "I think that" / я думаю, що, is the same case: 3 / 12 = 0.25, needs 5. One slip the gate did not see: "мені не треба залишитися довше" should be "залишатися".

**4. Seed 308, "yes" / так, and "yes she's a friend" / так, вона подруга. The seed teaches what the gate bans.**
The seed is "Yes she's a friend of my mother". The opener check refuses any phrase that starts with "yes". So for the LEGO "yes" the builder could only write "said yes": left neighbours {said, saying}, right neighbours {end, just, but}, 5 / 20 = 0.25 (needs 6); pairs 4 / 10 = 0.40 (needs 5).
- she said yes → вона сказала так
- he said yes but she said no → він сказав так, але вона сказала ні

For the second LEGO, four phrases were refused as "stapled opener" for beginning with the LEGO itself, and one more as a comma tag for the comma Ukrainian requires before тому що. Take the two refused BUILD phrases away and 2 remain, under the minimum of 3.
- yes she's a friend because she's kind-hearted → так, вона подруга, тому що вона добра
- I'm not sure but yes she's a friend of my mother → я не впевнений, але так, вона подруга моєї мами

**5. Seed 318, "I don't think" / я не думаю. Two check faults, no variety fault.**
"but I don't think" was refused as a stapled opener. "I don't think he couldn't" → я не думаю, що він не міг was refused as a comma tag: the comma before що is compulsory. The message says "only 3 of the BUILD phrases recombine (2 required)", which reads as a pass; the real cause is that any single reject fails the check. Remove the two and 2 BUILD remain, under 3.
- I haven't seen her and I don't think she wants to come back → я її не бачив і я не думаю, що вона хоче повернутися
- when I'm tired I don't think quickly → коли я втомлений, я не думаю швидко

Also B: **seed 650**, "do you want to go madam" / ви хочете іти, пані, failed position only: a sentence that ends in a form of address is always at the end ("I suspect that you want to go madam → я підозрюю, що ви хочете іти, пані"). **Seed 385**, "did you agree" / ти погодився: three USE sentences used "agreed" ("nobody told me why you agreed → ніхто мені не сказав, чому ти погодився"); the methodology lets English take -ed freely, the check did not, and 7 − 3 = 4 USE is under the floor of 5. This is the least certain B: read strictly, the builder was told and did not fix it.

## A: the phrases are genuinely poor (6)

**1. Seed 544, "whoever said" / хто б не сказав. Ukrainian errors and nonsense.**
The subject of the inner clause is dropped, which changes who is meant:
- whoever said that he couldn't win → хто б не сказав, що не міг виграти (needs він)
- i'm afraid that whoever said that they were almost ready was wrong → я боюся, що хто б не сказав, що були майже готові, помилявся (needs вони)
- it isn't true that whoever said that she can't win was wrong → неправда, що хто б не сказав, що не може виграти, помилявся (needs вона; and the English means nothing)

**2. Seed 490, "then I will never" / то я ніколи. Two if-clauses stamped ten times.**
The seed has the LEGO at the start; all ten phrases put it after "if they want" or "if you ask me". Left {want, me}, right {ask, answer, be}: 5 / 20 = 0.25.
- if they want then I will never ask → якщо вони хочуть, то я ніколи не запитаю
- I'm sure if they want then I will never be late → я впевнений, якщо вони хочуть, то я ніколи не запізнюся
- next time if they want then I will never be late → наступного разу, якщо вони хочуть, то я ніколи не запізнюся

**3. Seed 653, "do you mind" / ви не заперечуєте. Six of ten are one sentence.**
- do you mind if they want to stay here tonight → ви не заперечуєте, якщо вони хочуть залишатися тут сьогодні ввечері
- do you mind if they want to stay at her place → ви не заперечуєте, якщо вони хочуть залишитися в неї
- do you mind if they want to lie down for a while → ви не заперечуєте, якщо вони хочуть полежати на деякий час

"To stay" is залишатися in one and залишитися in the next: one English, two Ukrainian forms. The comma-tag and opener refusals on this set are check faults, but the set fails on its own.

**4. Seed 499, "maybe" / можливо. Never where the seed puts it.**
The seed is "Maybe we should open the door". All 11 phrases put "maybe" mid-sentence, and the English suffers for it:
- life maybe isn't easy → життя, можливо, нелегке
- whatever he says we maybe don't know the facts → що б він не казав, ми, можливо, не знаємо фактів
- do you want to stop maybe for a rest → ти хочеш зупинитися, можливо, для відпочинку

My read is that the builder was avoiding the opener ban. The record cannot prove that.

**5. Seed 533, "word you say" / слово, яке ти кажеш. "Every" in 9 of 11.**
- every word you say hurts → кожне слово, яке ти кажеш, болить (болить is a bodily ache)
- every word you say hurts when I move my head → кожне слово, яке ти кажеш, болить, коли я рухаю головою
- he said that he wants to count every word you say → він сказав, що хоче порахувати кожне слово, яке ти кажеш

6 / 22 = 0.27, needs 7. Close on the numbers, but the repetition is real.

Also A: **seed 477**, "he's been sick" / він хворіє. One true duplicate: "he's been sick at home" and "has he been sick at home?" are both він хворіє вдома. The other 8 phrases are good. The set was written at the bare floor (4 and 5), so losing one phrase put it under. One replacement sentence would have cured it; instead the whole set was held.

## C: cannot pass as cut; the LEGO or the seed has to change (7)

In each of these the English of the LEGO matches its Ukrainian only inside the seed's own sentence, so every phrase must rebuild that sentence and the variety floors are out of reach by construction. Rewriting phrases, which is all the retry asks for, cannot help.

**1. Seed 396, "is ready" / не будуть готові.** The Ukrainian is "will not be ready", plural, and means "is ready" only after "until everybody else". All 11 phrases contain "until everybody else … is ready".
- she doesn't want to begin until everybody else is ready → вона не хоче починати, поки всі інші не будуть готові
- let's talk until everybody else is ready → поговоримо, поки всі інші не будуть готові

Left neighbours {else, home, road, garden}, right {end, to}: 6 / 22 = 0.27, needs 7. The honest LEGO is "until everybody else is ready".

**2. Seed 536, "was bad" / це погано.** The Ukrainian is present tense, "it is bad". It reads as "was bad" only after "I thought that". Outside that the phrases are mistranslated:
- making trouble was bad → створювати проблеми — це погано (says "is bad")
- making trouble was bad but they still fight → створювати проблеми — це погано, але вони все одно сваряться

Seven of 11 are "…that being crazy was bad". 5 / 22 = 0.23.

**3. Seed 489, "don't make me" / не зробиш мені.** The Ukrainian is "you will not make me", which only follows "if you". It cannot start a phrase (that would be an order, a different Ukrainian form) and cannot end one. One position, by grammar. All 9 phrases are "if you … don't make me coffee / something / the same".
- it will be okay if you don't make me something later on → все буде гаразд, якщо ти не зробиш мені щось пізніше

**4. Seed 643, "do you want sir" / чи хочете ви, пане.** The seed is three words, "Do you want sir?", and the LEGO is the whole seed. Every phrase must split the English ("do you want to stay sir") while the Ukrainian keeps it together ("чи хочете ви, пане, залишитися"). The position floor sees one position; the comma-tag check refuses the comma that follows пане.
- do you want to reserve a table for four tonight sir → чи хочете ви, пане, забронювати столик на чотирьох сьогодні ввечері

The phrases are fine. The seed is the problem.

**5. Seed 534, "in such" / у таку.** The seed's English is "in **this** dreadful weather"; the LEGO says "in such". The Ukrainian form is feminine and tied to motion, so only a few nouns fit, and in English the next word is always "a": right neighbours = 1. 4 / 22 = 0.18.
- to believe in such a funny story → повірити у таку смішну історію
- she could put the kitten in such a suitcase → вона могла б покласти кошеня у таку валізу

Also C: **seed 490**, "trust anyone" / нікому не довірятиму. The Ukrainian is "I will trust no one"; the English only fits after "I won't" or "I will never", so the left side has two possible words. 6 / 22 = 0.27, needs 7. **Seed 623**, "or tea" / чи чаю: чаю is the form used after "a cup of" or "without", so the left neighbour is always "coffee"; the one phrase that tried something else ("or tea after the meal") was refused as a stapled opener.

## The one change that would unblock the most sets

**Stop the four variety floors (FRAME, POS, NEIGH, JUNCT) from holding a seed. After the second refusal, save the set, mark it for review, and let the build go on.**

- It releases **15 of the 22 holds** and **12 of the 18 empty held seeds** (396, 489, 490, 499, 533, 534, 536, 572, 580, 623, 636, 650).
- The floors were right about the phrases in 3 of those 15 (490 first LEGO, 499, 533). In 6 the phrases were good. In the other 6 the LEGO cut is at fault, which no phrase rewrite can cure and which the retry message never mentions.
- The cost: those 3 repetitive sets and 6 narrow LEGOs would enter the course marked for review instead of stopping it. Nothing in them breaks the grammar bar except the tense fault in seed 536, which should be recut whatever is decided.

A smaller version, if the floors must keep blocking: measure them against the minimum 9 phrases, not against however many were written. That alone passes 572 and 580 and stops punishing a builder for giving more.

The second change, Ukrainian only: give Ukrainian the Slovak exemption for required commas (before що, якщо, коли, тому що, який, and after пане / пані), and stop the opener check refusing a phrase for beginning with its own LEGO. That clears the check faults on 308 (second LEGO), 318, 544, 643 and 653, and fully releases 308's second LEGO and 318.

## Gaps

- **No first attempts.** The hold keeps the second set only. Attempt count is known (2 each); what changed between attempts is not.
- **Five empty seeds have no hold**: 581 to 584 and 659. Something else stopped them. Seed 581's Ukrainian has a slip ("Він б хотів" should be "Він би хотів") and 582 to 584 open with "Яково", which is rare; neither was investigated here.
- **Neighbour counts for 572 and 580** are the gate's own figures; I recomputed 308, 396, 490, 533, 534, 536 and 653 by hand and they match, so I trust the rest.
- **My Ukrainian rulings are a careful reader's, not a native's.** The dropped subjects in 544, the tense in 536 and the aspect pair in 653 are safe. "болить" in 533 and "пізніє" in 650 are worth a native glance.
