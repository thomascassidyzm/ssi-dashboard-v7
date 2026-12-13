# Romanian (ron_for_eng): the 49 held phrase sets, ruled

**49 held sets read, every phrase in both languages: A 16 (phrases poor), B 31 (phrases good, the check is wrong), C 2 (the LEGO as cut cannot pass). 31 of the 49 are held on the FRAME check, and 24 of the 49 would be free if FRAME asked for three distinct shapes instead of a share of the basket.**

Job #749·AV, 13 Dec 2026. Read-only: nothing was built, re-run or written to the course.

## What is actually stuck in Romanian

Less than the brief assumed. Popty's own count (`GET /api/stats/ron_for_eng`) says 666 of 668 seeds have LEGOs, and seeds 666, 667 and 668 are built. Of the 49 holds:

- **4 sit on a seed with no LEGOs at all: seed 490**, "Then I will never trust anyone ever again" / "Atunci nu voi mai avea niciodată încredere în nimeni". The builder cut it four ways and all four were held.
- **45 sit on seeds that are built.** The builder re-cut the LEGO into a bigger chunk and moved on. Seed 303 was held as "that he sits down" / "se așeze" and saved as "he wants to sit down" / "el vrea să se așeze". Seed 375 was held as "no, I didn't know" and saved as "I didn't know". These 45 holds are dead proposals, not blockers.
- Some re-cuts lost something. Seed 615 was held on "I thought that" / "am crezut că" and saved with only "that you were very brave" and "to say that", so "am crezut" is not taught in that seed. Seed 572 saved without "the last time" / "ultima dată".

So Romanian is one seed short because of this gate, plus one more seed without LEGOs that I did not find (gap, below).

## How the gate judged them (from the code, not the list)

- **Two tries, then held.** `MAX_GATE_RETRIES = 1` (`services/course-builder/lib/phrase-generation.cjs:99`). All 49 show 2 attempts. That is 98 Opus calls that saved nothing.
- **The second try is not from scratch.** `retryPrompt` hands the model its first set plus the gate's reasons and says "Rewrite the whole set. Keep what was fine, replace what is named below." So a set that leaned on "I think that… / she said that…" the first time tends to lean on it the second time.
- **Only the last try is kept.** The hold store has one record per hold (49 records for Romanian). The first attempt's phrases are gone, so I cannot show how a set changed between tries.
- **The four variety floors** (`tools/frame-layer/pattern-diversity.cjs`, marked in the code as set by a worker, not by Tom): FRAME 0.34, POS 0.34, NEIGH 0.30, JUNCT 0.50. Missing any one holds the set.
- **FRAME** = distinct frame signatures of the matrix clause ÷ number of phrases. Every matrix clause with no frame in it ("I think", "she said", "I hope", "I'm sure", "I wonder") is the same signature, written ∅. So the bar rises with the basket: 10 or 11 phrases need 4 signatures, 12 or 13 need 5. **4 of 11 = 0.36 passes; 4 of 12 = 0.333 fails.** Adding a twelfth good phrase turns a pass into a hold. Tom's ruling is that fewer phrases is a fail; this check rewards fewer.
- **POS** = positions the LEGO takes (first, middle, last) ÷ 3, read off the English words. One position = 0.33, a fail.

What blocked the 49: FRAME 31, NEIGH 11, JUNCT 6, POS 5, stapled-opener 3, untaught English word 3, containment 1 (some sets miss more than one).

## B: phrases good, check wrong (31) — five clearest

**1. Seed 572, "have you forgotten" / "ai uitat". FRAME 3 of 11 = 0.27.**
The LEGO is itself a question in the perfect, so every phrase that opens with it gets the same signature (question + perfect), whatever follows.
- "have you forgotten the keys" / "ai uitat cheile"
- "have you forgotten that anyone can win the game" / "ai uitat că oricine poate câștiga jocul"
- "have you forgotten what happens if we go too close to the edge" / "ai uitat ce se întâmplă dacă mergem prea aproape de margine"
- "why have you forgotten every word that you say" / "de ce ai uitat fiecare cuvânt pe care îl spui"

Eight of the 11 open with the LEGO, which is how it is said. Those eight count as one shape. To pass, the builder would have to bury a question inside four different framed clauses.

**2. Seed 497, "as though" / "ca și cum". FRAME 4 of 12 = 0.333, floor 0.34.**
Twelve correct phrases over three different verbs, held by 0.007. Drop any one phrase and it passes at 4 of 11.
- "you were speaking as though" / "vorbeai ca și cum"
- "she speaks as though it doesn't matter" / "vorbește ca și cum nu contează"
- "it sounds as though he's hurt himself quite badly" / "sună ca și cum s-a rănit destul de rău"
- "even if it sounds as though life isn't easy, we don't want to lose hope" / "chiar dacă sună ca și cum viața nu e ușoară nu vrem să pierdem speranța"

This exact LEGO is saved in the course today. Seeds 546 ("is dirty and wet" / "e murdar și ud") and 547 ("he has been playing" / "s-a jucat") are held the same way, 4 of 12.

**3. Seed 613, "probably" / "probabil că". POS 1 of 3 = 0.33. Every other number is near perfect: FRAME 0.92, NEIGH 0.92, JUNCT 1.00.**
The check reads position off the English, where "probably" sits mid-sentence. In the Romanian it opens the sentence, and it cannot end one because it finishes in "că".
- "it's probably getting late" / "probabil că se face târziu"
- "you're probably going to pay" / "probabil că o să plătești"
- "whoever said it would be difficult was probably right" / "oricine a spus că va fi dificil probabil că a avut dreptate"

Thirteen varied, correct phrases held for a position the two languages disagree about. Seed 404, "expect to" / "ne așteptăm să", is the same case.

**4. Seed 561, "I don't care if" / "nu-mi pasă dacă". FRAME 3 of 13 = 0.23.**
Thirteen phrases, so five signatures are needed. Ten open with the LEGO and all ten carry the LEGO's own negation as their signature.
- "I don't care if you leave" / "nu-mi pasă dacă pleci"
- "I don't care if I was wrong" / "nu-mi pasă dacă m-am înșelat"
- "I don't care if she won't listen to every word that you say" / "nu-mi pasă dacă ea nu va asculta fiecare cuvânt pe care îl spui"
- "let's agree that I don't care if it was stupid" / "să fim de acord că nu-mi pasă dacă a fost prostesc"

The same story holds "I heard that", "I've heard that", "it isn't true that", "I used to think that", "I thought that", "I'm not convinced that", "it's the kind of thing", "they won't be able to".

**5. Seed 490, "I will no longer have" / "nu voi mai avea". FRAME 2 of 11 = 0.18. The one unbuilt seed.**
- "I will no longer have trust in anyone" / "nu voi mai avea încredere în nimeni"
- "on Monday I will no longer have the opportunity" / "luni nu voi mai avea oportunitatea"
- "after the meal I will no longer have something important to discuss" / "după masă nu voi mai avea ceva important de discutat"
- "he said that I will no longer have my room number" / "el a spus că nu voi mai avea numărul camerei mele"

Seven phrases have the LEGO in the main clause: one signature, set by the LEGO's own "no longer". Four sit under "I think / she said / I'm sure / he said": one signature, ∅. Two shapes by the gate's count, though the openings are plainly different. The builder then tried "I will no longer", "then I will no longer" and "I will no longer have" again; each held on FRAME.

Two more B kinds, one line each:
- **Stapled opener is judged unevenly.** Seed 375, "no, I didn't know" / "nu, nu știam": ten of 11 phrases refused as stapled openers ("your car? no, I didn't know where it was" / "mașina ta? nu, nu știam unde era") while all four variety numbers pass (0.73, 0.67, 0.68, 1.00). The same shape passed in seed 387 ("are you sure? no, I didn't think"). In seed 571, "I'm afraid that I'm not convinced that…" passed at 16:37 and was refused at 16:44.
- **Containment misreads a correct clitic.** Seed 345, "he's not ready yet to" / "nu e încă gata să": "nu e încă gata să-ți arate mașina" is refused for not containing "nu e încă gata să". It does contain it; the "-ți" attached to "să" hides it from the check. All variety numbers pass.

## A: phrases genuinely poor (16) — five clearest

**1. Seed 324, "up" / "ridicate". Wrong Romanian in 9 of 10 phrases.**
- "I have them up" / "le-am ridicate"
- "why do you have them up" / "de ce le-ai ridicate"
- "I have them up because I know the answer" / "le-am ridicate pentru că știu răspunsul"

"Le-am" with a hyphen is the past-tense helper ("le-am ridicat", I raised them). "I have them raised" is "le am ridicate" or "le țin ridicate". The gate held this set for FRAME 0.30; **no check noticed the grammar.**

**2. Seed 424, "everybody's time" / "timpul tuturor". Wrong English in 10 of 11.**
- "we lose everybody's time" / "pierdem timpul tuturor"
- "I hope that we don't lose everybody's time" / "sper că nu pierdem timpul tuturor"

English says "waste". The learner only has "they're wasting", so the builder reached for "lose".

**3. Seed 378, "no, I didn't have" / "nu, nu am avut". All ten are one clumsy shape.**
- "she said that no, I didn't have the car on Monday" / "ea a spus că nu, nu am avut mașina luni"
- "do you think that no, I didn't have the money last week?" / "crezi că nu, nu am avut banii săptămâna trecută?"

**4. Seed 508, "worrying about how" / "să te îngrijorezi cum". Nine of 11 are "that doesn't mean worrying about how…".**
- "I think that that doesn't mean worrying about how we finish" / "cred că asta nu înseamnă să te îngrijorezi cum terminăm"
- "that doesn't mean worrying about how we open the door" / "asta nu înseamnă să te îngrijorezi cum să deschidem ușa"

The second also changes the Romanian mood ("cum să deschidem") for the same English shape.

**5. Seed 327, "that she offers" / "ofere". Untaught English and one broken sentence.**
- "why does it bother you that she offers half" / "de ce te deranjează să ofere jumătate" ("bother" not taught)
- "we want that she offers help for my father" / "vrem să ofere ajutor tatălui" (not English, and the Romanian drops "my")

The variety numbers all pass here; the known-side check caught it, correctly.

The other eleven A sets are monotony a learner would hear (seed 303: six of 11 begin "I hope that he sits down"; seed 511: every tail is "a week" or "a few days"; seed 520: every phrase is "it might have been…") or one untaught word (seed 311 "send", seed 364 "staying").

## C: cannot pass as cut (2)

No Romanian seed needs its sentence changed for this gate. Two LEGO cuts could not have passed, and the builder had already re-cut both:

- **Seed 520, "happened" / "să se întâmple".** The Romanian is a subjunctive that only fits after "before" or a modal, so all 11 phrases are "…before it happened" / "…înainte să se întâmple" (POS 0.33, NEIGH 0.14, JUNCT 0.18). It also clashes with "what happened" / "ce s-a întâmplat" in seed 572. Saved instead as "it might have happened" / "ar fi putut să se întâmple".
- **Seed 518, "having exactly" / "că am exact".** The Romanian carries "că" (that) which the English lacks, and the English can only be followed by "the same". Saved instead as "having exactly the same problem".

One to watch on seed 490: its English says "never… ever again" but every cut glosses the Romanian as "no longer". The phrase gate did not hold it for that, but the seed's own English and its LEGOs will not line up when it is submitted.

## The one change that unblocks the most

**Make FRAME ask for three distinct shapes, whatever the basket size, instead of 34% of the basket.**

- 31 of 49 holds fail FRAME. 24 of them fail nothing else and already have three or four shapes. All 24 would pass.
- 21 of those 24 are B sets. Three are A sets that would also get through: seed 324 (the wrong Romanian), seed 497 "as though you need some sleep" and seed 511. So this change needs to travel with the plain fact that **the variety checks are not a grammar check**, and nothing in the door reads the Romanian for correctness.
- It would release 3 of the 4 holds on seed 490, the one seed this gate is actually blocking.
- It removes the perverse sum where a twelfth good phrase causes the hold.

Cheaper companion, no lowering of any bar: the retry message says "vary the matrix clause", and the builder answers with "I think / I hope / she said", which the gate counts as one shape. Tell it which openings count as the same.

## Gaps

- **First attempts are not kept**, so "attempt history" here is the count (2 each) and the code's retry rule, not the two sets side by side.
- **One more seed has no LEGOs and I did not find it.** Stats say 666 of 668; seed 490 is one. Finding the other means asking for all 668 seeds' LEGOs one by one from the live database, which I judged not worth it.
- **I re-scored offline** with the committed scorer and the cached tags; my numbers match the gate's stored reasons on every set. I did not call revalidate (it can fire a model call).
- **The Romanian was judged by me, not a native speaker.** The seed 324 ruling is the one I would want a second pair of eyes on before anyone acts on it.
- The A/B line is a judgement where a set is correct but repetitive. Rule used: B only if every phrase is correct and the failing number comes from how the check counts; A if there is an error, an untaught word, or one carrier in more than half the basket.

## All 49

| Seed | Held LEGO | Blocked by | Ruling |
|---|---|---|---|
| 303 | that he sits down / se așeze | FRAME 2 of 11 | A, monotony |
| 311 | most important / cele mai importante | POS, NEIGH, JUNCT, untaught "send" | A |
| 324 | up / ridicate | FRAME 3 of 10 | A, wrong Romanian |
| 327 | that she offers / ofere | untaught "bother", "offer" | A |
| 345 | he's not ready yet to / nu e încă gata să | containment | B |
| 364 | he didn't like / nu i-a plăcut | untaught "staying" | A, one word |
| 366 | that he grows / cultive | POS 1 of 3 | A, three carriers, all mid-sentence |
| 375 | no, I didn't know / nu, nu știam | stapled opener ×10 | B |
| 378 | no, I didn't have / nu, nu am avut | FRAME, NEIGH, JUNCT | A |
| 378 | for holidays / pentru vacanțe | NEIGH 0.25, JUNCT 0.42 | A, monotony |
| 387 | no, I didn't think / nu, nu am crezut | stapled opener ×3 | B |
| 391 | the one who is walking / cel care merge | FRAME 3 of 11 | B |
| 398 | that we become / devenim | NEIGH 0.27, JUNCT 0.45 | A, gloss never appears |
| 404 | expect to / ne așteptăm să | POS 1 of 3 | B |
| 409 | no, it doesn't matter / nu, nu contează | NEIGH 0.27 | A, "said" before it in 8 of 11 |
| 424 | everybody's time / timpul tuturor | NEIGH, JUNCT | A, wrong English |
| 427 | you to think / ca tu să crezi | NEIGH 0.28 (5 of 18, needs 6) | B |
| 446 | they won't be able to / ei nu vor putea | FRAME 3 of 11 | B |
| 482 | is that they're not serious / este că ei nu sunt serioși | FRAME 4 of 12, NEIGH 0.25 | A, monotony |
| 490 | I will no longer have / nu voi mai avea | FRAME 3 of 10 | B |
| 490 | I will no longer / nu voi mai | FRAME 2 of 11 | B |
| 490 | then I will no longer / atunci nu voi mai | FRAME 3 of 11 | B |
| 490 | I will no longer have / nu voi mai avea (second cut) | FRAME 2 of 11 | B |
| 497 | that sounds as though / asta sună ca și cum | FRAME 3 of 10 | B |
| 497 | as though you need some sleep / ca și cum ai nevoie de somn | FRAME 3 of 10 | A, one carrier in 8 of 10 |
| 497 | as though / ca și cum | FRAME 4 of 12 | B |
| 506 | I used to live around here / locuiam pe aici | FRAME 3 of 10 | B |
| 508 | worrying about how / să te îngrijorezi cum | FRAME 2 of 11 | A |
| 509 | I heard that / am auzit că | FRAME 3 of 12 | B |
| 509 | I've heard that / am auzit că | FRAME 3 of 11 | B |
| 511 | the news took / știrile au luat | FRAME 3 of 11 | A, two tails only |
| 518 | having exactly / că am exact | NEIGH 0.25 | C |
| 520 | it might have / ar fi putut | NEIGH 0.29, JUNCT 0.42 | A, always "been" |
| 520 | happened / să se întâmple | POS, NEIGH, JUNCT | C |
| 531 | it isn't true that / nu e adevărat că | FRAME 3 of 12 | B |
| 535 | he made / el a făcut | FRAME 3 of 12 | B |
| 536 | I used to think that / obișnuiam să cred că | FRAME 3 of 11 | B |
| 544 | whoever said / oricine a spus | NEIGH 0.25 | B |
| 546 | is dirty and wet / e murdar și ud | FRAME 4 of 12 | B |
| 547 | he has been playing / s-a jucat | FRAME 4 of 12 | B |
| 561 | I don't care if / nu-mi pasă dacă | FRAME 3 of 13 | B |
| 561 | I don't care / nu-mi pasă | FRAME 3 of 12 | B |
| 571 | I'm not convinced that / nu sunt convins că | FRAME 3 of 11 | B |
| 571 | I'm not convinced that would be / nu sunt convins că ar fi | FRAME 3 of 11, stapled opener ×3 | B |
| 572 | have you forgotten / ai uitat | FRAME 3 of 11 | B |
| 573 | it's the kind of thing / e genul de lucru | FRAME 3 of 11 | B |
| 613 | probably / probabil că | POS 1 of 3 | B |
| 614 | it's near where / e lângă locul unde | FRAME 3 of 11 | B |
| 615 | I thought that / am crezut că | FRAME 3 of 12 | B |
