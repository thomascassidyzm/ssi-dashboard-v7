# cs #302·AO — spa_for_jpn silent-slot fill, APPLY of plan cs #298·AO (Kai YES 3 Dec 09:56Z)

Plan: `plan-298.md` (copy of 5d43776eb:ops/298-spa-jpn-quiero/plan.md; published d/7c9b06fb). Sections 5, 6 and 8 applied as written.
Seeds 1-8 and S0001L01 quiero were not touched.

1. Pre-check (`precheck.py <dump>` → `slots.json`, `precheck.json`): 52/52 plan slots matched the live text and were still empty, so 0 drift.
   The section-6 table has 42 RENDER rows totalling 825 chars. The plan prose says "43"; the table is the truth.
2. Text first (`batch-text.json` → `/api/production/spa_for_jpn/edit-batch`, Kai key, agent kai-302-ao): 3 LEGO + 3 row
   known-text fixes and the delete of S0267L02B01. **Event 7e499ef7-9c5d-4edf-9e41-ea1706eb5888.** Read back live. Undo ops: `undo/text.apply.json`.
3. Links, 0 chars (`link-plan.json`, fill-only link-clip, which itself checks text and cast voice): **event 89a871e5-59b5-4641-a74e-36bc3a38939b**, 9 linked.
4. Renders (`render.sh dry|real`, `tools/audio/render.cjs` unchanged, `--job "#302·AO"`): 42 rendered, **825 chars**, 0 refused.
   The voices were named from `GET /api/courses/spa_for_jpn/voice-config/resolved`: known Yuzuki cartesia_cb21b4af, target1 Maite
   cartesia_b738fa95, target2 Thiago cartesia_21c2f7ab. Targets carried `--known`, and LEGO slots carried `--lego`. The audio ids are in `renders-real.jsonl`.
   They were linked fill-only as **event 6625cdf9-b4f7-4074-9b85-4a2f207f4473** (42 linked; `undo/link-renders.real.json`).
5. Verify (`verify.py <dump>`): 51/51 slots are on their new audio ids. Silent read (`silent.py`): before, 41 items / 67 slots
   (32 non-component items / 58 slots); after, 11 / 13. That leaves the 2 holds plus 9 component rows missing their known clip, which were outside the plan.
6. Listening page: https://watson.saysomethingin.app/k/BMI-sMKFbC2cxY2LCvYqnS/d/16c3d043 (51 clips). It is UNHEARD.

Held: S0065L02 (mis-built against seed 65, which needs its own rework) and S0291L01 (duplicates espero at S0149L02; not rendered).
Still open and outside this apply: S0267L02U04 父 → お父さん (a re-record), the missing opening ¿ in seed 267, the 8 debut LEGOs that have no intro clip, and the 9 silent
component known slots. Undo for a link: the same link with audioId null.
