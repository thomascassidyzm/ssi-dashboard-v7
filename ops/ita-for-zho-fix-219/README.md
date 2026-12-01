# ops/ita-for-zho-fix-219 — cs #219 apply of plan d/6089c312 (ita_for_zho)

- `plan-d6089c312.txt` — the plan doc's text (source of the F1b/F1c/F1d/F2 row lists).
- `build_ops.py <live.json> [audio-map.json]` — plan + a live /seeds dump → `precheck.json`, `clips-needed.json`, `f<N>-ops.json` (+ `.resolved.json` with clip ids). `HOLD_S0180L01=0` releases the held S0180L01 re-cut.
- `dryrun.jsonl`, `renders.jsonl` — every answer from POST /api/audio/render (963 chars spent). `make_amap.py` → `audio-map.json`.
- `apply.py <N> [--apply]` — pushes a family through /edit-batch (Kai key), one LEGO's ops per chunk, inserts first (debut guard), load gate 12. `FROM_OP`/`SKIP_CHUNKS` resume.
- `undo/` — the door's answers with `undo_ops` per applied chunk (`*.refused.json` = refused, nothing applied; `f1-01.server-undo.json` = Popty's own copy, the client answer was cut).
- `verify.py <live.json>` → `verify-after.json` — live vs ops, silent slots, 我想 ZUT census.
- `run-apply.log` — the runs.
