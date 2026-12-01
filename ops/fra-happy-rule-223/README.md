# fra_for_eng happy rule (cs #223, Kai 1 Dec 2026)

Kai's ruling: "happy with/to/that/about" = content*, bare joyful "happy" = heureux*. Every file here is regenerable from the live API except the undo files.

- `inventory-rows.json` — every phrase row (165) whose English has happy/happier or whose French has content*/heureu*, read live through `GET /api/production/fra_for_eng/lego/:id/basket` at 13:2xZ 1 Dec.
- `plan.json` — the per-row decision (LEGO re-gloss, intro text, phrase recut, delete, gender fix, held) with a reason each.
- `mkops.cjs` — plan.json + the live basket reads -> `ops.json` (edit-batch ops, each with an `expect` pre-check).
- `render.py` — every clip the plan needs through `POST /api/audio/render` (`dry` or `live`); `render-dry.json` / `render-live.json` are its answers.
- `dry-run.json`, `apply.json`, `undo.json` — the edit-batch answers; `undo.json` is the door's undo (post it back to revert). NOT regenerable.
- `links.json` — the audio.link ops that re-attach clips after the text edits; `readback.json` the rows read back after.
- `apply-1.json` (event 4565270b) / `apply-2.json` (event 7bbc479f) and `undo-1.json` / `undo-2.json` — what landed and how to revert it. `rerecord-656.json` is the S0656L01U16 female re-record (event 01be68b6).
- `readback.py` -> `readback.json`: every touched row read back through Popty; 0 bad, 0 silent.
- `listen_spec.py` / `listen-spec.json`: the listening page (d/1641245e, UNHEARD). `change-table.md`: the per-row table, published as d/7df2c809.
