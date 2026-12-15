# deu_for_zho (German for Chinese speakers): fix plan (cs #888, for Kai's review Wed 16 Dec)

**This is a read-only plan. Nothing was applied, rendered or written.** Data: nightly copy `ssi_copy_20261215t033000z`, built 2026-12-15T04:11:54Z. It was read with the committed `ops/paid-cleanup-scan-447/copy-read.cjs` (`dump` and `snap`, copy only). The families come from `ops/paid-cleanup-scan-447/detect.cjs` and the three LEGO-check detectors, run unchanged over the dump file. Edits made on live after the copy was taken do not show here. Hits were read by hand. Some families (item 1 and item 3) were found by reading rows, not by a detector.

**ZUT check on the known side:** the course's known side is Chinese. `isChinese('deu_for_zho')` is false, because it looks at the target. So the LEGO-check `oneThing` logic was run with `normalizeForZUT(known, true)` (spaceless) for the known side and `normalizeForZUT(target, false)` for the German side. Chinese has no spaces, so the result is the same as the tool's own call. Note that diacritics are stripped, so könnte and konnte collapse into one.

**R0.8:** there is no decision log for this course under `ops/`.
- The `ops/deu-*`, `306-`, `318-` and `561-` folders are deu_for_eng.
- `ops/zho-chinese-name-696/` touched deu_for_zho, but only for the course-name rows.
- `ops/paid-cleanup-717/item12/SPOTCHECK.md` spot-checked 61 deu_for_zho rows and passed them.
- `ops/overnight-785/item9-plans/item-16` counted 74 wrong-new LEGOs here on 23 Nov; the matching family is item 5 and Kai call D.

**Course shape:**
- 300 released seeds (1-300) and 368 draft seeds (301-668, not reviewed here).
- 290 released seeds have LEGOs with rows: 676 LEGOs, 5,965 rows.
- **10 released seeds have LEGOs but no rows at all** (Kai call G).
- **Every row has clips.** So every text change costs characters.

**Voices (from the copy's clip table):**
- **Target:** Azure `de-DE-KatjaNeural` (target1) and `de-DE-ConradNeural` (target2) on 299 seeds; 2 seeds are on Cartesia. **Target changes are Azure chars × 2.**
- **Known (Chinese):** Azure `zh-CN-XiaochenNeural` on 4,746 clips. Cartesia f9a4b3a6… has 218 known clips and 3 presentation clips. **Known changes are Azure.**
- Phrase target voices are not in `snap`. I assumed they match the seed voices (Gap 1).

**How chars are counted:** they were counted, never rendered or dry-run.
- A changed target = new length × 2 (Azure).
- A changed known = new length (Azure Xiaochen). A changed LEGO gloss adds about 35 for its intro.
- A delete, a flag change, or a seed row that reuses the seed's own clips costs 0.

**Kai's one call: apply items 1-6 as written, Y/N?** Kai calls A-H need a ruling each. Item 7 needs no fix.

## Summary

| # | item | rows | chars |
|---|---|---|---|
| 1 | **Template padding: "‹bare LEGO› ist sehr wichtig/gut/interessant/schwierig/schön"** (seeds 111-174) | 276 delete | 0 |
| 2 | Seed known sentences that are wrong: 34 (a different sentence entirely), 31 (lost its past tense) | 2 seeds | ≈ 30 Azure |
| 3 | Rows whose known and target say different things; broken Chinese 安静地是; "sehr großartig" | 19 (6 delete, 13 fix) | ≈ 185 Azure target + ≈ 90 Azure known |
| 4 | S0131L04 gloss "…的人" for herumgehen; S0165L02 use rows that do not contain ob | 1 LEGO + 5 delete | ≈ 36 Azure |
| 5 | Flags: 7 duplicate debuts → not new; 1 duplicate row (S0026L04B02) | 7 flags + 1 delete | 0 |
| 6 | Seed sentence never played as a row | 64 seeds | 0 (reuse the seed's clips) |
| A | 58 LEGOs left with 0-1 use rows after item 1: regenerate about 4 each? | Kai | ≈ 16,000 Azure if yes |
| B | 22 seeds whose target does not say its LEGO (Auto/Bus, finde/denke, dort/da, Fortschritt…) | Kai | ≤ 2,000 Azure |
| C | LEGO glosses wider than the target (她认识=kennt, 见到某人=jemanden, 有=getan…) | Kai | ≈ 250 Azure |
| D | ZUT for one Chinese word against German inflections (43 LEGOs) + 60 not-new LEGOs never taught new | Kai | 0 (flags) |
| E | 说 + object as sprechen ("etwas sprechen", "nichts sprechen") | Kai | ≤ 200 Azure or 0 (delete) |
| F | Seed 120: 坐车 / Auto vs Bus | Kai | ≤ 110 Azure |
| G | 10 released seeds with no rows (67, 93, 141, 228, 259, 265, 269, 282, 290, 291) | Kai | build cost or 0 |
| H | Untaught words in 7 rows (worst: S0281L02U06 bitte warte während) | Kai | 0 (delete) |
| 7 | Detector artefacts: qmark, components, syllable length, zut_use | 0 | 0 |
| | **total (1-6)** | **≈ 290 rows deleted, ≈ 16 rows/seeds fixed, 7 flags, 64 seed rows added** | **≈ 340 Azure; 0 Cartesia; 0 other providers** |

## Items 1-6: apply as written

### 1. Template padding: 276 rows to delete
Seeds 111-174 have a generator pattern. Almost every LEGO's use rows were filled with "‹LEGO› ist sehr wichtig / gut / interessant / schwierig / schön". When the LEGO is a possessive, a finite verb, a participle, a preposition or an adjective, the result is not German. The Chinese is nonsense too. Examples:

| row | known | target |
|---|---|---|
| S0152L02 | 会很重要。 | hätte ist sehr wichtig |
| S0131L03 | 在很重要。 | im ist sehr wichtig |
| S0121L01 | 你的很美。 | dein ist sehr schön |
| S0128L02 | 认识过很难。 | gekannt ist sehr schwierig |
| S0155L02 | 不介意很好。 | macht nichts aus ist sehr gut |
| S0134L01 | 没有很美。 | kein ist sehr schön |

The detector-free count is 324 template rows; I keep 48 of them:
- infinitive subjects in seeds 65-109 ("Ändern ist sehr schwierig": grammatical, with a capital letter fix that has no audio cost);
- real noun phrases (diese Arbeit, etwas Neues, Ideen, Deutsch, die Frage, jemand, Samstagabend, Sonntagmorgen).

**Delete 276 rows across 65 LEGOs. Cost: 0.** Consequence: 58 LEGOs are left with 0-1 use rows. Those LEGOs are S0121L01 through S0174L01, listed in the evidence below. See Kai call A.

### 2. Seed known sentences
- **S34:** 我觉得我知道你的意思。 ("I think I know what you mean") is paired with *Er will nicht still sein, wenn andere Leute hier sind.* Its 6 LEGOs (安静 / 是 / 如果 / 其他的 / 在这里 / 其他人都在这里) all fit the German. → known **其他人在这里的时候，他不想安静。** (≈ 15 chars)
- **S31:** 你今天晚上想和我说话。 is paired with *Du wolltest…*, and its LEGO is 你以前想 = du wolltest. → **你今天晚上本来想和我说话。** (≈ 13 chars)

### 3. Rows whose two sides disagree (19)
| row | now | fix |
|---|---|---|
| S0021L03U03 | 你今天在学什么？ = lernst du heute schnell? | delete |
| S0021L03U05 | 你现在在学什么名字？ = lernst du jetzt ihren Namen? | known → 你现在在学她的名字吗？ |
| S0021L03B02/B03 | 在学德语 = lernst du Deutsch? | known → 你在学德语吗 / 你在学她的名字吗 |
| S0034L06U05 | 如果其他人都在这里你想说什么？ = wenn andere Leute hier sind willst du sprechen? | known → 如果其他人都在这里，你想说话吗？ |
| S0034L02 (5 rows) | 我不想安静地是。 / 想安静地是 … = ich will nicht still sein | known → 我不想安静。 / 想安静 / 她想安静。/ 我以前想安静。/ 你想更好吗？ |
| S0090L02/L04 (4 rows) | … sehr großartig | target → großartig / … das ist großartig / Deutsch lernen ist großartig / das wäre großartig (92 chars × 2) |
| S0150L01B02 | 你叫什么名字? = du heißt | delete |
| S0146L03B03 | 什么都不行了 = nichts zu funktionieren | delete |
| S0012L02U10 | … = ich würde nicht gern mich an den ganzen Satz erinnern | target → ich würde mich nicht gern an den ganzen Satz erinnern (≈ 104) |
| S0012L02U11, S0004L01U01 | etwas sprechen | see Kai call E |

### 4. Gloss and ob rows
- **S0131L04** has the gloss "…的人" ("the person who…") for *herumgehen*. Its own build rows gloss it as 转 → change the gloss to **转** (≈ 1 + 35 intro).
- **S0165L02** (是不是 = ob): use rows U01-U05 are "Ist es sehr wichtig?" and contain no *ob* → **delete 5** (0). The LEGO keeps its debut and its build rows (nicht sicher ob).

### 5. Flags
- **Duplicate debuts:** set is_new=false on S0155L03 warten (taught at S0082L01), S0158L02 anderes (S0098L02), S0160L03 Deutsch (S0001L03), S0161L02 geben (S0054L01), S0218L03 gemacht (S0089L01), S0245L02 kurzer (S0089L03) and S0270L02 sorgen (S0100L02).
- **Duplicate row:** delete S0026L04B02, which is the twin of B01.

### 6. Seed never played (64 seeds)
These are the detector's 64 seeds: 13, 20, 23, 24, 31, 34, 37, 40, 43, 47, 50, 65, 74, 80, 88, 92, 96, 97, 99, 103, 104, 112, 113, 114, 120, 124, 127, 132, 138, 140, 144, 152, 156, 158, 159, 162, 163, 169, 174, 180, 187, 208, 219, 223, 229, 249, 250, 253, 256, 257, 267, 273, 276, 278, 279, 285, 286, 289, 293, 295, 296, 297, 299 and 300. Add the seed sentence as the seed's last use row, reusing the seed's own clips (0 chars). Do seeds 31 and 34 after item 2. Do the 22 Kai-call-B seeds after B is ruled.

## Kai calls

- **A. Thin LEGOs after item 1.** 58 LEGOs in seeds 121-174 would have 0-1 use rows: 35 with 0 and 23 with 1. Should Popty's normal path regenerate about 4 use rows each (≈ 232 rows × ~70 chars ≈ **16,000 Azure**)? Or leave them thin, which costs 0?
- **B. Seed does not say its LEGO (22 seeds):** 80 fertig/bereit, 85 sie sind/diese Leute, 90 schön/großartig, 92 möchte/würde gern, 103 viele/viel mehr, 113 merken/erinnern, 122 Fortschritt, 138 Ort, 156 ins/in ein, 158 lass uns/Reden wir, 159 wollte/versuche, 162 davon/darüber, 163 finde/denke, 169 tue/mache, 174 verstehen/Verstehst, 256 glaube/denke, 267 Neuigkeiten, 276 noch eine Weile/noch ein bisschen länger, 278 fertigstellen/fertig machen, 289 dort/da, 295 fertigmachen/fertig werden. My suggestion is to change the seed target to the LEGO's wording (all are natural German). That is ≤ 1,000 chars × 2 = **≤ 2,000 Azure**. The other way is to re-point the LEGO. These seeds overlap the never-played list.
- **C. Glosses wider than the target:** 她认识=kennt, 见到某人=jemanden, 如果我请你=dich bitten würde, 叫什么名字=heißt, 有=getan (should be 做到), 会=hätte, 政府=für die Stadtverwaltung (政府 is "government"; Stadtverwaltung is "city council", so suggest 市政府). That is 7 LEGOs, ≈ 250 Azure for glosses and intros.
- **D. One Chinese word against German inflections:** 43 zut_lego groups (说 = sprechen/sagen/spricht; 能 = können/könntest/konnte; 必须 = muss/müssen/musstest/musste…). There are also 60 LEGOs flagged not-new that were never taught new (macht, war, dein, hätte…). For a Chinese known side, inflection is unavoidable. Kai rules on one of two options: (i) accept it as forms of one taught verb, or (ii) mark the debut forms new. Real ZUT among them: 以前 = früher/bevor, 东西 = etwas/Ding, 看 = geschaut/sehen, 花时间 = sich Zeit nehmen/verbringen. Cost 0 for flags.
- **E. 说 + object as sprechen:** 7 rows ("ich will etwas sprechen", "sie will heute nichts sprechen"; S0004L01B01/B03/U01, S0012L01U03, S0012L02U05, S0035L02B01/U01). The correct verb is *sagen*, but sagen is first taught at seed 57. Either delete the rows (0) or rewrite them after seed 57 only.
- **F. Seed 120:** 有趣的是你喜欢坐车去 / *mit dem Bus fährst*, but the LEGO is 汽车 = Auto. Pick Bus (known → 坐公交车) or Auto (target). Either is ≤ 110 Azure.
- **G. 10 released seeds with no rows:** 67, 93, 141, 228, 259, 265, 269, 282, 290 and 291. They have 13 LEGOs and no phrases, so learners never get them. Build them (cost per row as above) or leave them as they are.
- **H. Untaught words:** S0281L02U06 *bitte warte während ich austrinke* (3 untaught; delete). Also weißt (S0055L01U05, S0202L02U04), fange (S0073L01U09), öfter / ab (S0277L01U02/U04). Delete costs 0 or leave them.

## 7. No fix (artefacts)
- **qmark_mismatch (6):** the known has 吗 or is a question without "？". The real ones are already in item 3.
- **component_not_in_lego (25):** gapped components ("so … wie möglich", "was … ist") and a component's base form inside an inflected LEGO.
- **lego_syll_7_8 (32):** Chinese-known phrases are short; the German is long but natural.
- **zut_use (21):** inflection or wording variants. The real ones are in D.
- **gapped_lego (6):** these are intended.

## Gaps
1. Phrase target voices are not in `snap`, which has seed clips and phrase known clips only. Target chars assume Katja + Conrad (Azure), as on the seeds.
2. The nightly copy is from 04:11Z on 15 Dec. Any live edits made since then are not seen.
3. I read the families and samples by hand. I did not read all 5,965 rows. German and Chinese naturalness was judged by the planner; this is not a native-speaker review.
4. Draft seeds 301-668 were not reviewed.
5. Kai call A's cost is an estimate (rows × average length). Nothing was dry-run.
