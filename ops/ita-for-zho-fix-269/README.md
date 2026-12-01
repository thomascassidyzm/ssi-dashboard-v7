# ops/ita-for-zho-fix-269 — cs #269, the four leftovers of #219 in ita_for_zho (1 Dec)

- `plan_items.py <live.json> <pres-dir>` → `items.json`: every render (intro text from the course template, presentation-author renderIntro).
- `render.py dry|real [parts] [lego:role,...]` → `dryrun.jsonl` / `renders.jsonl` (POST /api/audio/render). 834 chars spent.
- `s0180-ops.json` + `edit.py` → /edit-batch (Kai key). `undo/s0180-ops.apply.json` carries `undo_ops` (event 46d39e18).
- `link-p3.json`, `link-p4.json` → /link-clip replace+expectCurrent; answers in `undo/` (events 9bbebe73, c3e4ca63). Undo = the same link with audioId/expectCurrent swapped.
- `listening-spec.json` — the clips on listening page d/bf68559c (UNHEARD).
