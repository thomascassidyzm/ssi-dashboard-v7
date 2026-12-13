# Galician (glg_for_eng): the held phrase sets, ruled

**33 held sets read (14 of them on the ten unbuilt seeds). Split: A 8, B 18, C 7. On the ten unbuilt seeds alone: A 5, B 5, C 4.**

A = the phrases are poor and the gate was right. B = the phrases are good and the check is wrong. C = the seed or LEGO as specified cannot pass.

So for Galician the answer to Monday's question is "mostly the gate, but not only": 18 of 33 holds are good phrase sets refused by a check, 8 are the builder's fault, and 7 are LEGOs that no builder could get through.

## What I read

- The gate code: the v4 door, the variety floors (`tools/frame-layer/pattern-diversity.cjs`: frame 0.34, position 0.34, neighbour 0.30, junction 0.50), the opener check, the duplicate check, the comma-tag check, the known-side check.
- All 33 holds from `GET /api/phrases/held/glg_for_eng`, every phrase in both languages, each against its seed sentence.
- The build grid: 10 seeds have no LEGOs at all: 464, 497, 508, 565, 636, 644, 647, 652, 653, 667. The other 19 holds sit on seeds that have since been drafted, so the builder got round them by re-cutting the LEGO.

## Attempts

- Every one of the 33 sets had exactly 2 attempts: one generation and one retry, then held. That is the door's rule (one retry, then hold), not a builder choice. 66 Opus calls in all.
- The retry is a whole new call. It carries the full original prompt plus the first set and the gate's reasons, and asks for the whole set to be rewritten. It is not a patch of the failing phrase, and it is not a blank start either.
- A re-cut LEGO gets a fresh pair of attempts. Seed 497 was held three times (6 calls), seeds 464 and 636 twice each. "your friend said that" was held on both seed 358 and seed 359.
- The hold record keeps only the second attempt. The first attempt's phrases and reasons are not stored, so I cannot say whether the retry improved anything.

## The arithmetic behind the B rulings

n is the number of phrases in the set (BUILD + USE).

- **Frame** = distinct opening-clause shapes ÷ n, must reach 0.34. So 9 to 11 phrases need 4 shapes, 12 or 13 need 5. Writing more phrases raises the bar.
- **Position** = positions used (start, middle, end of the English prompt) ÷ 3, must reach 0.34. One position scores 0.33 and fails; two pass.
- **Neighbour** = (distinct words before + distinct words after) ÷ 2n, must reach 0.30.
- **Junction** = distinct before-and-after pairs ÷ n, must reach 0.50.

I recomputed position, neighbour and junction from the stored phrases and my numbers match the gate's. Frame I could not recompute (it needs the model tagger, which I did not fire), so the shape counts are the gate's own.

## B: good phrases, check wrong (18)

**1. S636 "I think that | penso que". Frame 4 shapes ÷ 12 = 0.33, floor 0.34.** Unbuilt seed.
With 11 phrases the same 4 shapes score 0.36 and pass. The twelfth good phrase is what failed it.
- "now i think that i was wrong" → "agora penso que estaba equivocado"
- "unless they're lucky i think that they won't be able to win the game" → "a non ser que teñan sorte penso que non poderán gañar o xogo"
- "i think that there are many reasons" → "penso que hai moitas razóns"

One target error the gate did not catch: "i think that i'd have waited" → "penso que teríame esperado" (should be "tería esperado").

**2. S497 "that sounds as though | iso soa a que". Frame 3 ÷ 9 = 0.333, floor 0.34.** Unbuilt seed.
Position 3 of 3, neighbour 0.50, junction 0.89: varied on every axis the gate can count directly.
- "I think that sounds as though he's getting weak" → "penso que iso soa a que está a debilitarse"
- "they say that sounds as though it's not very likely" → "din que iso soa a que non é moi probable"
- "if they want to leave that sounds as though they're bored" → "se queren marchar iso soa a que están aburridos"

The LEGO is itself the opening clause, so every phrase that starts with it is one shape by definition.

**3. S497 again, third hold, 12 Dec. Frame 2 ÷ 10 = 0.20.** Unbuilt seed.
Position 3 of 3, neighbour 0.55, junction 0.80.
- "that sounds as though they have to catch the train" → "iso soa a que teñen que coller o tren"
- "i'm sure that sounds as though they're not serious" → "estou seguro de que iso soa a que non van en serio"

To find four shapes the builder had to wrap the LEGO in ever odder clauses ("who said that sounds as though she's worried about the economy"). The floor is pushing towards worse phrases.

**4. S464 "I told her | díxenlle". Duplicate check.** Unbuilt seed.
- "I told her my room number" → "díxenlle o número do meu cuarto"
- "did I tell her my room number" → "díxenlle o número do meu cuarto"

A Galician yes/no question is the same words as the statement. The check compares target text only, with punctuation stripped, so it calls the pair a duplicate. Same refusal on S410 ("do they still fight with each other?"), S454 ("did your friends come round on friday night") and S568 ("is it important that we meet here?"). Everything else in this set passes: position 3 of 3, neighbour 0.50, junction 0.80.

**5. S636 "I think that that is | penso que esa é". Frame 3 ÷ 11 = 0.27.** Unbuilt seed.
- "she was right and I think that that is the best way" → "ela tiña razón e penso que esa é a mellor maneira"
- "I think that that is the news that we don't know" → "penso que esa é a noticia que non sabemos"
- "if you ask me I think that that is the perfect house" → "se me preguntas penso que esa é a casa perfecta"

Grammar clean in both languages, and every noun is feminine to agree with "esa".

Also B, on seeds since drafted:
- Frame only, 3 shapes: S340 "i'm sure that" (3 ÷ 11), S358 and S359 "your friend said that" (3 ÷ 12, 3 ÷ 13), S360 "did your friend say" (3 ÷ 11), S531 "it isn't true that" (3 ÷ 10), S572 "have you forgotten" (3 ÷ 12).
- S309 "never | nunca": position 1 ÷ 3. English "never" only sits mid-sentence; the gate asks for it first and last.
- S326 "I don't think she needs" and S354 "he didn't need": the word after is always "to", so neighbour is 5 ÷ 20 = 0.25. The verbs after "to" all differ; the gate counts only the one adjacent word.
- S623 "or tea | ou té": the opener check refuses "or tea after the meal" because it starts with "or", which is the LEGO's own first word.
- S410, S454, S568: question-and-statement duplicates, as in example 4.

## A: phrases poor, gate right (8)

**1. S508 "there's no point | non ten sentido". Frame 2 ÷ 10, neighbour 5 ÷ 20 = 0.25.** Unbuilt seed.
Seven of ten phrases are the same tail:
- "there's no point talking a lot" → "non ten sentido falar moito"
- "I heard that there's no point talking a lot" → "escoitei que non ten sentido falar moito"
- "who said that there's no point talking a lot" → "quen dixo que non ten sentido falar moito"

**2. S464 "she forgot it | esqueceuno". Frame 3 ÷ 11, junction 5 ÷ 11 = 0.45.** Unbuilt seed.
Seven of eleven are "she forgot it and so…":
- "she forgot it and so we couldn't open the door" → "esqueceuno así que non podiamos abrir a porta"
- "she forgot it and so I needed to call you on Monday" → "esqueceuno así que necesitaba chamarte o luns"

**3. S565 "I'd have thought about it | teríao pensado". Duplicate.** Unbuilt seed.
The same phrase is in BUILD and in USE: "would I have thought about it without the car" → "teríao pensado sen o coche". A real duplicate. Taking the USE copy out leaves 4 BUILD and 5 USE, a legal set, but the door does not drop duplicates, so it spent two Opus calls and held.

**4. S667 "do you all mind | impórtavos". Known side, 3 phrases.** Unbuilt seed.
- "do you all mind closing the window" → "impórtavos pechar a fiestra" ("closing" never taught)
- "i'm finding it hard, do you all mind stopping for a rest" → "cústame, impórtavos parar para descansar" ("stopping" never taught)

The exact-form rule is Tom's (15 June): an English form is usable only if it was itself introduced. The gate is right. One of the three is a BUILD, and dropping it leaves 3 BUILD, under the floor of 4.

**5. S497 "sounds as though | soa a que". Known side, 2 phrases.** Unbuilt seed.
- "why does it sound as though they don't want to leave" → "por que soa a que non queren marchar"
- "does it sound as though they won't be able to catch the train" → "soa a que non poderán coller o tren"

"sound" is not taught, only "sounds". Same exact-form rule. Dropping both leaves 4 USE, under the floor of 5.

Also A, on seeds since drafted: S534 "let's not go outside" (two phrases open with "if you ask me,", and seven USE phrases are two sentences joined by a comma); S546 "and wet" (six of ten are "the dog is dirty and wet" plus a place); S414 "please" (five of eleven end "…say please"; junction 5 ÷ 11 = 0.45, a near miss).

## C: cannot pass as specified (7)

Four of the ten unbuilt seeds are the same case: the whole seed is one short sentence ending in "sir" or "madam", and the LEGO is the whole seed. Two checks close on it from both sides. Put anything before it and it only ever sits last (position 1 ÷ 3 = 0.33). Put anything after it and the comma-tag check refuses the phrase, because the Galician needs a comma after "señor/señora".

**1. S644 "could you say that sir | podería dicir iso, señor". Position 1 ÷ 3.**
- "on tuesday could you say that sir" → "o martes podería dicir iso, señor"
- "while I fetch the keys could you say that sir" → "mentres vou polas chaves podería dicir iso, señor"

**2. S647 "you speak it madam | vostede fálao, señora". Comma-tag on 2 BUILD, frame 3 ÷ 9.**
- "you speak it madam when it matters" → "vostede fálao, señora, cando importa" (refused: comma-tag)
- "you speak it madam if you ask me" → "vostede fálao, señora, se me preguntas" (refused: comma-tag)

**3. S652 "what do you need sir | que necesita, señor". Position 1 ÷ 3, one opener.**
- "I was wrong, what do you need sir" → "estaba equivocado, que necesita, señor"
- "it's your turn, what do you need sir" → "é a túa quenda, que necesita, señor"

The second mixes informal "túa" with formal "necesita, señor". The phrases are poor, but because nothing natural can be built round a complete question.

**4. S653 "do you mind madam | impórtalle, señora". Comma-tag on 2 BUILD, frame 2 ÷ 11, neighbour 4 ÷ 22, junction 3 ÷ 11.**
- "do you mind madam if we go" → "impórtalle, señora, se imos" (refused: comma-tag)
- "do you mind madam if we go with that person you work with" → "impórtalle, señora, se imos con esa persoa coa que traballas" (informal "traballas" beside "señora")

**5. S619 "we saw each other | non nos vemos". Neighbour 3 ÷ 20, junction 2 ÷ 10.** Since drafted.
The English is a positive past, the Galician a negative present. The pairing is only true after "hai moito tempo que", so all ten phrases are the seed sentence with something in front:
- "it's a long time since we saw each other" → "hai moito tempo que non nos vemos"
- "I think that it's a long time since we saw each other" → "penso que hai moito tempo que non nos vemos"

Also C, since drafted: S396 "is ready | estean listos" (a plural subjunctive glossed as "is ready"; it can only follow "everybody else", so the word before is "else" in all eleven phrases); S490 "then never again | entón nunca máis" (the LEGO starts with "then", so the opener check refused six phrases for containing the LEGO).

## The one change that would unblock the most

**Make the frame floor a flat count of 3 distinct shapes, instead of 0.34 × the number of phrases.**

- It unblocks 10 of the 33 sets, each of which has frame as its only blocking reason: S340, S358, S359, S360, S497 (first hold), S531, S546, S572, and both S636 holds. Nine of those ten I ruled B.
- On the unbuilt seeds it frees 636 outright and one of 497's three cuts.
- Why this and not a lower ratio: the fault is that the bar rises with every extra phrase, while Tom's rule is that more phrases is better. Twelve phrases with 4 shapes fail; eleven with the same 4 pass.

Second, and cheap: compare known and target together in the duplicate check, and drop an exact duplicate instead of holding. That frees 5 more (S410, S454, S464, S565, S568), 15 of 33 in all.

Neither change touches the four "sir/madam" seeds (644, 647, 652, 653). Those need a ruling on the seed itself: either a whole-seed LEGO is excused the position and comma-tag checks, or those seeds are cut differently.

## Gaps

- First-attempt phrases and reasons are not kept, so "did the retry help" is unanswered.
- Frame shape counts are the gate's; I did not re-run the tagger.
- Grammar rulings are my reading of the Galician, not a native speaker's.
- I did not pull the taught-word list, so the two exact-form refusals (S497, S667) rest on the gate's word that "sound", "closing", "holding" and "stopping" were never introduced.
- The brief said "held sets on the unbuilt seeds"; I ruled all 33 and marked the 14 on unbuilt seeds, since the other 19 show the same checks.
