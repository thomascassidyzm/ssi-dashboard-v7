# ara_eg_for_eng pass 2 (cs #751, plan d/39e905a4, Kai YES 9 Dec)

Built by `tools/course-optimization/ara-eg-pass2-751.cjs` from Popty's `GET /api/production/ara_eg_for_eng/seeds` (9 Dec 09:17Z).

- `a.changeset.jsonl`: F6 reorders. 74 LEGOs, 628 phrases moved in two steps (1000+pos, then pos). `a-precheck.json` lists the 5 not applied: 4 are no longer late live, and 1 (all set/جاهزة) has no live match.
- `cdeg.changeset.jsonl`: 95 ops. (c) 4 re-cuts plus dependants; (d) 8 new LEGOs at P10 floor, each new-row token checked against earlier LEGOs; (e) 9 bracket-free / sense glosses plus debut rows; (g) 3 deletes and 2 ROMAN_STALE rows. Dry run passed whole on 9 Dec. `cdeg-meta.json` holds the changed rows for audio.
- `night-run.sh`: run as `cs-long-ara-eg-p2-751`. It applies a, then cdeg, and writes `night.done`.
- `p16-collisions.md`: 13 collisions, nothing applied (published d/eeb2d0e0).
- F9 is_new flips are dropped (P25). Group b (sense intros) and audio are done by the follow-on job.
