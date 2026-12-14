# Irish draft (gle_v2): Kai's 17 Nov rulings on Eoghan's rows, re-checked on today's course (14 Dec)

**In short: nothing is left to apply.** Every row Kai ruled on 17 Nov was applied on 17 Nov, on Kai's 12:19Z yes
(cs #410·AI, events a00f9b68 main pass, 44aae3e8 seed 166/300 swap, 90cb60c7 knock-on fixes, plus tile recomputes).
I read today's course (one Popty `GET /api/production/gle_v2_for_eng/seeds`) and compared it with the state each op of
those three events left behind. The course has not moved away from it.

| Check against today's course | Result |
|---|---|
| Main pass a00f9b68, 1,023 ops | 1,023 as applied (1 phrase, S0142L07B03, was changed again on purpose by 90cb60c7 to *an-bhuíoch as do chabhair*) |
| Seed 166/300 swap 44aae3e8, 35 ops | 35 as applied: 166 = "she doesn't want to seem unfriendly"; 300 = "I don't have a very unusual name / Níl ainm an-neamhghnách orm" in its 3 steps |
| Fixes 90cb60c7, 15 ops | 15 as applied |
| Deleted rows that have come back | 0 |
| Edits to the course since 17 Nov | 1 event (a052c4dc, 18 Nov): seed 108 "we didn't expect to wake up in the middle of the night", 12 rows. **Seed 108 was not one of Kai's rulings** and its event touched no ruled row. |
| Audio | No clip exists anywhere in gle_v2 (0 seeds, 0 LEGOs). Any apply needs no re-render. For whenever the course is voiced, the rows these passes wrote hold about 45k target and 39k known characters (765 distinct texts); I didn't run a render dry run. |

## Per ruled row: today's state and the call for Kai

"Applied, unchanged" means the live text is exactly what the apply wrote. Each Y/N asks Kai whether the row stays as it is now.

| Seed(s) | Kai's ruling (17 Nov) | Today | Y/N for Kai |
|---|---|---|---|
| 7 | keep *mo dhícheall*, English "do my best" | applied, unchanged | keep as is? Y/N |
| 36 | *briseadh isteach ar*, keep *Ní mian linn* | applied, unchanged | Y/N |
| 38 | *thart ar sheachtain* | applied, unchanged (65's *gach seachtain* fixed after) | Y/N |
| 61 | *ach* as its own piece | applied; S0061L07 "but / ach" is a not-new piece with 0 own phrases, so *ach* was already taught earlier | Y/N |
| 69 | *um thráthnóna ar fad*, built up | applied, unchanged | Y/N |
| 77 | *Cuireann sé ionadh orm*, English "It surprises me…" | applied, unchanged | Y/N |
| 102 | *nach mar sin atá sé*, keep *tá muid* | applied, unchanged | Y/N |
| 142 | all of his line | applied with the report's fallback: cue "that's very kind of you" (because *tá tú X* = "you are X" from 72) | Y/N |
| 147 | *B'an-chineálta… thug sí faoi deara*, keep *neirbhíseach* | applied, unchanged | Y/N |
| 148 | *Ní rófhoighneach a bhí sé liom* | applied; 6 later "very patient" phrases dropped (no piece left to carry them) | Y/N |
| 159 | "that isn't what / Ní hé sin an rud" | applied, unchanged | Y/N |
| 166 (→300) | his *orm* line, 3 steps, moved after 260/294 | applied by swapping it with slot 300. The seed-move had no op of its own, and this swap got round that, so **nothing is blocked** | Y/N |
| 178 | *an t-am agam*, keep *cé go*, *gur mhian liom* | applied, unchanged | Y/N |
| 228 | *tosú ar labhairt a chleachtadh* | applied; 242, 252, 294 follow | Y/N |
| 70, 238, 269, 303, 386, 407, 42, 46, 168 | keep ours | as before (nothing to apply) | Y/N |
| 82 | "I'm not going to wait for you. Why?" | applied, unchanged | Y/N |
| 272, 280 | his Irish, plain yes/no English (final echo rule) | applied; 280 in your no-gap pieces | Y/N |
| 408, 614 | family = *teaghlach* | no change was needed (407 is *nár chóir*, so *Ba chóir* stays) | Y/N |
| 492 | his line, *ina háit* | applied with *ina háit*. This was the least certain spelling; Eoghan wrote *ina áit* | **Eoghan vs our reading: Kai to pick**, háit Y/N |
| 129 | *ag éirí chomh maith sin leat* | **kept ours** under the #398 report's item 4: *ag déanamh go maith* stays at 72/114/117 | taking his still means moving those three seeds and about 60 phrases. Keep ours? Y/N |
| 25, 98, 111, 127, 160, 184, 195, 221, 235, 291, 327/328, 381, 416, 432, 447, 465, 611 | as ruled | applied, unchanged (111: lines 112-127 moved to *athraítear*; 195: 35 *an t-airgead* phrases dropped) | Y/N each |
| 304-601 sentences (24) | his line, course forms kept | applied, seed text only; nothing has been split yet | Y/N |
| 624 | Tá → Is mian | no change needed (623 asks *an bhfuil… uait?*) | Y/N |

## Open bits (not settled by any apply)
1. **Census clashes.** "need": 353/354/355/521 keep "needed to" = *ba ghá* (#398 item 7). "I'm afraid" (183) and "to know" (45) are built as ruled.
   The #410 whole-course check leaves 2 echo pairs with one English and two Irish answers (96 *Níl* / 280 *Ní raibh*; 97 *Tá* / 272 *Ba mhaith*). The echo rule allows these.
2. **Echo-rule revisit.** Kai's final 11:25Z rule is applied: plain yes/no in the English, and 15 intro lines carry the question. Those lines are stored as HARD marks, because the soft-mark column is still not in the database (`20261111_human_authored_presentations_soft_guard.sql`, not applied). 308/309 answer no question in the course.
3. **Eoghan: *ar fad* vs *uile*.** Today the course uses *ar fad* in 121 rows and *uile* / *go léir* in 0.
   **GAP:** the brief's file of Kai's Dec ruling (`.cs-colleague-memory/kai/eoghan-ar-fad-uile-dec.md`) does not exist on this machine. I could not read what Eoghan said or what Kai ruled, so I list this unplanned. Kai to re-send the ruling.
4. **Left by #410, still open today:** 131 "too many ideas" needs one line or a reorder; S0100L06U02 does not contain its piece; there are 12 gapped frames from before 12 Nov (9, 13, 73, 109, 122, 133, 153, 217, 260, 273, 277, 296), which go against the no-gapped-LEGO rule; 555 crude untaught-word hits were never hand-read. The small-word recheck found only *duit* (225) passes; it has not been split out.
