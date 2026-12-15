# hrv_for_eng: fix plan by family (15 Dec 2026)

Read-only. Nothing here has been applied, rendered or written anywhere. Data: today's nightly copy `ssi_copy_20261215t033000z` (built 04:11Z), 668 seeds, 1,509 LEGOs, 15,005 practice rows. Every detector was first tested on a planted known-bad case, and all 9 caught theirs.

**Audio characters** are counted only for seeds 1–300 (the ones that already have clips). For a re-glossed LEGO they cover the LEGO's English clip, its intro (which says the English aloud) and the English clips of its rows that repeat the gloss. They are **upper bounds**, because the new wordings are not written yet. Seeds 301–668 cost "0, made at build time".

| # | Family | Items | Rows affected | Audio chars | Who decides |
|---|---|---|---|---|---|
| 1 | Seed sentence never played | 61 seeds (1–300) | 61 new rows | 0 (reuses the seed's clips) | CANON SETTLES |
| 2 | English synonym the seed never says | 74 LEGOs (39 in 1–300) | 784 | ≤ 10,548 | CANON SETTLES |
| 3 | Gloss makes no sense or is wrong ("he" = *poznaje*) | 3 LEGOs | 29 | ≤ 498 | CANON SETTLES (re-chunk) |
| 4 | Word used before it is taught | 2 words, 48 rows | 48 | ≤ 0 known-side; rows re-cut | CANON SETTLES |
| 5 | One English prompt, two Croatian answers (ZUT) | 14 prompts | 15 LEGOs to re-gloss, 117 rows | ≤ 3,269 | PRINCIPLE CALL FOR KAI (most) |
| 6 | Tense/person/wording differs from the seed's English | 127 LEGOs (72 in 1–300) | 1,380 | ≤ 17,962 | PRINCIPLE CALL FOR KAI (C24) |
| 7 | Contraction spelled out ("I have" vs "I've got", "it is time" vs "It's time") | 10 LEGOs | 104 | ≤ 1,598 | PRINCIPLE CALL FOR KAI |
| 8 | "to" added to an infinitive the seed says bare | 16 LEGOs (4 in 1–300) | 184 | ≤ 679 | PRINCIPLE CALL FOR KAI |
| 9 | Same row twice under one LEGO | 2 rows (seeds 150, 173) | 2 | 0 (delete only) | CANON SETTLES |

Clean, nothing to fix: real English tags or slashes (0 — the 38 "TAG" hits are all the apostrophe in "I'm"), question mark on one side only (0), seeds with no LEGO (0), new LEGOs with no rows (0). Seeds 301–668 add 218 more never-played seeds, fixed at build time.

## 1. Seed sentence never played (P25, P26). CANON SETTLES
In 61 of seeds 1–300 the full seed sentence never appears as a practice row under one of its new LEGOs, so the learner never says it. The fix adds it as a use row under its own new LEGO and reuses the seed's existing clips.
- 3 "how to speak as often as possible." / *kako govoriti što češće.*
- 4 "how to say something in Croatian" / *kako reći nešto na hrvatskom*
- 7 "I want to try as hard as I can today." / *Želim pokušati što više mogu danas.*
Seeds: 3 4 7 15 21 32 41 44 50 67 75 79 81 86 88 96 97 98 102 103 105 106 110 114 115 124 129 141 142 148 163 165 168 175 180 188 194 206 211 215 219 223 224 226 238 239 241 245 252 253 255 265 268 271 275 276 277 278 282 290 296.

## 2. English synonym the seed never says (L26, K23). CANON SETTLES
The LEGO's English uses a word the seed's English does not — mostly a narrower or fancier word ("converse", "master", "recall", "awaken", "pose"), which the canon has withdrawn: the sense goes in the presentation. Two look plainly off: **S0108L03 "mid-night" = *usred noći*** (seed: "in the middle of the night") and **S0181L01 "mum" = *mamu*** (seed: "my mother").
- S0005L02 "to converse" = *razgovarati*; seed: "I'm going to practise **speaking** with someone else." / *Vježbat ću razgovarati s nekim drugim.*
- S0056L02 "to recall" = *se sjetiti*; seed: "So I can **remember** how to say a few words." / *Da se mogu sjetiti kako reći nekoliko riječi.*
- S0423L02 "to pose" = *postavljati*; seed: "Do they need to **ask** such an obvious question?"
All 74: S0005L02 S0020L03 S0022L02 S0026L06 S0029L04 S0043L02 S0056L02 S0059L02 S0060L01 S0061L03 S0063L02 S0090L01 S0108L02 S0108L03 S0114L01 S0127L01 S0128L01 S0129L01 S0131L02 S0137L03 S0138L02 S0142L02 S0148L02 S0154L02 S0181L01 S0182L03 S0206L01 S0207L03 S0211L01 S0243L01 S0264L01 S0293L01 S0351L01 S0356L03 S0403L01 S0412L02 S0416L01 S0423L02 S0429L02 S0434L02 S0434L04 S0443L01 S0450L01 S0450L02 S0478L01 S0485L01 S0485L03 S0493L01 S0497L02 S0503L02 S0505L01 S0510L02 S0511L02 S0523L02 S0585L02 S0604L03 S0217L02 S0226L01 S0414L01 S0474L01 S0516L01 S0542L02 S0468L01 S0458L01 S0480L02 S0506L02 S0503L03 S0061L01 S0314L03 S0094L02 S0128L02 S0087L03 S0491L02 S0147L03.
The last 18 are looser: wording drift rather than a fancier word ("both of them" for "they both", "angrily" for "angry", "can you" for "could you").

## 3. Gloss makes no sense or is wrong (L11, L25 rung 1: grow the chunk). CANON SETTLES
- S0233L03 "he" = *poznaje* (means "knows"); seed: "I know a young woman who **knows** your sister." / *…koja poznaje tvoju sestru.* Becomes "who knows your sister" or similar.
- S0071L04 "that he" = *da čuje* (means "that he hears"); seed: "We didn't want to let anyone **hear** the truth."
- S0173L01 "I can on my own" = *mogu i sam*; seed: "I can **manage** on my own." The gloss drops a word and is not English.
Two older LEGOs (not new, so outside this count) have the same "he" fault: S0223L01 "he" = *pitat će* and S0290L01 "he" = *zna*; they show up in family 5.

## 4. Word used before it is taught (P1). CANON SETTLES — checked against course_legos
- *vježbati*: 39 rows from seed 7 on ("I want to practise speaking…" / *želim vježbati govoriti…*). The only LEGOs holding bare *vježbati* are S0206L03 and S0228L03 ("vježbati govorenje"); S0005L01 teaches *vježbat ću*, a different form. So it is really untaught before 206.
- *žele*: 9 rows at seed 200 ("they say that they want" / *kažu da žele*); first LEGO is S0209L01. Really untaught at 200.
Checked and NOT counted: *hoćeš* (taught at S0025L04 "hoćeš li", same seed as its row), and *moju* (2 rows) / *nečim* (1 row), which have no LEGO of their own but are case forms of taught *moj/moja* and *nešto*. Whether case forms count as taught is the target-side face of C24.

## 5. One English prompt, two Croatian answers (ZUT, L34, C5). Mostly PRINCIPLE CALL FOR KAI
- "my" = *moj* (S0197L01) / *moja* (S0198L01); "one" = *jednu* / *jedan*; "her" = *je* / *joj*; "him" = *ga* / *mu*; "kind" = *ljubazno* / *ljubazna*; "the answer" = *odgovor* / *odgovora*; "next week" = *sljedećeg tjedna* / *sljedeći tjedan* — gender or case forms. C5 lets trivial form collisions stand; L34 says unify first, else put them in bigger chunks. **The question:** leave these 7, or grow each into a chunk that shows why (e.g. "my book" = *moja knjiga*)?
- Real meaning splits, CANON SETTLES (L34, PR2 "as in" in the presentation): "to take" *uzimati* / *odvesti*, "to ask" *pitati* / *zamoliti*, "I know" *znam* / *poznajem*, "to change" *promijeniti* / *mijenjati*, "I'm happy" *sretan sam* / *zadovoljan sam*, "he wanted" *htio je* / *htio je da*.
- "he" = *pitat će* / *poznaje* / *zna*: broken glosses, see family 3.

## 6. Tense/person/wording differs from the seed's English. PRINCIPLE CALL FOR KAI
The gloss is a fair translation of the Croatian form, but the seed's English says it another way — usually "-ing" vs "to …", present vs "have been", or a tense Croatian does not mark.
- S0019L04 "to talk" = *pričati*; seed: "But I don't want to stop **talking**."
- S0038L01 "I am learning" = *učim*; seed: "**I've been learning** for about a week." / *Učim već oko tjedan dana.*
- S0579L02 "we were trying" = *pokušavali smo*; seed: "**We've often tried.**"
**The question:** copy the seed's English wording into the gloss, even though the same Croatian form is then glossed differently elsewhere? Or accept the plain gloss? This is open clash C24. All 127 ids are in `families_hrv.json` (K-FORM).

## 7. Contraction spelled out. PRINCIPLE CALL FOR KAI
- S0026L03 "as if I am" = *kao da sam*; seed: "as if **I'm** nearly ready"
- S0093L02 "it is time" = *je vrijeme*; seed: "**It's** time to go now."
- S0073L02 "I have" = *imam*; seed: "**I've got** more to learn."
Strictly L26 flags these. If spelled-out forms are fine, the 10 come off the list. Ids: S0026L03 S0073L02 S0080L01 S0093L02 S0105L01 S0130L03 S0411L01 S0465L02 S0548L02 S0569L02.

## 8. "to" added to a bare infinitive. PRINCIPLE CALL FOR KAI
- S0098L02 "to consider" = *razmisliti*; seed: "I should consider playing…"
- S0150L01 "to tell" = *reći*; seed: "Can you tell me what your name is?"
Same question as glg family 6: is the "to" form the accepted infinitive gloss? If yes, nothing changes. Ids: S0032L02 S0098L02 S0150L01 S0171L02 S0311L02 S0316L03 S0332L02 S0335L01 S0336L01 S0358L03 S0359L02 S0384L01 S0404L02 S0447L02 S0499L02 S0499L03.

## 9. Same row twice under one LEGO. CANON SETTLES
- S0150L02: "can you tell me what your name is?" / *možeš li mi reći kako se zoveš?* appears twice.
- S0173L01: "no thank you, I can on my own" / *ne hvala, mogu i sam* appears twice (and its English is family 3).
Delete the extra row; no audio.

## Totals and method
Upper bound for every audio-costing family in seeds 1–300, if Kai says yes to all: ≤ 34,554 characters (families 2, 3, 5, 6, 7, 8). If the principle calls (5 gender/case, 6, 7, 8) are "leave it": ≤ 11,046 plus the meaning-split part of family 5 (within its ≤ 3,269). ZUT cost assumes the later LEGO of each pair is re-glossed. Scan tools: `ops/fix-plans-545/tools/` (chk2.py, calibrate.py, hrv_families.py); outputs in `ops/fix-plans-545/hrv/`. Families 2 and 3 were sorted by eye, including a second pass through family 6 that moved 18 wording-drift LEGOs into family 2; family 6 is now tense, person, "-ing"/infinitive and clause-shape differences.
