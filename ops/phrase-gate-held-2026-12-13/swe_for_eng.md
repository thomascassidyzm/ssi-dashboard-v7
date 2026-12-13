# Swedish held phrase sets: 32 read, 7 A, 19 B, 6 C

**32 held sets read on swe_for_eng. A, phrases genuinely poor: 7. B, phrases sound and the check is wrong for this LEGO: 19. C, cannot pass as cut, the seed or its LEGO cut has to change: 6.** The gate is the larger half of the problem, the builder the smaller, and the two real grammar faults in the pile were not what the gate caught.

## What was read

- The gate: `services/course-builder/lib/phrase-generation.cjs`, `lib/phrase-holds.cjs`, `routes/phrases-v4.cjs`, `tools/frame-layer/pattern-diversity.cjs`, `tools/frame-layer/declaration.cjs`.
- All 32 holds from `GET /api/phrases/held/swe_for_eng`, every phrase in both languages, each against its seed sentence and the LEGOs the seed was finally saved with. Each set was re-scored locally with the committed scorer; every stored reason reproduced exactly.
- Build state: 662 of 668 seeds done, build stopped. Six seeds have nothing saved: 311, 473, 622, 636, 642, 653. Only 8 of the 32 holds sit on those six. The other 24 sit on seeds that were saved afterwards with a different LEGO cut, which gives a new hold key: the builder walked round the hold rather than through it.

## How the gate works, in numbers

- One retry, then hold. `MAX_GATE_RETRIES = 1`: two model calls per LEGO at most. **All 32 sets show attempts = 2.**
- **The retry is not from scratch.** It is the original prompt plus the refused phrases plus the gate's reasons, with the instruction "Rewrite the whole set. Keep what was fine, replace what is named below."
- Variety floors, counted over n = BUILD + USE together: FRAME 0.34, POS 0.34, NEIGH 0.30, JUNCT 0.50.
  - FRAME = distinct matrix-clause shapes ÷ min(n, pool). The pool is 38 to 40 here, so the divisor is n. Shapes needed: 4 at n = 9, 10, 11; **5 at n = 12 and 13**. Writing more phrases raises the bar.
  - POS = positions used out of initial, medial, final ÷ 3. One position scores 0.33 and fails.
  - NEIGH = distinct left words + distinct right words ÷ 2n. JUNCT = distinct left-right pairs ÷ n.
- A variety miss is a basket-level failure. The drop-one-phrase step cannot cure it.
- Failing reasons across the 32: FRAME 14, NEIGH 12, JUNCT 11, POS 2, stapled opener 2, known-side word 2, duplicate 1, empty set 1. **26 of 32 fail on variety floors and nothing else**; S385 adds a stapled opener to its variety misses.

## B: the phrases are sound and the arithmetic cannot be met — 19 sets

Seeds 305, 311 three times, 348, 351 twice, 385, 390, 418, 441, 473, 530, 540, 554, 569, 572, 579, 580.

1. **S569 "have you decided" → "har du bestämt".** 4 BUILD + 5 USE, exactly Tom's floor. FRAME 3 ÷ 9 = 0.33 against 0.34. "have you decided to move here" → "har du bestämt att flytta hit"; "have you decided what you want to eat" → "har du bestämt vad du vill äta". The LEGO is itself the matrix clause, so every phrase that starts with it carries the same shape. Four different shapes from nine phrases means burying the LEGO under other clauses in more than half of them.
2. **S351 "he didn't want to" → "han ville inte".** n = 9, FRAME 3 ÷ 9 = 0.33. "he didn't want to open the door" → "han ville inte öppna dörren"; "i wanted to go out but he didn't want to" → "jag ville gå ut men han ville inte"; "he didn't want to sell the company" → "han ville inte sälja företaget". Nothing wrong in either language. One hundredth short.
3. **S530 "so I can" → "så att jag kan".** FRAME 0.90, NEIGH 0.85, JUNCT 0.90, POS 1 ÷ 3 = 0.33. "open the door so I can go out" → "öppna dörren så att jag kan gå ut". A purpose connective sits in the middle of a sentence. The floor asks for a second position that natural Swedish and English do not offer. Best set in the pile, held.
4. **S348 "she didn't want" → "hon ville inte".** n = 12, 9 distinct shapes. NEIGH: left words are start-of-phrase, "but", "and" = 3; right word is "to" = 1; 4 ÷ 24 = 0.17. JUNCT 3 ÷ 12 = 0.25. The floor needs 8 distinct neighbours; English allows only "to" on the right, so 7 would have to be different connectives on the left. Unreachable with good sentences.
5. **S390 "the one who" → "den som".** FRAME 4 ÷ 12 = 0.33. The same four shapes over eleven phrases score 0.36 and pass. The set was held for writing one phrase more. S311's second set, 4 ÷ 12, and S473, 4 ÷ 12, fail the same way; S418 "serve" → "tjäna" fails JUNCT at 6 ÷ 13 = 0.46 where 6 ÷ 12 passes.

Also B and worth a look: **S441 "approach" → "tillvägagångssätt"** passes every variety floor and is held because six phrases use the English plural "approaches", which the known-side check does not accept as given. The Swedish plural is the same word.

A side effect, visible in S540, S579 and S580: to chase neighbours the builder staples unrelated clauses on the front. "we've often tried and the children were tired so we had to leave" → "vi har ofta försökt och barnen var trötta så vi var tvungna att gå". The floors make the phrases worse before they hold them.

## A: the phrases are genuinely poor — 7 sets

Seeds 493, 502, 518, 538, 588, 636, 642.

1. **S502 "she almost" → "hon höll nästan på att". Ungrammatical Swedish.** Three USE phrases put the adverb in main-clause order inside a subordinate clause: "hon sa att hon höll nästan på att …" must be "att hon nästan höll på att". The gate held this set for FRAME 0.30 and NEIGH 0.25. It did not see the grammar.
2. **S588 "and leave home" → "och lämna hemmet". Repetitive.** Twelve of thirteen phrases are "travel and leave home": "I just want to travel and leave home" → "jag vill bara resa och lämna hemmet"; "she won't travel and leave home" → "hon kommer inte att resa och lämna hemmet". A varied left verb would pass; the gate is right here.
3. **S642 "how do you feel" → "hur mår du". Unnatural.** Seven of eleven are a statement with the question bolted on: "I'm not thirsty and how do you feel" → "jag är inte törstig och hur mår du"; "I need to lie down and how do you feel" → "jag behöver lägga mig och hur mår du".
4. **S538 "as though I don't care" → "som om jag inte bryr mig". Untaught word.** Four phrases use "sound" → "låter", which the learner has not been given. Known-side check correct. Dropping them leaves 3 BUILD + 3 USE.
5. **S518 "I couldn't" → "jag kunde inte". Duplicate.** "jag ville resa och jag kunde inte" appears as both a BUILD and a USE. Every variety floor passes. One phrase swapped and it saves.

Also A: S493 "what's going to" → "vad kommer att", two BUILDs opened with a stapled "and" on both attempts, plus "what's going to be able to carry that suitcase"; S636 "that is Jane's bag" → "det är Janes väska", "check if that is jane's bag" five times and always final.

## C: cannot pass as cut — 6 sets

Seeds 384, 522 twice, 587, 622, 653.

1. **S622 "I knew that the children had broken it" → "Jag visste att barnen hade gått sönder den". The seed's Swedish is wrong.** "gå sönder" takes no object; it should be "hade haft sönder den". No phrase set repairs that. The held LEGO "I knew that" → "jag visste att" also scored FRAME 2 ÷ 11 = 0.18.
2. **S653 "do you mind madam?" → "Har du något emot fru".** Bare "fru" as a form of address is not Swedish anyone says, and the seed forces it into the set: "do you mind waiting madam" → "har du något emot att vänta fru". S642 "how do you feel madam?" → "hur mår du fru" carries the same fault in its seed.
3. **S587 "that we had eggs" → "på att vi åt ägg".** The cut welds the "på" of "insistera på" onto the clause, so the LEGO can only follow a verb that takes "på". All twelve phrases are "trust that we had eggs" → "lita på att vi åt ägg". It also teaches "that we had eggs" → "på att vi åt ägg", which is false anywhere else.
4. **S522 "that it was stupid" → "om att det var dumt", held twice.** Same weld, "om" from "komma överens om". First set reached for nouns: "the news that it was stupid" → "nyheten om att det var dumt". Second set gave up and used "agree" ten times: NEIGH 0.20, JUNCT 0.30. The seed was later saved with "agree that" → "komma överens om att", which is the right cut.
5. **S384 "with what he said" → "om vad han sa".** Same weld, "om" from "hålla med om". The model returned an empty set on both attempts; there are no phrases to read.

## The one change that would unblock the most sets

**After the one retry, a set that meets the counts and passes every per-phrase check is saved with its variety miss recorded, not held.** Variety stays as the rewrite instruction on attempt two and as a reported number; it stops being a door.

- Unblocks **26 of 32** Swedish holds: every set except 384, 385, 441, 493, 518, 538.
- Of those 26, 17 are B, 4 are A, 5 are C. The nine that are not B would be saved with faults: one grammar fault in S502, three repetitive or bolted-on sets, five from a wrong cut or seed. The variety floors were not catching those faults for what they are; a reader was always going to be needed for them, and the recorded miss tells the reader where to look.
- The narrower alternative, keeping the door and fixing the sums, is to ask FRAME for 3 distinct shapes whatever n is. That unblocks 10 sets and leaves NEIGH, JUNCT and POS holding sound sets such as S530 and S348.

## Gaps

- **First attempts are not stored.** A hold keeps only the second attempt's phrases and reasons. Whether the rewrite moved the numbers cannot be shown from the record.
- The course-builder log gave no Swedish lines to this worker, so the first attempts could not be recovered there either.
- Frame shapes come from a model tagger, cached per phrase. The re-score matched the stored reasons on all 32, but the tags themselves were not second-guessed.
- Seed 305 "woman" → "kvinna" is marked drafted with one LEGO and no phrases.
- Seed 311 was held three times under three keys, six model calls, and is still unbuilt.
- A, B and C are one worker's reading. Mixed sets were ruled by one test: could a sound set for this LEGO meet the floor. S540, S579 and S580 are B on that test and still contain padded phrases.
