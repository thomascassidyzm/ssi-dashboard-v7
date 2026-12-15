# glg_for_eng: fix plan by family (15 Dec 2026)

Read-only. Nothing here has been applied, rendered or written anywhere. Data: today's nightly copy `ssi_copy_20261215t033000z` (built 04:11Z), 668 seeds, 1,277 LEGOs, 13,968 practice rows. Every detector was first tested on a planted known-bad case, and all 9 caught theirs.

**Audio characters** are counted only for seeds 1–300 (the ones that already have clips). For a re-glossed LEGO they cover the LEGO's English clip, its intro (the intro says the English aloud) and the English clips of its rows that repeat the gloss. They are **upper bounds**, because the new wordings are not written yet. Seeds 301–668 cost "0, made at build time".

| # | Family | Items | Rows affected | Audio chars | Who decides |
|---|---|---|---|---|---|
| 1 | Seed sentence never played | 35 seeds (1–300) | 35 new rows | 0 (reuses the seed's clips) | CANON SETTLES |
| 2 | English synonym the seed never says | 25 LEGOs | 202 | ≤ 3,723 | CANON SETTLES |
| 3 | Reflexive spelled out in English ("worry yourself") | 5 LEGOs | 48 | ≤ 1,398 | CANON SETTLES |
| 4 | Pronoun stuck on, gloss makes no sense ("he's going to you") | 6 LEGOs | 56 | ≤ 693 | CANON SETTLES (re-chunk) |
| 5 | Tense/person differs from the seed's English | 80 LEGOs | 736 | ≤ 10,885 | PRINCIPLE CALL FOR KAI |
| 6 | "to" added to an infinitive the seed says bare | 28 LEGOs | 326 | ≤ 526 | PRINCIPLE CALL FOR KAI |
| 7 | Question mark on one side only | 17 rows (all seeds 318–585) | 17 | 0, build-time | CANON SETTLES |
| 8 | Seed has no LEGO at all | 10 seeds (464–667) | 0 | 0, build-time | CANON SETTLES |

Clean, nothing to fix: English tags or slashes (0), one English prompt with two Galician answers (0), words used before they are taught (0), new LEGOs with no rows (0).

## 1. Seed sentence never played (canon P26). CANON SETTLES
In 35 of seeds 1–300, the full seed sentence never appears as a practice row under one of its new LEGOs, so the learner never says it. The fix adds it as a use row under its own new LEGO and reuses the seed's existing clips.
- 15 "And I want you to speak Galician with me tomorrow." / *E quero que fales galego comigo mañá.*
- 19 "But I don't want to stop talking." / *Pero non quero deixar de falar.*
- 22 "Because I want to meet people who speak Galician." / *Porque quero coñecer xente que fala galego.*
Seeds: 15 19 22 32 35 43 47 49 76 82 93 97 112 120 122 134 153 172 184 186 191 195 206 210 211 219 248 251 262 270 272 273 276 279 280. Of seeds 301–668, another 306 have the same gap; they get fixed at build time.

## 2. English synonym the seed never says (L26, K23). CANON SETTLES
The LEGO's English uses a word the seed's English does not. Usually it is a narrower word picked to keep two senses apart, which the canon has withdrawn: the sense goes in the presentation instead. One looks plainly wrong: **S0076L03 "still = xa"**, where *xa* means *already*, as the seed says.
- S0067L01 "to halt" = *parar*; seed: "Why do you want to **stop**?"
- S0085L01 "I'm familiar with" = *coñezo*; seed: "I don't **know** those people."
- S0246L01 "occupied" = *ocupada*; seed: "...she was too **busy**."
All 25: S0022L02 S0049L01 S0056L01 S0067L01 S0076L03 S0083L03 S0085L01 S0091L01 S0092L03 S0106L02 S0111L02 S0122L01 S0123L01 S0124L02 S0126L01 S0129L01 S0142L02 S0181L01 S0232L01 S0246L01 S0260L01 S0277L01 S0284L01 S0331L01 S0490L03.

## 3. Reflexive spelled out in English (L11, L26). CANON SETTLES
The Galician reflexive is glossed word for word, so the English is odd and is not what the seed says.
- S0100L01 "worry yourself" = *preocuparte*; seed: "You shouldn't **worry** about..."
- S0106L01 "feel ourselves" = *sentirnos*; seed: "We don't need to **feel** happy"
- S0110L03 "relax myself" = *relaxarme*; seed: "I'd like to **relax**."
Also S0147L02 "feeling myself" and S0173L01 "manage myself".

## 4. Pronoun stuck on, gloss makes no sense (L25 rung 1: grow the chunk). CANON SETTLES
A verb fused with a pronoun is taught alone, which forces an English gloss nobody would say. The fix grows the chunk to the verb that follows.
- S0223L01 "he's going to you" = *vaiche*; seed: "He's going to ask you tomorrow." / *El vaiche preguntar mañá.* So the LEGO becomes "he's going to ask you" = *vaiche preguntar*.
- S0152L01 "I would have it" = *teríao* (seed: "I would have done it...")
- S0214L01 "you spent it" = *pasáchelo* (seed: "Did you have a good time...")
Also S0227L01, S0229L02, S0279L01.

## 5. Tense/person differs from the seed's English. PRINCIPLE CALL FOR KAI
The gloss is a fair translation of the Galician form, but the seed's English uses another tense or wording. Galician uses the simple past where English says "have done".
- S0182L01 "you saw" = *viches*; seed: "**Have you seen** my keys?"
- S0205L01 "I forgot" = *esquecín*; seed: "**I've forgotten** the word..."
- S0025L01 "you're going to" = *vas*; seed: "**Are you going to** help me...?"
**The question:** should the gloss copy the seed's English ("have you seen"), even though the same *viches* is then glossed differently in other seeds? Or is the plain-past gloss acceptable? This is canon clash C24 (inflections on the known side), which is still open. The 8 target-side cases where a LEGO skips a word of its seed (S0026L03/L04, S0142L03, S0288L01, S0311L04, S0326L01, S0336L03, S0518L02, e.g. "non penso que necesite" when the seed says "non penso que **ela** necesite") belong to the same question.

## 6. "to" added to a bare infinitive. PRINCIPLE CALL FOR KAI
- S0098L02 "to consider" = *considerar*; seed: "I should consider playing..."
- S0276L01 "to stay" = *quedar*; seed: "I can stay here..."
Strictly, L26 flags this, because "to" is not in the seed. Is the "to" form the accepted way to gloss an infinitive? If yes, the 28 come off the list and nothing changes. Only 3 are in seeds 1–300.

## 7. Question mark on one side only. CANON SETTLES
Text only, and every case is in seeds 301–668.
- S0378L02U02 "do you have enough money for holidays this year" / *...este ano?* (English is missing the "?"; 11 like this)
- S0502L02B03 "where did she turn left?" / *onde xirou á esquerda* (Galician is missing the "?"; 6 like this)

## 8. Seed has no LEGO at all (S3: every part of the seed is covered). CANON SETTLES at build time
Checked directly against course_legos, not just practice rows. These seeds have no LEGO and no rows:
464, 497, 508, 565, 636, 644, 647, 652, 653, 667. Examples: 644 "Could you say that sir?" / *Podería dicir iso, señor?*; 667 "Do you all mind?" / *Impórtavos?*. They are unbuilt, so they get fixed in the 301–668 build.

## Limits
- Families 2–6 are a first sort by eye of 144 English-not-in-seed hits. The id lists are exact; where an item sits on the boundary between families, that is a judgement call.
- The audio for 2–5 is an upper bound, because the new English is not written yet.
