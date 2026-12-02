# Pod 1 231 switch: 28 courses, verdicts after the split-audio and xAI fixes (cs #443, 1 Dec)

**Headline: 0 of 28 pass the switchover now. 2 pass once the committed split repair is applied: pol_for_eng and tha_for_eng, at 0 audio characters. If they also move onto the shared English set, that adds 1,156 English characters for the 5 naming lines. Planned new audio for all 28 is ≈43,925 characters, two voices only. That is 33,883 non-English plus 10,042 English naming lines, with the shared Spanish set counted once. #435 had 53,515 raw. The drop is pol, tha and zho_for_jpn keeping their existing xAI clips.** Nothing was applied, rendered or linked. 0 characters spent.

How this was read:
- **Verdicts:** live. Popty's own switchover dry run (`POST /api/admin/pods/:course/switchover`, no `apply`), run on all 28 at 1 Dec ~19:00Z. Popty was serving main b7f184cbd by then (its deploy tick restarted it). The blocker text now names the repair tool that uses the switchover's own detector.
- **Costs:** from the two-voice planner (`tools/pods/pod-cast-planner.cjs`, fixed in b7f184cbd), run on the nightly QA copy. **Planned on the 03:30Z copy (built 03:40Z).** It predates tonight's writes (#382's 50 line fixes and its split-row nulling, #383's eng_for_spa writes), and no fresher copy exists. Every cast payload was also posted to Popty's live edit-batch door as a dry run: all 28 came back `ok`, with no stale fingerprint.

## What was wrong, in one line each

- **Split audio:** the switchover was right; the repair tool its blocker named was wrong. `repair-split-array-inheritance.cjs` judges a slot by a text test, which passes a slot that is byte-identical to the old pod-1 slot even though the row's text has changed. The switchover refuses exactly those slots. So that tool reported 0 to repair while the switchover refused 37. The blocker now names `repair-residual-inherited-split-slots.cjs --pod=<course>:unrecorded`, which uses the same `findInheritedSplitAudio()` and can now run on a staged pod.
- **xAI:** the planner skipped every voice pair where both voices were xAI. Any pod already cast on two xAI voices was therefore forced to re-voice one character's lines, even though every line already existed (pol, tha, zho_for_jpn). The pair is a candidate again. An xAI voice is still priced as impossible for any group that is missing a line, so nothing new is ever rendered in xAI.
- **English naming lines on pol/tha (584 / 572):** a planner cost, **not a switchover blocker**. The staged rows already carry an English clip on every line ("0 without known audio"). The 5 lines (scenes 6.9, 10.8, 10.9, 22.1, 22.6) only cost because the plan moves English onto the one shared English set (Charlotte / Tom-006), and those 5 lines are not in it yet.

## Per course

"New chars" = the planner's render count on the copy. "After split repair" assumes the committed plan (`ops/382-pod1-prep/split-repair-plan-2026-12-01-cs443.json`) has been applied and nothing else.

| course | passes now | passes after split repair | new chars, non-English | English chars | what still blocks (live) |
|---|---|---|---|---|---|
| pol_for_eng | N | **Y** | 0 | 584 (optional) | 1 split slot only |
| tha_for_eng | N | **Y** | 0 | 572 (optional) | 1 split slot only |
| bul_for_eng | N | N | 52 | 602 | 1 line no audio · 3 split slots |
| cat_for_eng | N | N | 65* | 590 | 8 lines no audio · 5 split slots · not bound to Catalan pod text |
| dan_for_eng | N | N | 6,098 | 584 | 1 line no audio · 4 split slots |
| ell_for_eng | N | N | 83 | 578 | 3 no audio · 1 split slot |
| est_for_eng | N | N | 319 | 596 | 4 no audio · 1 split slot |
| fas_for_eng | N | N | 173 | 590 | 6 no audio · 1 split slot |
| heb_for_eng | N | N | 83 | 584 | 2 no audio · 2 split slots |
| hye_for_eng | N | N | 169 | 596 | 3 no audio · 2 split slots |
| lav_for_eng | N | N | 61 | 590 | 2 no audio · 1 split slot |
| lit_for_eng | N | N | 112 | 608 | 3 no audio · 6 split slots |
| nep_for_eng | N | N | 435 | 584 | 12 no audio · 1 split slot |
| nor_for_eng | N | N | 53 | 602 | 1 no audio · 3 split slots |
| swa_for_eng | N | N | 401 | 590 | 10 no audio · 2 split slots |
| tur_for_eng | N | N | 6,280 | 590 | 5 no audio · 1 split slot |
| ukr_for_eng | N | N | 213 | 602 | 5 no audio · 2 split slots |
| cat_for_spa | N | N | 247 Catalan + 1,412 Spanish‡ | – | 3 drafts held · no audio 231/231 · uncast · 1 duplicate text |
| eus_for_spa | N | N | 0 Basque + 1,412 Spanish‡ | – | no audio 231/231 · uncast · 2 lines off Basque pod text |
| spa_for_jpn | N | N | 815 Spanish‡ · 0 Japanese | – | no audio 231/231 · uncast · 2 lines off Spanish pod text |
| zho_for_jpn | N | N | **0** (was 980) | – | no audio 231/231 · uncast · 2 lines off Chinese pod text |
| eng_for_ara | N | N | 622 Arabic | 0 | no audio 231/231 · uncast · 2 English lines off canon |
| eng_for_hin | N | N | 10,072 Hindi | 0 | no audio 231/231 · uncast · 2 English lines off canon |
| eng_for_ita | N | N | 784 Italian | 0 | 6 no Italian audio · uncast · 2 English lines off canon |
| eng_for_kor | N | N | 2,135 Korean | 0 | no audio 231/231 · uncast · 2 English lines off canon |
| eng_for_por | N | N | 552 Portuguese | 0 | 20 no Portuguese audio · uncast · 2 English lines off canon |
| eng_for_spa | N | N | 815 Spanish‡ | 0 | 2 English lines off canon · 1 duplicate text |
| eng_for_zho | N | N | 2,865 Chinese | 0 | no audio 231/231 · uncast · 2 English lines off canon |

**Totals:** 46,370 raw. With the shared Spanish set counted once (−2,445): **≈43,925**, of which 10,042 is English naming lines and 33,883 non-English.

- ‡ The shared Spanish set is 815 characters, paid once (18 lines, scenes 8, 9, 16, 17, 21). The cast is the same sex on both sides, as in the live courses (Bar Customer 2 and Diner 2 are women, the Bartender and Waiter men). cat/eus_for_spa's 1,412 = 815 shared + 597 Spanish naming lines.
- \* cat_for_eng: live has 8 lines with no audio, but the copy plan prices only 2 (the copy predates #382's 8 Catalan fixes). Allow about 6 more lines.
- "Passes now" counts the cast gate as it stands. The cast payloads were dry-run only, and pol/tha already pass the cast gate on their current cast.

## The split repair (committed, not applied)

`ops/382-pod1-prep/split-repair-plan-2026-12-01-cs443.json` plans 36 of the 37 live slots. All 36 are **null**, falling back to the whole-turn clip, which was verified on 231/231 rows of every pod. No old-pod clip passed the re-point checks for any of these slots, so none is re-pointed, and no old-pod audio is accepted under new text. lit_for_eng's 6th slot is not named by the switchover (it prints 5 examples); the tool finds it at apply. Apply, per pod, when Kai says yes: `node tools/pods/repair-residual-inherited-split-slots.cjs --pod=<course>:unrecorded --apply`. It re-plans from the database it runs against and drift-checks every write.

## Gaps

- Costs and the split plan were read on the 03:30Z copy, before tonight's writes. Verdicts are live.
- No split repair was applied, so "passes after split repair" is a prediction. It is backed by pol's and tha's live refusals listing nothing else.
