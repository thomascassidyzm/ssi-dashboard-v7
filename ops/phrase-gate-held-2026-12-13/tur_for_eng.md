# Turkish (tur_for_eng): the 79 held phrase sets, read one by one

**79 held sets read (all of them): 46 are B (phrases good, the check is wrong for this LEGO), 18 are A (phrases genuinely poor), 15 are C (cannot pass as specified; the seed or its split needs changing).**

Read-only audit, 13 Dec 2026, job #745·AV. Nothing was built, written or restarted. The holds were read through `GET /api/phrases/held/tur_for_eng`, the seeds through Popty's course-data routes, and the gate from the committed code.

## What the gate is, in numbers

- Variety floors, one set for every seed from 1 to 668, unchanged since 29 Aug (`tools/frame-layer/pattern-diversity.cjs:197`): FRAME 0.34, POS 0.34, NEIGH 0.30, JUNCT 0.50.
- **All four are measured on the English side.** The Turkish side is only used as a fallback when the English LEGO cannot be found in the phrase.
- POS = positions used out of initial, medial, final, divided by 3. One position is 1/3 = 0.33, which fails 0.34 by 0.01. So the floor really means "at least two positions".
- NEIGH = (distinct words to the left + distinct words to the right) divided by twice the phrase count. JUNCT = distinct left-and-right pairs divided by the phrase count. **Both needs grow with the number of phrases**: 10 phrases need 6 neighbours and 5 pairs; 13 phrases need 8 and 7. Writing more phrases makes the set harder to pass.
- Tom's floor of 4 BUILD + 5 USE was met by every one of the 79 sets as written (always 4 BUILD, 5 to 10 USE).

## Attempts

- Every one of the 79 holds shows `attempts: 2`. That is the ceiling: one retry is allowed (`MAX_GATE_RETRIES = 1`, `phrase-generation.cjs:99`).
- **The retry is not from scratch.** Attempt 2 is a new full model call that is handed attempt 1's set and the gate's reasons, with the instruction "Rewrite the whole set. Keep what was fine, replace what is named below".
- 76 LEGO slots on 69 seeds are held. Three slots were re-worded and held a second time (S316L4 and S327L3 "do you think" cut down to "think"; S538L1 "as if I don't care" changed to "as though I don't care"). **Each re-wording scored worse than the original** (S538L1 neighbours 0.18, then 0.10). About 158 model calls in all.
- Gap: the hold keeps only the last attempt's phrases. Attempt 1's phrases are not stored, so I could not compare the two attempts.
- 17 of the 69 held seeds are in state "drafted", the other 52 are "empty".

## What blocks the sets

| Blocking reason | Sets |
|---|---|
| JUNCT (neighbour pairs) | 49 |
| NEIGH (neighbours) | 45 |
| POS (position) | 24, of which 14 are held on POS alone |
| FRAME (sentence shape) | 17 |
| One or more single phrases refused (stapled opener, containment, known side) | 15 |

64 of the 79 are held by variety floors and nothing else.

## B: phrases good, check wrong (46 sets). The five clearest

**1. S419L4 "if they want" = "istiyorlarsa".** English: all 10 phrases start with the LEGO, so POS 1/3 = 0.33, NEIGH (1+2)/20 = 0.15 against 0.30, JUNCT 2/10 = 0.20 against 0.50. Turkish, same phrases: POS 3/3, NEIGH 0.85, JUNCT 1.00. An English "if" clause leads; the Turkish verb moves freely. The check is counting English word order on a Turkish course.

**2. S449L3 "they said" = "söylediler".** 12 phrases, 4 sentence shapes: 4/12 = 0.333, fails 0.34. The same 4 shapes on 11 phrases would be 0.36 and pass. One extra good phrase made the set fail. Everything else passes (NEIGH 0.38, JUNCT 0.58).

**3. S421L2 "he's getting weak" = "onun zayıfladığını".** Held on POS alone: 0.33 against 0.34. NEIGH 0.35 and JUNCT 0.60 pass. Turkish side: POS 3/3, NEIGH 0.80, JUNCT 1.00. Thirteen other sets are held the same way, on that one-hundredth: S392L2, S395L1 "at the next corner", S404L1 "before Thursday", S450L3, S467L1 "next to the car park", S500L2, S530L1, S556L1, S563L1, S573L4, S574L2 among them. An English place or time phrase sits at the end; that is English grammar.

**4. S501L1 "if only" = "keşke".** Every variety floor passes (NEIGH 0.35, JUNCT 0.60, POS 2/3). The only refusal is one phrase, "if you ask me, if only they could do it" || "bana sorarsan keşke yapabilseler", as a stapled opener. Drop it and 4 BUILD + 5 USE remain, but then every phrase starts with "if only", POS falls to 1/3 and the set fails on position. The one phrase that gave a second position is the one the opener rule removes. S327L3 "do you think" is the same trap: 6 neighbours of the 7 needed, and the two phrases that added new left neighbours ("can I ask, do you think…") were refused as openers.

**5. S497L2 "it sounds as though" = "olduğuna benziyor".** Every variety floor passes (NEIGH 0.65, JUNCT 1.00). Held only because the known-side check refuses "does it sound as though…" in three phrases, which is the question form of the LEGO's own verb. Dropping them leaves 2 BUILD, under the floor.

Typical good phrases from these sets: "if they want they could do it" || "istiyorlarsa yapabilirler"; "they want to leave home but they're not ready" || "evi terk etmek istiyorlar ama hazır değiller"; "years ago we moved to where your family live" || "yıllar önce ailenin yaşadığı yere taşındık".

Short by one, on good phrases: S303L2 (6 neighbours of 7), S318L3 (5 pairs of 6), S438L3, S494L1, S496L4, S536L4, S540L3, S588L4, S519L3 (7 neighbours of 8, on 13 phrases).

Two things to know about the B sets. First, the pressure to move the LEGO has left marks: several carry inverted Turkish ("duydum onun zayıfladığını", "gördün mü diğer odayı", "buldun mu evi") that reads as written to satisfy position, not as a sentence a learner should copy. Second, S608L2 has a vowel-harmony error the gate did not catch ("…gitmek mı", should be "mi").

## A: phrases genuinely poor (18 sets). The five clearest

**1. S407L3 "shouldn't we try" = "çalışmamalı mıyız". Wrong meaning.** Standing alone the Turkish means "shouldn't we work". "we don't want to but shouldn't we try" || "istemiyoruz ama çalışmamalı mıyız"; "shouldn't we try later on" || "daha sonra çalışmamalı mıyız". These were written to put the LEGO at the end.

**2. S513L1 "my head" = "başımı". Repetitive.** All 10 phrases are "put my head", 8 of them "onto the table": "I want to put my head onto the table" || "başımı masaya koymak istiyorum", again and again with a new opening.

**3. S557L4 "I wish" = "keşke". Repetitive and a grammar error.** 9 of 11 are "I wish I had known". "I wish I asked" || "keşke … sorsam" mixes tenses, and "she was right but I wish" is a fragment used as a full sentence.

**4. S518L3 "having" = "sahip olarak". Unnatural in both languages.** "having our children, we want…" || "çocuklarımıza sahip olarak istiyoruz"; "gerçeğe sahip olarak" for "having the facts".

**5. S481L1 "left over" = "geriye kalan". Unnatural English, an agreement error, repetition.** "our hope left over"; "kill the ants left over" four times; "their time" || "zamanını".

Others: S304L3 (three USE end "…but I think that she doesn't want to"), S364L3 (all 12 start "I heard"), S414L3 "please" ("did you see please" || "gördün mü lütfen"), S482L2 (8 of 10 hang on "obvious"), S485L1 ("better to stop somewhere than getting away"), S503L4 ("after you left I heard that one's mine"), S570L1 (9 of 11 "pay for your ticket"), S577L3 (7 of 11 "we've been waiting but/and…", tenses clash), S619L2 (10 of 12 "it's a long time and/but…", poor on the Turkish side too), S595L2 (4 of 9 phrases re-conjugate the LEGO, "uzanmam gerektiğini" for "uzanmam gerekiyor"), S629L3 (the same phrase as both BUILD and USE), S651L2, S559L1.

## C: cannot pass as specified (15 sets). The five clearest

**1. S643L1 "he wants, at the start" = "İstiyor".** The seed is "do you want sir?" || "İstiyor musunuz, Beyefendi?". The LEGO's English is not something a learner can be asked to say, and it is a different person from the seed. 10 of 12 phrases fail containment.

**2. S476L1 "of the second half" = "İkinci yarının".** A genitive on its own; it needs the thing possessed. 8 of 10 phrases are "at the start of the second half". The Hindi course re-split this same seed five times.

**3. S379L4 "I was lucky enough" = "kadar şanslıydım".** The Turkish needs a "-ecek" verb form before it and the course has taught one. Every phrase is "lucky enough to ask" || "soracak kadar şanslıydım".

**4. S538L1 "as if I don't care" = "umursamıyormuşum".** The Turkish only works with "gibi" plus a verb of seeming. Held twice, so it counts as two of the 15: re-worded to "as though I don't care" and held again, all 10 phrases are "seem as though I don't care", 2 neighbours of the 6 needed, 1 pair of the 5 needed.

**5. S580L6 "we've often wanted" = "sık sık istedik".** The seed's own Turkish is wrong ("götürmek için sık sık istedik" says "we often wanted in order to take"), and every phrase inherits it: "we've often wanted to go straight home" || "direkt eve gitmek sık sık istedik".

Others: S316L4 and S327L3 re-split to bare "think" (only ever "you think that"); S406L2 "iyi olacağından" (only after "sure"); S438L1 "ne yapması gerektiğine" (only with "decide"); S459L1 "of the blue sign" (the English LEGO appears in none of its phrases); S478L2 "a kind heart" = "iyi kalpli" (an English noun for a Turkish adjective); S518L2; S526L2 "in believing"; S607L2 "matters" = "işleri" (the seed's English says "things").

The pattern: a Turkish word carrying a case ending or a verb form that only one other word can govern has been cut out as a LEGO of its own. No basket can give it varied neighbours.

## The one change that would unblock the most sets

**Measure position, neighbours and pairs on the Turkish side, the language being learned.**

- 52 of the 79 sets are held on POS, NEIGH or JUNCT and nothing else. Measured on the Turkish side, with the floors left exactly as they are, **46 of those 52 clear**.
- 31 of the 46 are sets I ruled B. The other 15 good sets are held by something else: 8 by FRAME (S306L1, S316L4, S411L4, S449L3, S464L6, S544L2, S547L3, S597L4), 5 by a single refused phrase (S327L3, S501L1, S591L1 stapled opener; S490L3, S497L2 known side), 2 with one position in both languages (S392L2, S573L4).
- **The other 15 of the 46 are sets I ruled A or C.** S407L3 (wrong meaning), S513L1 (10 of 10 "put my head"), S476L1 and S538L1 would all pass a Turkish-side count. So the change releases the good sets, and it shows that the variety arithmetic is not what catches the poor ones either. Poor Turkish sets are poor in grammar, meaning or collocation, which none of these four numbers measure.

Verdict for Turkish: **the gate is too strict in the wrong place.** 58% of the held sets are good phrases refused for English word order or for falling one neighbour short. 23% are genuinely poor, and 19% are bad splits where the builder was asked for the impossible and retried at cost.

## Gaps

- Attempt 1's phrases are not kept, so "did the retry improve it" is unanswered.
- FRAME tags come from a model tagger; I could not re-run it (no model calls in this job). On S306L1 it reports 3 shapes where I read 5.
- The A, B and C rulings are my reading of each set against its seed. Turkish judgements on word order and collocation deserve a native check before any phrase is cited as an error to the builders.
- The "46 clear on the Turkish side" count is my own recount from the held phrases using the gate's formulas, not the gate's own run.
