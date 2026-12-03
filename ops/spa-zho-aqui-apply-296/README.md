# ops/spa-zho-aqui-apply-296 — cs #300, APPLY of #193's stray-aquí plan to spa_for_zho (Kai "Y", 3 Dec 09:44Z)

The plan is `../spa-zho-aqui-193/aqui-rows-plan.json` (+ the LEGO section of `aqui-fix-plan.md`). The 4 来/来了 rows are HELD by ruling.

Order (rows first, then audio — record-after-rows, cs #56/#199):
1. `drift.py <plan> <live.json> drift.json` — every planned row vs a fresh `GET :3470/api/production/spa_for_zho/seeds`; DUP deletes
   also need their sibling live. 3 Dec ~09:50Z: 298 updates + 19 deletes + 2 LEGOs, **0 drift**; silent before: phrases 0, LEGOs 0.
2. `build_ops.py drift.json <live.json>` → `batches/b01..b13.json` (≤25 ops, each `expect`-guarded) + `lego.json` + `tiles.json`.
   Each re-worded row also gets its tiles (`decomposition`) with the dropped aquí removed — the door refreshes tiles only for LEGO
   edits. 6 rewordings + S0181L04U02 were re-aligned (LEGO tiles kept, other words ghost), listed in `tiles.json`.
3. `edit.py <batch> [--apply]` → `/api/admin/course-edit/spa_for_zho/edit-batch`, Kai key, agent `kai-300-spa-zho-aqui`. Answers
   with `undo_ops` in `undo/b*.apply.json`, `undo/lego.apply.json` (events a29c29aa … 20e7f95b, LEGO eddbd82b). The LEGO edit's tile
   refresh rewrote 64 tiles and flagged S0123L03C01, S0124L01C03 for a person.
4. `plan_renders.py <live-after.json>` → `items.json` (471: every emptied slot + 2 intros in the plan's wording, knownText on all).
5. `render.py dry|real` → `dryrun.jsonl` (route stops dry runs at 100/h: BULK_DRY_RUN_ON_LIVE) / `renders.jsonl`: 10,108 chars,
   386 rendered, 18 library, 65 EXISTS_IN_LANGUAGE (target slots of 33 rows), 2 VOICE_NOT_CAST (both intros; course config names
   Azure Xiaochen, zho is cast Cartesia — no intro voice chosen here).
6. `link.py dry|real` → `/link-clip`, fill-only, 100/request: 404 linked (events 290f83b8 b311e849 bb731d07 7b60818f 3b79f7ca).
   `undo/link-dry-attempt1/`: linking the other courses' Azure takes into the 65 refused slots was refused VOICE_MISMATCH, not forced.
Undo: post `undo_ops` from `undo/*.apply.json` back to the same door (reverse order); a link's undo is the same link with audioId null.
7. `deliver.py table <live> results.md` (d/b839e358, readers kai) and `deliver.py listen <dir> listening-spec.json` → clip-page
   (d/73b941c9, 386 clips, UNHEARD). Live read-back: 298/298 texts = plan, 19/19 deleted; silent after: phrases 33, LEGO intros 2.
