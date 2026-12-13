# Held phrase sets across ten courses: the gate, about six times in ten

**423 held sets read across ten courses. 248 (59%) are good phrases refused by a check, 107 (25%) are poor phrases the gate was right to refuse, 68 (16%) are LEGOs or seeds no builder could get through.** All ten languages reported; none is missing.

So the answer to Monday's question is: mostly the gate, in every one of the ten. But a quarter of the holds are honest builder faults, and one in six needs the seed or its cut changed, which no gate setting cures.

## The ten pages

| Course | Held sets | A poor | B check wrong | C cannot pass | Seeds still empty | Page |
|---|---|---|---|---|---|---|
| Bengali | 47 | 16 | 24 | 7 | 3 | [page](https://watson.saysomethingin.app/k/WABlx7dkmNiV8sDlg-WOOU/d/92f4aca8) |
| Dutch | 41 | 9 | 29 | 3 | 42 | [page](https://watson.saysomethingin.app/k/WABlx7dkmNiV8sDlg-WOOU/d/16a2c225) |
| Galician | 33 | 8 | 18 | 7 | 10 | [page](https://watson.saysomethingin.app/k/WABlx7dkmNiV8sDlg-WOOU/d/3e62ec7a) |
| Hebrew | 38 | 9 | 22 | 7 | not established | [page](https://watson.saysomethingin.app/k/WABlx7dkmNiV8sDlg-WOOU/d/f3d1973e) |
| Hindi | 50 | 11 | 33 | 6 | 3 | [page](https://watson.saysomethingin.app/k/WABlx7dkmNiV8sDlg-WOOU/d/72f30320) |
| Romanian | 49 | 16 | 31 | 2 | 2 | [page](https://watson.saysomethingin.app/k/WABlx7dkmNiV8sDlg-WOOU/d/d815ab7d) |
| Russian | 32 | 7 | 17 | 8 | 32 | [page](https://watson.saysomethingin.app/k/WABlx7dkmNiV8sDlg-WOOU/d/596ce4b3) |
| Swedish | 32 | 7 | 19 | 6 | 6 | [page](https://watson.saysomethingin.app/k/WABlx7dkmNiV8sDlg-WOOU/d/4721f73b) |
| Turkish | 79 | 18 | 46 | 15 | not stated | [page](https://watson.saysomethingin.app/k/WABlx7dkmNiV8sDlg-WOOU/d/d3836f62) |
| Ukrainian | 22 | 6 | 9 | 7 | 23 | [page](https://watson.saysomethingin.app/k/WABlx7dkmNiV8sDlg-WOOU/d/e3ac8ea9) |
| **All** | **423** | **107** | **248** | **68** | | |

## What all ten found

- **Every set had exactly two attempts.** One generation, one retry, then held. The retry is a whole new Opus call carrying the first set and the gate's reasons; it is neither a patch nor a blank start.
- **First attempts are not kept.** No page could say whether the retry helped.
- **It is not a late-seed effect.** Nothing in the floors reads the seed number. What predicts a hold is the shape of the LEGO: one that is itself the opening clause, a whole sentence, or half of a fixed English phrase. Late seeds have more of those.
- **The variety numbers are counted on the English prompt**, one word either side of the LEGO. A LEGO that English pins behind "to" or "the" fails even where the target language moves it freely.
- **Three of the floors get harder the more phrases are written.** Twelve phrases with four shapes fail where eleven pass. Tom's rule is that more phrases is better; the gate punishes it.
- **A re-cut LEGO gets a fresh pair of attempts.** Many seeds were held two, three or four times under different cuts. Most holds now sit on seeds the builder got round by re-cutting, sometimes losing a LEGO on the way.
- **The variety checks do not catch wrong language.** Several pages found real grammar or meaning errors in held sets that the gate had not flagged.
- **The four floors are not in the brief the model first sees** (Russian page). It learns of them in the reasons for its only retry.

## The same seeds fail in several languages

These are the C cases, and they point at the seed or its usual cut, not at any one builder:

- Seed 490, "Then I will never trust anyone ever again": Galician, Romanian (four cuts, all held), Turkish, Ukrainian.
- Seed 636, "I think that that is Jane's bag": Galician, Dutch, Swedish, Ukrainian.
- Seed 502: Hindi, Russian, Dutch, Swedish, Hebrew.
- The short "sir / madam" seeds, 642 to 653: Galician (four of its ten empty seeds), Swedish, Ukrainian.
- Seed 497, "That sounds as though…": Galician (three cuts), Romanian, Turkish.

## What each page says would free the most

The pages do not agree on one change, and the split follows the language.

- **Count position, neighbour and junction on the target language, not the English.** Bengali frees 32 of 47, Turkish 46 of 79, Hindi 25 of 50, Dutch 9 of 41. This is the largest single number. Its cost: Turkish and Bengali both say it also lets some repetitive sets through.
- **Make the frame floor a flat three shapes instead of a share of the set.** Romanian frees 24 of 49, Galician 10 of 33, Swedish 10 of 32, Dutch 8 of 41, Russian up to 8 of 32.
- **Stop variety holding a seed at all; save the set marked for review.** Swedish frees 26 of 32, Ukrainian 15 of 22. Dutch argues against: it frees 33 there, padded sets included.
- **Divide by nine, not by the number written.** Hebrew frees 11 of 38.
- **Show the model the floors before its first attempt.** Russian: 28 of 32 holds cite a floor the model had not been shown. Untested, and it loosens nothing.

## My cross-language read

Two changes together, neither of which lowers a bar Tom set:

1. Frame asks for three shapes flat, and the other three floors are counted on the target side.
2. The floors go into the first brief.

Across the pages those two reach roughly half of all 423 holds. The numbers above come from ten separate recounts with slightly different methods, so that is an estimate, not a sum.

What they do not reach: the 68 C sets, which need the seeds named above re-cut once for every language, and the poor sets, which need a reader. The variety floors were never catching those for what they are.

## Gaps

- Hebrew could not pull seed sentences (the course builder answered 502 part-way through), so its "unbuilt seeds" are not established.
- Dutch has 6 further holds that were malformed requests, left out of its 41.
- Empty seeds with no hold on record, cause not found: Russian 668, Ukrainian 581 to 584 and 659, Dutch 538 and 609, one in Romanian.
- No page recomputed the frame count; it needs the model tagger and no model was fired.
- Every language ruling is one model's reading, not a native speaker's.
- A, B and C were drawn by ten workers with slightly different lines for "correct but repetitive".
