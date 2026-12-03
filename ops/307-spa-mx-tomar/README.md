# cs #307·AO — spa_mx_for_eng card 4 (#301·AO d/4555de7f): tomar taught at seed 116 (Kai YES 3 Dec 10:12Z, conditional)

Gate: live S0116 target = "esta no es la mejor decisión que podría tomar" → condition met.
1. `build_ops.py <GET /seeds dump>` → `plan.json` + `batch.json` (54 ops, each with `expect`); `taught.py` vets reword targets
   (P2: words of earlier LEGOs, same seed earlier siblings only). Pre-check 0 drift. `dry.json` = dry run.
2. `edit.sh apply` → **event 4b9cabfd-fdd4-4280-8f2d-6fc9f9f3ab3c** (undo on Popty 2026-12-03T10-23-11-420Z-4b9cabfd…json):
   S0116L02 grown to I could make | podría tomar (M), 27 deletes, 17 rewords, 8 position shifts, 1 insert (S0116L02B04).
3. `render.py dry|real` → 53 asks, 1,594 chars, 49 rendered + 3 library, intro 7e4c7e49 bound (event f2fcb1ea).
   Held: known "I think it's going to happen" (S0094L03B05) — EXISTS_IN_LANGUAGE (only take: Azure Mia, ron_for_eng).
4. `link.sh apply` (links-batch.json) → **event 4ed2b103-fdb0-4af3-ba26-32f8dd4034b2**, 52 links.
5. `readback.py` → readback.json: 18 rows as planned, 0 deleted rows present, 0 pre-116 tomar rows, 1 silent (the hold).
Table d/8d284649; listening page d/3ad4a465 (UNHEARD). `gate.cjs` = writer cap test (copied from #200).

## Round 2 — Kai 3 Dec 10:14Z (earliest seed first) + 10:20Z (prefer new sentences over deletion)
- 10:14Z rule: tomar is in seed sentences 116, 217, 450 and 630 only, so seed 116 IS the earliest; nothing moves.
- 10:20Z rule: `variety.py <pre-apply dump> <current dump>` → variety-plan.json / variety-batch.json: the 27 rows deleted by 4b9cabfd come back
  in their own ids/positions as new sentences (taught words only, LEGO contained, no basket duplicate). `variety.sh apply` → **event 6a09f351**.
- `SLOTS=variety-slots.json render.py variety-real` (dry run stopped at 47/81 by Popty's BULK_DRY_RUN_ON_LIVE quota) → 2,284 chars, 73 rendered + 5 library,
  3 known held EXISTS_IN_LANGUAGE (S0095L03U01, S0095L03U07, S0095L04U12). `variety-link.sh apply` → **event e8ec08c7**, 78 links.
- readback2.json: 45 rows as planned, 0 wrong, 3 silent (the holds), 0 pre-116 tomar. S0094L03B05 known (held in round 1) is now filled — not by this job.
- Table d/fd16e173 (rounds 1+2); listening round 2 d/ff5d800f (UNHEARD), round 1 d/3ad4a465 (UNHEARD).
