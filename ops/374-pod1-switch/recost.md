# cs #374 — Pod 1 142→231 re-cost (QA copy, nightly 1 Dec 03:30)

Tool: `tools/pods/pod-scene-cast-cost.cjs` unchanged (origin/main 6199c7dc6), sources as #260·AN. Rule per course:
- the 5 xAI-only sides (dan/pol/tur/tha target, eng_for_hin known): default `--retire=xai` (whole recast, Kai 17:19Z);
- the other 23: `--retire=` (existing xAI clips stay). Where that left NEW lines in an xAI voice (eng_for_ara/ita/kor/por/zho, zho_for_jpn) the `--retire=xai` figure is used instead, because a new line may not be rendered in xAI: that is an upper bound (it also prices xAI groups with no new lines).

Columns: render lines · chars · Cartesia · Azure · voiced-ok kept · reusable (sibling/library, same voice) · reusable other voice · recast groups · recast chars · (retire-off chars / retire-xai chars).

| course | rule | lines | chars | cartesia | azure | kept | reuse | reuse-other | recast grp | recast chars | off / xai |
|---|---|---|---|---|---|---|---|---|---|---|---|
| bul_for_eng | retire off | 1 | 52 | 0 | 52 | 461 | 0 | 0 | 0 | 0 | 52 / 654 |
| cat_for_eng | retire off | 2 | 65 | 0 | 65 | 460 | 0 | 0 | 0 | 0 | 65 / 655 |
| cat_for_spa | retire off | 23 | 1,235 | 988 | 247 | 0 | 428 | 11 | 0 | 0 | 1,235 / 1,235 |
| dan_for_eng | xai retired (5 xAI sides) | 230 | 11,026 | 10,058 | 968 | 0 | 0 | 232 | 55 | 9,568 | 34 / 11,026 |
| ell_for_eng | retire off | 3 | 83 | 0 | 83 | 459 | 0 | 0 | 0 | 0 | 83 / 661 |
| eng_for_ara | xai retired (new lines fall in an xAI group) | 6 | 677 | 55 | 622 | 0 | 452 | 4 | 0 | 0 | 640 / 677 |
| eng_for_hin | xai retired (5 xAI sides) | 223 | 10,596 | 10,596 | 0 | 0 | 232 | 7 | 53 | 9,062 | 726 / 10,596 |
| eng_for_ita | xai retired (new lines fall in an xAI group) | 13 | 1,016 | 1,016 | 0 | 446 | 3 | 0 | 0 | 0 | 1,100 / 1,016 |
| eng_for_kor | xai retired (new lines fall in an xAI group) | 79 | 2,045 | 1,938 | 107 | 0 | 381 | 2 | 30 | 1,493 | 296 / 2,045 |
| eng_for_por | xai retired (new lines fall in an xAI group) | 25 | 1,466 | 1,417 | 49 | 403 | 5 | 29 | 0 | 0 | 1,642 / 1,466 |
| eng_for_spa | retire off | 0 | 0 | 0 | 0 | 462 | 0 | 0 | 0 | 0 | 0 / 0 |
| eng_for_zho | xai retired (new lines fall in an xAI group) | 209 | 3,117 | 3,117 | 0 | 0 | 233 | 20 | 42 | 2,404 | 194 / 3,117 |
| est_for_eng | retire off | 4 | 319 | 0 | 319 | 458 | 0 | 0 | 0 | 0 | 319 / 915 |
| eus_for_spa | retire off | 5 | 597 | 597 | 0 | 0 | 456 | 1 | 0 | 0 | 597 / 597 |
| fas_for_eng | retire off | 6 | 173 | 0 | 173 | 456 | 0 | 0 | 0 | 0 | 173 / 763 |
| heb_for_eng | retire off | 2 | 83 | 0 | 83 | 460 | 0 | 0 | 0 | 0 | 83 / 667 |
| hye_for_eng | retire off | 3 | 169 | 0 | 169 | 459 | 0 | 0 | 0 | 0 | 169 / 765 |
| lav_for_eng | retire off | 2 | 61 | 0 | 61 | 460 | 0 | 0 | 0 | 0 | 61 / 651 |
| lit_for_eng | retire off | 3 | 112 | 0 | 112 | 459 | 0 | 0 | 0 | 0 | 112 / 720 |
| nep_for_eng | retire off | 12 | 435 | 0 | 435 | 450 | 0 | 0 | 0 | 0 | 435 / 1,019 |
| nor_for_eng | retire off | 1 | 53 | 0 | 53 | 461 | 0 | 0 | 0 | 0 | 53 / 655 |
| pol_for_eng | xai retired (5 xAI sides) | 230 | 11,191 | 11,097 | 94 | 0 | 0 | 232 | 55 | 9,729 | 0 / 11,191 |
| spa_for_jpn | retire off | 5 | 310 | 0 | 310 | 0 | 453 | 4 | 0 | 0 | 310 / 310 |
| swa_for_eng | retire off | 10 | 401 | 0 | 401 | 452 | 0 | 0 | 0 | 0 | 401 / 991 |
| tha_for_eng | xai retired (5 xAI sides) | 228 | 9,407 | 8,515 | 892 | 80 | 0 | 154 | 55 | 8,218 | 0 / 9,407 |
| tur_for_eng | xai retired (5 xAI sides) | 231 | 11,030 | 10,935 | 95 | 0 | 0 | 231 | 55 | 9,461 | 235 / 11,030 |
| ukr_for_eng | retire off | 5 | 213 | 0 | 213 | 457 | 0 | 0 | 0 | 0 | 213 / 815 |
| zho_for_jpn | xai retired (new lines fall in an xAI group) | 214 | 3,417 | 3,117 | 300 | 0 | 224 | 24 | 42 | 2,404 | 307 / 3,417 |
| **all 28** | | | **69,349** | 63,446 | 5,903 | | | | | | |

Total 69,349 ≤ 80,000: no cut list. Counted once per language, the Chinese the zho_for_jpn target and the eng_for_zho known side share (~2,400 recast chars) is paid once, so the real spend is lower still. The render route is library-first, so the true spend can only fall.

Per-course JSON: `~/ssi-evidence/ssi-dashboard-v7/docs/pods/pod1-scene-cast-cost-2026-12-01/` (retire off) and `…-retire-xai-2026-12-01/` (#260·AN).
