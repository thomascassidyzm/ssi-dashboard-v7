# ara_lb_for_eng (Lebanese Arabic): fix plan (cs #886, for Kai's review Wed 16 Dec)

**This is a read-only plan. Nothing was applied, rendered or written.** Data: nightly copy `ssi_copy_20261215t033000z`, built 2026-12-15T04:11:54Z. It was read with the committed `ops/paid-cleanup-scan-447/copy-read.cjs` (`dump` and `snap`, copy only). The families come from `ops/paid-cleanup-scan-447/detect.cjs` and the three LEGO-check detectors (`silent_lego`, `zut_lego` via `normalizeForZUT`, `component_not_in_lego`), run unchanged over the dump file. Edits made on live after the copy was taken do not show here. Every hit below was read by hand.

**R0.8:** there is no decision log for this course under `ops/`. The `ops/316-…`, `324-…` and `338-ara-…` folders belong to **ara_for_eng** (MSA). ara_lb's own record is `ops/sister-propagation/ara_lb_for_eng/record.md` (#698: the LEGO مبسط was changed to مسلّي, applied 18 Nov). The #447 Arabic report (17 Nov) flagged the 3 duplicate debuts in item 6 and S0631L01; they are still open.

**Course shape:** 657 seeds (all released), 1,424 LEGOs, 13,948 rows. **Every row and every seed has clips**, unlike glg and hrv. So any text change past seed 300 costs characters too.

**Voices (from the copy's clip table):**
- **Target:** Azure `ar-LB-LaylaNeural` and `ar-LB-RamiNeural`, on all 657 seeds. **Target-side changes are Azure chars, not Cartesia.**
- **Known (English):** mostly Cartesia (two voices: d293d509… 3,983 clips and 71a7ad14… 4,404). There are also Azure Sonia (3,294) and xAI (220).

**How chars are counted:** they were counted, never rendered or dry-run.
- A changed target = new target length × 2 voices (Azure).
- A changed known = new known length (Cartesia). A changed LEGO gloss adds about 35 for its intro clip.
- A delete, a flag change, or a new seed row that reuses the seed's own clips costs 0.

**Kai's one call: apply items 1-8 as written, Y/N?** Items 9-14 need a ruling each. Items 15-16 need no fix.

## Summary

| # | item | rows | chars |
|---|---|---|---|
| 1 | **Build rows padded with a meaningless صح / مهم** (seeds 214-365) | 307 (76 strip, 231 delete) | 3,486 Azure |
| 2 | Seed target sentences that are wrong or do not match their LEGO (118, 167, 179, 215, 232, 270, 90) | 8 | ≈ 400 Azure |
| 3 | S0258L01 هناك (MSA) → **هونيك** (Lebanese; the seed already says هونيك) | 10 | 540 Azure |
| 4 | Broken LEGO glosses: 'of u', 'th', 'in it', 'a dawn', 'youth', 'they used to want' | 6 LEGOs + 4 rows (known) | ≈ 400 Cartesia |
| 5 | Rows that do not contain their LEGO: fix 2, delete 5 | 7 | ≈ 50 Azure |
| 6 | Flags: 3 duplicate debuts (one inverted); 4 LEGOs marked not-new that are never taught new; 1 duplicate row | 8 flags + 1 delete | 0 |
| 7 | Missing clips: 3 rows with no target clips; 55 rows with no known clip | 58 | 130 Azure + ≤ 1,662 Cartesia (library first) |
| 8 | Seed sentence never played as a row | 46 ≤ 300, 28 past | 0 (reuse the seed's clips) |
| 9 | 'They want' is spelt three ways (بدون 21 / بيدون 67 / بدهم 1), and بدون also means 'without' | Kai | 0 until ruled |
| 10 | S0094L03 'the way': the LEGO says الطريقة, but its 7 rows and the seed say الطريق ('the road') | Kai | ≤ 400 Azure |
| 11 | ZUT: gender pairs and gloss collisions (8 LEGOs) | Kai | 0 (gloss changes ≈ 150 Cartesia) |
| 12 | Seed wording: 275 'Longer' = أكتر من هيك; 58 'enough' = كتير; 253 بشوي دقايق | Kai | ≤ 200 Azure |
| 13 | Spelling: إمي (LEGO and 11 rows) vs أمي (seed 239) | Kai | 0 (same sound) |
| 14 | S0631L01 'what would you like' use rows that are not English ('because what would you like?') | Kai | 0 (delete) |
| 15 | Detector hits that are artefacts (clitics بـ/لـ/هالـ, inflections) | 0 | 0 |
| 16 | 21 known-slot clips labelled target1/target2 in the clip table (the audio is English) | 0 | 0 |
| | **total (1-8)** | **≈ 380 rows changed or deleted + 46 seed rows added** | **≈ 4,600 Azure + ≤ 2,050 Cartesia; 0 other providers** |

## 1. Build rows padded with a meaningless صح / مهم (307 rows, 3,486 Azure chars)

**This is the biggest family.** From seed 214 to seed 365, 305 build rows and 2 use rows end in a word the English does not say: صح ('right?') or مهم ('important'). Each one is a generation artefact. The learner hears a prompt and is then given an answer carrying an extra word. Some of the padded rows are also broken Arabic, for example *الكرة مهم* for 'the ball is important', where the agreement is wrong. Confidence: high.

**The fix:** remove the trailing word.
- **76 rows** become a new, distinct row. They are re-rendered (3,486 Azure chars).
- **231 rows**, once stripped, are identical to a row already in the same basket. These are **deleted**, at 0 chars.
- After the deletes, 51 LEGOs keep 1 build row and 66 keep 2. S0230L01 (شاب) is the thinnest. Thin baskets are refilled at build time and are not priced here.
- A row is skipped when its English does say 'right' or 'important'.

| row | known | current → proposed |
|---|---|---|
| S0222L01 build | he's trying to tell me something | عم يحاول يخبرني شي مهم → **عم يحاول يخبرني شي** |
| S0225L01 build | an important answer here | جواب مهم صح → **جواب مهم** |
| S0236L02 build | I know she was going to try to help | بعرف إنو رح تحاول تساعد صح → **بعرف إنو رح تحاول تساعد** |
| S0244L01 build | I know I've learnt a lot already | بعرف إنو تعلمت كتير هلق صح → **بعرف إنو تعلمت كتير هلق** |
| S0250L03 build | can you tell me something? | فيك تخبرني شي مهم؟ → **فيك تخبرني شي؟** |
| S0257L02 build | I know I like that blue thing | بعرف إنو بحب هالشي الأزرق صح → **بعرف إنو بحب هالشي الأزرق** |
| S0221L01 build | the ball is important | الكرة مهم صح → **delete** (the stripped text is a twin) |
| S0226L01 build | the important man | الرجل مهم صح → **delete** |
| S0227L01 build | that man is really good | هالرجل منيح صح → **delete** |

The full list of 307 rows can be regenerated from the dump with the rule above. Kai should look at one row in particular: S0248L03 *بعرف إنو وبدي فلوسي ترجع* keeps a stray و after stripping. It should read **بعرف إنو بدي فلوسي ترجع**.

## 2. Seed target sentences that are wrong or do not match their LEGO (≈ 400 Azure)

| seed | known | current → proposed | why |
|---|---|---|---|
| 118 | …when we were in the pub | حاسس أحسن من لما كنا **بالسرفيس** → **بالبار** | سرفيس is a shared taxi. The LEGO is بالبار. |
| 167 | What do you need to do tomorrow afternoon? | بكرا **البعد** الضهر → **بكرا بعد الضهر** | The article is wrong. The LEGO is correct. |
| 179 | …on Sunday afternoon? | يوم الأحد **البعد** الضهر → **يوم الأحد بعد الضهر** | Same as 167. |
| 215 | I went out on Saturday night. | طلعت **ليلة السبت** → **طلعت يوم السبت بالليل.** | The LEGO is يوم السبت بالليل. Also, ليلة السبت is read by many speakers as Friday night. |
| 232 | I know an old woman who… | بعرف **ستة** كبيرة… → **بعرف مرا كبيرة فيها تتذكر الجواب.** | ستة means 'six'. The LEGO is مرا كبيرة. |
| 270 | Because I'm worried that I'm going to be late. | لأني خايف رح أتأخر → **لأنو قلقان إنو رح أتأخر.** | This matches LEGOs S0270L01 and L03, which is the whole seed. |
| 90 | If you can speak more slowly that would be great. | …**كان** أحلى → **…بيكون أحلى.** | The LEGO is بيكون أحلى. Row U01 already says exactly this. Row S0090L01U02 كان أحلى تحكي بشوي → **بيكون أحلى تحكي بشوي**. |

## 3. S0258L01: هناك → هونيك (10 rows, 540 Azure)

The LEGO 'what's that blue thing over there' = *شو هالشي الأزرق هناك* uses MSA هناك. The seed and Lebanese speech say **هونيك**. The change covers the LEGO and its 10 rows. Item 1 already strips the build rows that end in صح or مهم.

## 4. Broken LEGO glosses (known side only, ≈ 400 Cartesia including intros)

| LEGO | current | proposed known | evidence |
|---|---|---|---|
| S0142L02 | of u = منك | **of you** | typo |
| S0144L03 | th = مما | **than** | the gloss is truncated (seed: earlier *than* I wanted) |
| S0098L01 | in it = بشي | **about something** | seed: لازم أفكر **بشي** تاني ('consider something else') |
| S0584L01 | a dawn = صبح | **morning** | صبح means morning (كل صبح = 'every morning'). Its rows already say 'morning'. Also: B01 known → 'morning'; B02 'every dawn' → **every morning**; U06/U07 'at dawn' → **in the morning** |
| S0230L01 | youth = شاب | **a young man** | seed 230: 'a young man who wants…' |
| S0212L01 | they used to want = كانوا بدون | **they wanted** | all of its rows say 'they wanted'. The spelling goes to item 9. |

## 5. Rows that do not contain their LEGO (≈ 50 Azure)

| row | current | proposed |
|---|---|---|
| S0078L01U01 (LEGO فهمت) | I don't understand what you said = مش فاهم شو قلت | target → **ما فهمت شو قلت** (this is also seed 78) |
| S0142L03B02 (LEGO ممنونك) | I'm grateful = أنا ممنون | **I'm grateful to you = أنا ممنونك** |
| S0098L01U02 | I know it now = بعرفو هلق | **delete** (it has nothing to do with بشي) |
| S0083L01U03 (LEGO عن) | I'm surprised about what happened = مندهش من شو صار | **delete** (the Arabic is fine but has no عن) |
| S0145L01B03 (LEGO مش مبسوط بعد) | not happy now = مش مبسوط هلق | **delete** |
| S0126L03B03, U02 (LEGO يغير 'he changes') | it's changing (now) = عم يتغير (هلق) | **delete both**. يتغير is a different verb. |

## 6. Flags and a duplicate row (0 chars)

- **Duplicate debuts** (the #447 finding, still open): **S0017L01** 'she wants = بدها' is the first teaching but is marked not-new. Make it **new** and make **S0035L01 not-new**. Set **S0245L01** happy = مبسوط (it repeats S0076L01) and **S0519L02** the small = الصغير (it repeats S0069L03) to not-new. Seeds 245 and 519 keep other new LEGOs. Seed 245 is not yet played (item 8), so add it as a row first, using the #513 method.
- **Marked not-new but never taught new:** S0037L01 بدأت, S0047L01 بعتقد, S0207L01 عملت, S0257L01 الأزرق → set to **new**. Without this the basket stays dark (canon P25).
- **Duplicate row:** S0207L01U01 = S0207L01B02 'you did something = عملت شي'. Delete U01.

## 7. Missing clips (130 Azure + ≤ 1,662 Cartesia)

- **No target clips** (both voices): S0632L02U06, S0635L03U08, S0639L02U06. Cost: 130 Azure.
- **No known clip:** 55 rows (S0029L01U01-U05, S0058L02B03/U03, then mostly seeds 316-664). Look for the same English line in the library first. #447 found that most of these already exist in a sister Arabic course. The worst case is 1,662 Cartesia chars.

## 8. Seed sentence never played as a row (0 chars)

**The fix is the same as in glg and hrv:** add the seed sentence as the last use row of its last new LEGO, using the seed's own clips (all 657 seeds have clips).
- **Seeds 1-300 (46):** 47, 50, 55, 57, 58, 76, 78, 82, 90, 118, 166, 167, 170, 171, 178, 179, 196, 205, 212, 215, 216, 219, 225, 230, 232, 237, 238, 239, 243, 244, 245, 251, 253, 254, 258, 260, 270, 273, 275, 276, 279, 281, 287, 288, 295, 296.
- **Past 300 (28):** 340, 351, 372, 373, 376, 406, 409, 416, 441, 473, 493, 495, 522, 536, 537, 541, 543, 549, 565, 609, 617, 624, 628, 648, 656, 662, 663, 667.
- **Correct first** seeds 90, 118, 167, 179, 215, 232 and 270 (item 2). Their rows then reuse the **new** seed clips. Hold 212, 253, 258 and 275 until items 9 and 12 are ruled.

## Kai's calls

**9. 'They want', three spellings.**
- S0200L02 debuts *بدون* (21 rows). S0209L01 debuts *بيدون* (67 rows), which is the same pair taught twice. S0288L03U04 says *بدهم*. Seed 212 has *كانوا بيدون* and seed 426 has *بيدون*.
- *بدون* is also the course's word for 'without' (S0540L02), so the two collide on screen.
- Proposal: one spelling everywhere, e.g. **بدّن** (Lebanese *baddon*). Then make S0209L01 not-new. **0 chars:** the sound is the same, so this is a text change only, if Kai rules the clips still match.

**10. S0094L03 'the way'.**
- The LEGO is الطريقة ('the method'). Its 7 rows and seed 94 say الطريق ('the road').
- **Option A:** the seed becomes *هيدي هي الطريقة الوحيدة اللي رح تشتغل*. That makes everything feminine, so S0094L04 الوحيد→الوحيدة, S0094L05 هيدا→هيدي and S0094L02 يشتغل→تشتغل, with knock-on edits to their rows. This is ≤ 400 Azure.
- **Option B:** the LEGO becomes الطريق and the rows stay. 0 chars, but 'the road' is a weaker teaching of 'the way'.

**11. ZUT (one prompt, two targets).**
- **Gender pairs:** enough كافية/كافي; my friend صاحبي/صاحبتي; new جديدة/جديد/الجديدة; kind طيب/طيبة; busy مشغول/مشغولة. Proposal: gloss the feminine ones as '(f)' or by context.
- **Other collisions:** 'that it' إنو (S0102L01) vs إنها (S0124L01): S0124L01 → **that she / that it (f)**. Its row *بفكر إنها مش سهل* also needs سهلة. 'night' الليل/ليلة. 'without' من دون ما (before a verb) vs بدون.

**12. Seed wording.**
- 275 'Longer.' = أكتر من هيك, while the LEGO is أطول. In Lebanese both are natural for time. Either the seed becomes **أطول.** or the LEGO becomes 'longer than that = أكتر من هيك'.
- 58 'when you understand enough words' = كلمات **كتير** ('many'). Should it be **كفاية**?
- 253 'in a few minutes' = **بشوي دقايق**, while the LEGO is بعد دقايق. Should it be **بعد شوي دقايق**?

**13. إمي vs أمي.** The LEGO S0239L01 and its 11 rows spell 'my mother' إمي, as it is spoken. Seed 239 spells it أمي. Pick one; it costs 0 chars.

**14. S0631L01 'what would you like = شو بدك'.** Use rows such as 'because what would you like? = لأنو شو بدك؟' are not real English. Delete U02, or rewrite it (the #447 K9 finding).

## No fix (listed so they are not raised again)

**15. Detector artefacts:**
- `component_not_in_lego` (74): nearly all of these are the clitics بـ / لـ / هالـ / عا shown as their own part ('in = بـ'), plus pronoun-suffix parts. Not a fault.
- `untaught_target` (131): mostly inflections or clitic forms of words already taught. Examples: تحكي after أحكي; ناس inside بناس (S0022L03); أجاوب inside لأجاوب (S0027L03); الفكرة/فكرة. The few real ones are already covered in items 4-5.
- `lego_not_in_seed_target` past 300 (يورجيك, قهوتي, التلفزيون, …): pronoun suffix or article artefacts.
- `lego_not_in_seed_known` (469): English glosses that are not word-for-word in the seed.
- `article_drift` (5) and `lego_syll_7_8` (12): left as they are.

**16. Clip labels:** 21 known-slot clips are labelled target1 or target2 in the clip table: Cartesia d293… (13) and xAI (6+), plus seed 303's known clip. The audio is English and matches the known text, so learners are not affected. This is metadata only.

## Gaps

- **Phrase target voices were not read.** The committed `snap` fetches voices for seed clips and for phrase known clips only. "Azure ar-LB on target" is taken from the 657 seeds. If any phrase target was re-recorded in Cartesia (as in the #698 مسلّي pass), the Azure/Cartesia split for items 1-3 moves; the totals do not.
- **Live edits after 04:11Z on 15 Dec are not seen.** Re-read the live rows before any apply.
- **The Lebanese grammar judgements are mine and are not native-checked.** This covers items 2, 9-13, plus the ليلة السبت reading. Kai or a Lebanese reader should confirm them before rendering.
- **Thin baskets after item 1** (51 LEGOs left with 1 build row) are not refilled or priced here.
