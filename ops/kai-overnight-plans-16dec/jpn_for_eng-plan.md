# jpn_for_eng (Japanese for English speakers): fix plan (cs #889, for Kai's review Wed 16 Dec)

**This is a read-only plan. Nothing was applied, rendered or written.** Data: nightly copy `ssi_copy_20261215t033000z`, built 2026-12-15T04:11:54Z, read with the committed `ops/paid-cleanup-scan-447/copy-read.cjs` (`dump` and `snap`, copy only). Families come from `ops/paid-cleanup-scan-447/detect.cjs` and the three LEGO-check detectors, run unchanged over the dump file, then read by hand. Edits made on live after 04:11Z do not show here.

**ZUT check:** the target is Japanese, and `isChinese('jpn_for_eng')` returns **true** (jpn is in its character-based list). So the LEGO-check `oneThing` logic was run exactly as the tool runs it: English known side with spaces, Japanese target side spaceless.

**R0.8 / what was already decided:** there is no single decision log for this course. The nearest record is the 17 Nov scan `ops/paid-cleanup-scan-447/reports/jpn.md` (#447, 441 findings in 14 families, F1-F14). I did **not** copy it. I checked all 441 of its rows against today's copy:
- **Fixed since 17 Nov:** most of F3/F3b (he/she + たい), F4 (wrong meaning), F7 (two sentences), 72 of 180 F12 duplicates, 27 of 32 empty-audio rows, 36 of 53 unplayed seeds; S0151L02 (#224), S0282L01 (now ううん).
- **Still exactly as they were:** F1, F2, F5, F6, F8, F10, F11, F14, 12 F3 rows and parts of F4/F9/F12. These are the open items below.
- Also respected: the census lists (d/af659c82, d/71221f73: the 8 LEGO ZUT clashes are KNOWN), #515 (S0345L01 not-new against S0255L01), Kai's 21 Oct rule (a use-vs-use clash counts only with a LEGO on one side), #712/#696 (seeds 451-668 open-end fixes, applied).

**Course shape:**
- **668 seeds, all released.** 1,368 LEGOs, 14,707 rows (1,274 debuts, 1,282 components, 4,355 builds, 7,796 uses).
- The 17 Nov scan recorded that the app serves seeds 1-300 only. I could not re-check that (Gap 2), so items are split 1-300 / 301+.
- **Seed 632** (a glass of water = 水。) has one LEGO (water = 水, not-new) and **no rows at all** (Kai call H).
- Nearly every row has clips (9 rows lack t1, 15 lack known; see item 7). So every text change costs characters.

**Voices (from the copy's clip table):** all Cartesia.
- Target: `cb21b4af…` (target1) and `33658a29…` (target2) on the seeds.
- Known (English): `d293d509…` on 13,514 clips and 1,244 presentations.
- 37 English clips (810 chars) are in other voices: xAI ×22, Azure Sonia ×1, two other Cartesia voices ×13. Almost all are in seeds 301+ (Kai call G).
- Phrase target voices are not in `snap`. I assumed they match the seed voices (Gap 1).

**How chars are counted:** counted, never rendered or dry-run.
- A changed known = new length (Cartesia `d293`). A changed target = new length × 2 (Cartesia).
- A delete, a flag change, or a seed row that reuses the seed's own clips costs 0.

**Kai's one call: apply items 1-9 as written, Y/N?** Kai calls A-I need a ruling each. Item 10 needs no fix.

## Summary

| # | item | rows | chars |
|---|---|---|---|
| 1 | The same row twice in one basket (all in seeds 1-300) | 62 delete | 0 |
| 2 | A row that does not contain its LEGO (多すぎる, いられる, だけ, 土曜の夜…) | 14 delete + 4 reword | ≈ 156 Cartesia |
| 3 | English question with no "?" (S0072, S0075, S0077, S0079) | 11 | ≈ 252 Cartesia known |
| 4 | Bare たい (= I) under he/she/they English (S0052, S0212-S0216, seed 212) | 12 | ≈ 351 Cartesia known |
| 5 | Verb LEGO English without "to" (K54): pay → to pay… | 19 LEGOs | ≈ 225 Cartesia known |
| 6 | Seeds 231/232/264: "old" → "elderly" (as the LEGO says); S0040L01 "what kind of feeling" → "how do you feel" | 4 | ≈ 131 Cartesia known |
| 7 | Empty audio slots | 5 (2 deleted by item 1) | ≈ 47 Cartesia |
| 8 | Not-new LEGO never taught: S0207L01 やった, S0257L01 青い → new | 2 flags | 0 |
| 9 | Seed sentence never played as a row (1-300) | 17 seeds | 0 (reuse the seed's clips) |
| A | 20 particle/bound-ending LEGOs (ね, から, よ, だけ, たかった…) grow to their word | Kai | ≤ 9,956 Cartesia (upper bound) |
| B | 12 LEGOs not in their own seed: re-cut or make a component | Kai | ≤ 1,815 Cartesia |
| C | Seeds 68 / 194: "what are you looking for?" = 何を探してる vs 何探してる | Kai | ≈ 365 Cartesia |
| D | Seed 16 彼は…戻りたい → 戻りたがってる | Kai | ≈ 40 Cartesia |
| **E** | **Template padding in seeds 301-654: "‹bare LEGO› + fixed frame"**, 601 rows | Kai | 0 (delete) to read-then-reword |
| F | Polite register (ます/ません) in seeds 643-667 vs plain everywhere else; 6 of the 10 LEGO ZUT clashes | Kai | 0 (flags) or re-build |
| G | 37 English clips in the wrong voice (xAI / Azure / other Cartesia) | Kai | ≈ 810 Cartesia known |
| H | Seed 632 "a glass of water = 水。": one not-new LEGO, no rows, and the Japanese does not say "a glass of" | Kai | 0 (retire) or build cost |
| I | 4 LEGOs past the syllable cap (S0074L02, S0090L01, S0277L03, S0291L02) | Kai | basket re-cut cost |
| 10 | Detector artefacts: components, known-side latitude, qmark, syllable estimate, zut_use, tags, articles | 0 | 0 |
| | **total (1-9)** | **≈ 76 rows deleted, ≈ 70 rows/LEGOs/seeds edited, 2 flags, 17 seed rows added** | **≈ 1,160 Cartesia; 0 Azure; 0 other providers** |

## Items 1-9: apply as written

### 1. Duplicate rows: 62 deletes, all in seeds 1-300
The same known+target appears twice in one basket. Rule: keep the use copy and delete the build copy. Where both copies are builds or both are uses, delete the later one. Examples:

| row | twin | known | target |
|---|---|---|---|
| S0025L01U01 | B02 | will you help now? | 今、手伝ってくれる？ |
| S0061L01U01 | B01 | could you say that again? | もう一度言って？ |
| S0062L01U08 | B03 | I'm not sure if I can do it | できるか分からない |
| S0075L01U01 | B01 | have you got more to learn | まだ学ぶことある？ |
| S0194L01U01 | B01 | what are you looking for? | 何探してる？ |

Two exceptions. **S0068L02:** U01, U09 and U10 are all "what are you looking for? | 何探してる？", and U01 has no target audio. Delete U01 and U09, and keep U10. **S0076L02:** delete U04, the copy with all three slots empty. Both exceptions are also in item 7. Seeds 61, 62, 69, 75 and 82 have three copies of one row; delete two. The full list is in `jpn_for_eng-rows.json`. **Cost: 0.**

### 2. Rows that do not contain their LEGO (18, from #447 F6, unchanged)
- **Delete (14):**
  - S0108L01U09 起きた under 起きる; S0109L03U09 学び始めたばかり under 学ばないといけない.
  - S0154L01U10/U11 (日曜, under 土曜の夜; 日曜 is not taught until 175); S0195L01U10 (no お金).
  - S0273L02U01/U02/U03/U05 (働きすぎ / 考えすぎる…, under 多すぎる).
  - S0276L02B02/U01/U06 (いたい / いられない, under いられる; K50).
  - S0280L03U05/U07 (しか…ない, under だけ).
- **Reword (4):** S0274L02B02/B03/B04/U03 under 出ないといけない. The basket has only 4 builds, so each row is reworded to contain the LEGO, e.g. "I have to leave now | 今、出ないといけない". **≈ 156 chars.**

### 3. Question marks on the English (11)
S0072L02U01, S0075L01U01/U02/U05, S0077L01U05, S0079L01U01/U02/U04/U05/U07/U08. Example: "when did you go | いつ行った？" → "when did you go?". The known clip is re-voiced so it is read as a question. **252 chars.** U01 rows in 75 and 79 may go in item 1 first; the cost then drops.

### 4. Bare たい under he/she/they (12)
Japanese with no subject and bare たい means "I". The English changes; the Japanese stays.
- SEED212 "they wanted to ask for help" → "I wanted to ask for help".
- S0052L01U04/U08, S0212L01B03/U01/U04/U05/U10, S0214L01U07, S0215L01U07, S0215L02U07, S0216L01U07: "he/she/they wanted…" → "I wanted…".

The earlier pass already did this for seeds 299/300 and 34/35. **351 chars.**

### 5. K54 "to" on verb LEGOs (19)
S0002L01 do, S0023L01, S0044L02, S0052L02, S0053L01, S0054L02, S0054L03, S0058L01, S0066L02, S0083L01, S0091L01, S0095L03, S0133L02, S0186L03, S0241L01, S0255L01, S0295L01, S0299L01 and S0300L01 each get "to …". Each intro is re-voiced in the same pass. Six of them (002, 053, 241, 255, 299, 300) are also in Kai call B; if B re-cuts them, drop them here. **225 chars.**

### 6. Seed English (4)
- SEED231 → "I know an elderly person who wanted to ask for help" (年配の人 is "person").
- SEED232 → "…an elderly woman…".
- SEED264 → "an elderly man".
- S0040L01 "what kind of feeling" → "how do you feel" (with B01).

**≈ 131 chars.**

### 7. Empty audio (5)
- S0068L02U01 and S0076L02U04 are deleted by item 1.
- Render: S0077L02B04 known (20), S0096L01U03 t1+t2 (7 × 2), S0108L01B03 known (13).

**≈ 47 chars** through `/api/audio/render`.

### 8. Flags (2)
S0207L01 やった and S0257L01 青い are not-new, but nothing earlier teaches them. Both already have debuts and baskets. Flip both to new. **0.**

### 9. Seed never played as a row (17, seeds 1-300)
The seeds are 8, 13, 28, 32, 36, 40, 68, 120, 123, 149, 191, 221, 236, 241, 244, 253 and 257.

The fix is the one Kai used for 37 seeds on 29 Oct. Where a row has the seed's exact Japanese, the seed's English takes that row's English and clip. Otherwise, add the seed as a USE row on the seed's own clips. **0.**

Three of these are tied to other items: 68 waits on call C, 241 on call B, 257 on item 8. The other 216 hits are in 301+ (Gap 3).

## Kai calls

**A. Particle or bound ending as its own LEGO (20 LEGOs, seeds 1-300, #447 F1, still open).**
- The LEGOs: S0022L02 から, S0052L01 たかった, S0071L01 たくなかった, S0106L01 なくても, S0113L02 だろう, S0120L01 ね, S0132L03 ほど, S0135L02 のか, S0136L02 よ, S0137L02 ほうが, S0140L02 ことが, S0146L01 らしい (not in its seed), S0170L01 てほしい, S0190L03 いい, S0206L02 のが, S0224L01 ばかり, S0269L02 たくない, S0279L01 なかった, S0280L03 だけ, S0297L02 あまり.
- Canon L7/L22: each grows to the word it attaches to in its own seed (e.g. because I want to meet = 会いたいから), and its basket is re-made.
- **≤ 9,956 Cartesia** if every row is re-voiced. A real rebuild keeps rows that already use the combination, so the true cost is lower.

**B. LEGO not in its own seed (12).**
- Make it a component of the M-LEGO that already tiles the seed: S0002L01 やる, S0241L01 渡す, S0300L01 見られる (0).
- Re-cut to the seed's form:
  - S0053L01 入れる → 入れたかった
  - S0055L01 よく眠れる → よく眠れなかった
  - S0062L01 → 手伝えるか分からない
  - S0069L01 (stand-in した)
  - S0299L01 → 払いたい
- S0061L01: seed Japanese → ゆっくり、もう一度言って.
- S0262L01: seed English → "who were you talking to yesterday?".
- **Caution:** S0255L01 出る is the twin that S0345L01 was made not-new against (#515).
- **≤ 1,815.**

**C. Seeds 68 / 194.** Both say "what are you looking for?" (何を探してる / 何探してる). Merge 68 L01+L02 into 何を探してる (its "what are you = 何を" gloss is wrong anyway), and set 194's Japanese to 何を探してる？ so that its LEGO becomes not-new. **≈ 365.**

**D. Seed 16** 彼は…戻りたい → 戻りたがってる (taught at 17). **≈ 40.** The basket rows were already turned into 戻る rows.

**E. Template padding in seeds 301-654 (601 rows across 348 LEGOs).**

This is the generation pattern for this course. A build or use row is the bare LEGO plus one of 19 fixed frames:

| frame | rows |
|---|---|
| かもしれない / かも | 135 + 13 |
| から | 78 |
| とは思わなかった | 57 |
| かどうか分からない | 38 |
| か気になる | 35 |
| って聞いた | 35 |
| のことを聞いた / 話してた / 話した | 23 + 18 + 14 |
| 大丈夫だと思う | 23 |
| って言われてた | 21 |
| と話してた | 19 |
| だと思った / と言ってた | 17 + 17 |
| か聞いてみる | 16 |
| 関係ない | 15 |
| 問題にならない | 14 |
| 見たことない | 13 |

- The same frames appear on only 8 of 4,694 rows in seeds 1-300.
- 280 rows are in 301-450 and 321 in 451-668. So the #247 rebuild band did not remove the pattern.

I read a fixed sample of 40 (every 15th row). About a quarter are wrong. Examples:
- 最低のことを話した "because of the minimum"
- 上のことを話した "about above"
- 心配のことを聞いた "she asked about worry"
- 幸せとは思わなかった "I didn't think that it was happiness"
- 次のことを聞いた "she asked what comes next"
- みんなの時間問題にならない (drops が)
- 番かもしれない "it might be my turn" (no "my")

About 5 more repeat the item 4 fault in a frame: "he might not have wanted…" 一人にしたくなかったかもしれない, and "I wonder if he wants to close his eyes" …閉じたいか気になる. The rest are grammatical but thin: one frame bolted onto every LEGO.

**R0.5: 40 of 601 read, so I propose nothing to apply.** Options:
- (a) a follow-up job reads all 601 by hand and deletes or rewords. Deletes cost 0. Only 3 LEGOs would drop below 4 rows if every template row went.
- (b) leave it while seeds 301+ are not served.

**F. Polite register at the end of the course.**
- Seeds 643-667 switch to です/ます: なさいますか, いただけますか, できます, されています, 思われますか, お気になりませんか, 話せます, 思います, 気にしませんか, お手伝いできます. The rest of the course is plain form.
- This is the source of 6 of the 10 LEGO ZUT clashes: can speak 話せる/話せます, are doing やってる/おられます/されています, can do, think, don't mind, can help.
- **Is this a deliberate polite section, Y/N?** If yes, the clashes need the English to mark politeness (K23), or the LEGOs set not-new with a note. If no, it is a re-build of the band.
- The other 4 clashes are the census's KNOWN items: that, three, woman, over there.

**G. English clips in the wrong voice (37 clips, 810 chars).**
- 36 are in seeds 301+, plus S0191L01U01 (Azure Sonia).
- 33 of them are also tagged `target1`/`target2` in the clip table, although every one is used as a known clip. The role tag is metadata only (0 chars).
- Re-voice in `d293`, Y/N? **≈ 810 Cartesia.**

**H. Seed 632** "a glass of water = 水。".
- It has one LEGO (water = 水, not-new) and no rows, so the seed teaches nothing and is never played.
- Its English also says more than the Japanese (no 一杯).
- Retire the seed (0), or fix the seed and build a basket (≈ 40 seed chars + build cost).

**I. Syllable cap.** These four are 12-14 morae by hand; the tool's estimate says 9-10 (chars ÷ 1.5 undercounts kana):
- S0074L02 理解するのを手伝ってくれて
- S0090L01 もっとゆっくり話してくれる
- S0277L03 来週早めに大事な会議がある
- S0291L02 上手に話せるようになるといいな (re-cut by #224 and still long)

Re-cutting these means rebuilding their baskets.

## 10. No fix (artefacts)
- **component_not_in_lego 159:** dictionary-form tiles inside inflected LEGOs (話す in 話したい). Japanese verbs inflect, and components are never played.
- **lego_not_in_seed_known 451:** am/will/is latitude (K6) and seed-English drift. The 1-300 ones were read on 17 Nov; the drift is in items 6 and 9.
- **qmark_mismatch 209:**
  - 32 are in 1-300: 11 are item 3, and the rest are ね tags or requests written without ？.
  - 177 are in 301+ and were not read (Gap 3).
- **lego_syll_7_8 28 / over8 4:** the estimator is wrong for kana (see I).
- **zut_use 25:** use-vs-use, Kai's 21 Oct rule. The ones with a LEGO are in call F.
- **dup_debut 6:** KNOWN (d/9113817a).
- **tag_phrase 2:** component tiles. **article_drift 2:** Japanese has no articles.
- **silent_lego 0.**

## Gaps
1. **Phrase target voices are not in `snap`.** I assumed the seed voices, so every target char is priced as Cartesia.
2. **I did not verify that the app serves only seeds 1-300.** That fact comes from the 17 Nov scan; the learning-app config is outside this workspace.
3. **Seeds 301-668 were not read row by row.** I read only call E's sample of 40. The 216 unplayed seeds and 177 question marks in 301+ are counted, not read. The he/she + たい pattern was not scanned in 301+.
4. **Not scanned:**
   - untaught target words (the spaceless dump has no word tokens);
   - whether every seed part is covered by a LEGO;
   - intro wording;
   - clip vs text (by ear only).

   No native reader read any of this; the Japanese wordings come from the #447 scan, which cites DBJG.
5. The full row lists (62 duplicate pairs, 18 missing-LEGO rows, 17 unplayed seeds, 601 template rows) are committed beside this plan as `jpn_for_eng-rows.json`.
6. I did not check whether any changed row is one of the course's human recordings.
