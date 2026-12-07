# cs #360·AQ: kor_for_eng K1–K6 apply + K7 costing

- `plan` rows: `../plans-kai-7dec/kor_for_eng-plan.json` (from #327·AQ, e00830962). Kai YES 7 Dec 11:30Z.
- `build-batch.py` → `batch.json` (78 ops, expect on every op); `edit.sh batch.json dry|apply`; `batch-dry.json` = live pre-check, 0 drift (11:xxZ 7 Dec).
- `render.cjs dry|real [--only]` — one render per changed slot via tools/audio/render.cjs; `renders-dry.jsonl` (100 answered, then BULK_DRY_RUN_ON_LIVE). 8 slots EXISTS_IN_LANGUAGE need `--approval kai:2026-12-07:…`; add a ~2,050-char ceiling before `real`.
- `gate.cjs` + `writers.sh` — load gate + Kai writer cap (exit 0 when ≤2 other writers).
- K7 (read-only): `k7-plan.md` (published d/34a212f3), `k7-rows.tsv` (3,009 rows classified).

Status at hand-off: part 1 NOT applied (writer cap red: slk + ben builds + #359·AQ).
