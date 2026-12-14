# Re-plan of the 18 Nov paid-course cleanup (cs #509, read-only, 14 Dec)

**What this is.** A new look at the combined fix list from 18 Nov (items 1–20 and D1–D3). Those jobs were cancelled during the DB-load incident (#696/#699/#701/#717). For each item, this note checks what has happened since. **Nothing was applied and no audio was made.**

**What it was checked against:**
- The nightly copy `ssi_copy_20261214t033000z`, recounted with the committed tool `ops/paid-cleanup-717/tools/recount.cjs`. The per-course JSON files sit beside this note.
- The 19 Nov recount (`ops/paid-cleanup-717/recount/`).
- The run ledgers committed on main.
- The published status pages d/1f59d251 (23 Nov) and d/56cfb1d5 (14 Dec).

**What the columns mean:**
- **Rows now:** counted on today's copy where the tool can count the item. Otherwise it is the last number in a ledger.
- **Chars:** audio characters that would need re-voicing. These come from earlier priced plans where one exists. "not priced" means nobody has priced it and I did not estimate it.

## The main finding

The 301–668 builds changed the residues. On today's copy, most of what is still flagged sits in **seeds 301 and up**. That is new content built after 18 Nov, not rows left over from the 18 Nov list.

- **Item 12:** 14,258 flagged on 19 Nov, 10,166 now. Of those, 6,000+ are in seeds 301 and up. In jpn_for_eng (177) and kor_for_eng (152) the flags are new since 19 Nov.
- **Item 18 (same basket):** 3,775 → 141. It is effectively done.

**Re-running the 18 Nov changesets as they were written would be wrong.** Every item that is still needed must be planned again against today's rows.

## Per item

| # | Item | Status | Rows now | Chars | Question for Kai (Y/N) |
|---|---|---|---|---|---|
| 1 | Silent slots | **Done.** Fixed 18 Nov by #694/#704/#712/#705. pan/guj fixed 24 Nov by #868 (27,362 chars, read back 25 Nov). | 69 held as EXISTS_IN_LANGUAGE, plus 15 ara_eg/lb slots needing a different voice | ≈2k (not priced) | Voice the 15 ara other-voice slots and close the 69 held ones as a ruling? |
| 2 | zho last time | **Done 18 Nov** (evidence d9b6ac2b). | 0 | 0 | Close it? |
| 3 | Prompt ≠ answer | **Done.** Fixed 18 Nov. jpn D2 seeds 74–300 done 24 Nov (968 of 1,048 rows, 16,330 chars). **26 jpn seeds (225, 232–299) were held for audio, and I found no evidence the rerun ever ran.** Also held: kor 17 and jpn ≈127 at the gate. | ≈80 jpn + 17 kor + ≈127 jpn | not priced | Re-plan the 26 held jpn seeds against today's rows? |
| 4 | Filler | **Done.** Finished by #358; audio done 27 Nov (17,068 slots). 43 por_br slots are deliberately silent, with reasons. | 10 eng_for_mar rows, held on seed 108 | ~0.3k | Fold the 10 mar rows into the C0108 leftovers? |
| 5 | Broken English | **Done.** Text 18 Nov; audio 24 Nov (250 of 250 slots, 8,484 chars). Seed 108 was handled as C0108 hope→expect (22–23 Nov). Its leftovers are ell/eus/yor, which are not paid courses. | 0 paid | 0 | Close it? |
| 6 | Wrong target form | **Done.** 13 courses 18 Nov; kor_for_tam 25 Nov (315 of 315 read back). **I can't tell whether kor_for_hin's 28 changes were applied.** | ≤28 | not priced | Check kor_for_hin's 28 changes on the copy, then apply whatever is still wrong? |
| 7 | Sister | **Done** 18 Nov and 21 Nov (#840). | 2 spa_mx (GENDER_PREP, held) plus deu_at seed 383 | ~0.1k | Decide the 3 held rows by ear? |
| 8 | Female/male | **Done** 24–25 Nov (8A and 8B: 5,598 slots serving). Nobody has listened to them. 2 pan links never landed (S0155L04U04, S0343L01U01). S0029L01U03 is held as VOICE_MISMATCH. | 3 slots, plus ear pools of fra_ca 547 and spa_mx 57 | ~0.1k | Do an ear pass on the fra_ca/spa_mx pools before anything else? |
| 9 | Untaught | **Done** 19 Nov (1,187 changes, plus 555 thin deletes). The back-fill of 540 was done by #236. | ≈6 drift | 0 | Close it? |
| 10 | LEGO ≠ seed | **Still needed, and never planned.** Only zho_for_eng and zho_for_jpn have plans, and those fail the validator. #571 (7 Dec, "Heard / One thing / Parts add up") now does this check every night. | not counted (no committed counter for this item) | not priced | Let the nightly #571 LEGO check take item 10 over, rather than reviving the 18 Nov plan? |
| 11 | P17 | **In limbo.** The plans are on unmerged branches cs/784, cs/805 and cs/806, all written before 301–668. | 1,062 on 18 Nov; not recounted | not priced | Throw away the old plans and re-plan against today's copy? |
| 12 | Seed never said | **Done** 19–20 Nov (16,445 changes). The residue of 10,166 is mostly seeds 301 and up, plus new flags in jpn/kor_for_eng. **That part is moot because it is new content.** | ≈3–4k in seeds 1–300 | not priced | Treat the 301+ flags as a new-build issue and stop tracking them under item 12? |
| 13 | ZUT LEGO | **In limbo.** The plan is on cs/784, unmerged. | 102 on 18 Nov; not recounted | not priced | Re-plan on today's copy? |
| 14 | `?` on one side | **Done** through 26 Nov (1,045 + 90 + 90 changes). 1,634 remain, almost all in CJK courses and the same as on 19 Nov: eng_for_jpn 576, eng_for_zho 288, jpn_for_eng 209, zho_for_eng 96, spa_for_zho 94, ita_for_jpn 85. Those courses were never touched. | 1,634 | not priced (text only, unless the audio changes) | Decide the CJK question-mark rule first (full-width ？, or no question mark), then plan them? |
| 15 | Formal sir/madam | **Still needed.** 89 → 76. | 76 (ita 31, fra_ca 27, deu_at 11, deu 5, deu_ch 2) | ≈2–3k (not priced) | Plan and apply item 15 now? |
| 16 | NEW flag | **I can't tell.** #236's ledgers show 658 changes applied, yet the count is still 654 (it was 645 on 19 Nov). Either the flag is being set again, or the ledgers after 26 Nov never landed. | 654 | 0 (it is a flag) | Look at why the flag came back before planning anything? |
| 17 | Gapped | **In limbo.** The plan is on cs/784, unmerged. | 44 on 18 Nov; not recounted | not priced | Re-plan on today's copy? |
| 18 | Duplicate rows | **Effectively done.** | 141 in the same basket (jpn_for_eng 62, fra_for_eng 24); 2,528 across baskets, which is not a defect | 0 | Close it, and sweep the 141 on the next night run? |
| 19 | More than 8 syllables | **In limbo.** The only thing done is the ita exceptions in canon L3-X (2 Dec). | 467 on 18 Nov; not recounted | not priced | Re-plan using the canon exception rule? |
| 20 | Thin Indic | **Done 21 Nov** (#79: 3,439 rows, 10,317 slots). | 0 | 0 | Close it? |
| D1 | eng_for_sin rebuild | **Done** 1–2 Dec (#198, 262,312 chars). 2 deletes held (S0653L01B03, S0668L01B04). | 2 | 0 | Apply the 2 held deletes? |
| D2 | eng_for_jpn known read (plus kor/zho) | **Partly done.** jpn is done, apart from the 26 held seeds (see item 3). The small kor/zho reads were never commissioned. | not counted | not priced | Commission the kor/zho reads? |
| D3 | pan/guj/urd voice gender | **Done 19 Nov.** | 0 | 0 | Close it? |

## Gaps

- **Kai's memory files** (`~/.cs-colleague-memory/kai`) are not on this box, so I could not read them.
- **#236's ledgers after 26 Nov** are not in git, and its durable checkout is not on hetzner. Items 14, 16 and 18 between 26 and 28 Nov are inferred from the recount, not from ledgers.
- **Items 10, 11, 13, 17 and 19 were not recounted,** because there is no committed counter for them. I did not write one, under the hard rule against hand-written database code.
- **The live database was not read.** All counts come from the 14 Dec nightly copy.
