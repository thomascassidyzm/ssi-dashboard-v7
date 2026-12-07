# cs #360·AQ: kor_for_eng K1–K6 apply + K7 costing

- `plan` rows: `../plans-kai-7dec/kor_for_eng-plan.json` (from #327·AQ, e00830962). Kai YES 7 Dec 11:30Z.
- `build-batch.py` → `batch.json` (78 ops, expect on every op); `edit.sh batch.json dry|apply`; `batch-dry.json` = live pre-check, 0 drift (11:xxZ 7 Dec).
- `render.cjs dry|real [--only]` — one render per changed slot via tools/audio/render.cjs; `renders-dry.jsonl` (100 answered, then BULK_DRY_RUN_ON_LIVE). 8 slots EXISTS_IN_LANGUAGE need `--approval kai:2026-12-07:…`; add a ~2,050-char ceiling before `real`.
- `gate.cjs` + `writers.sh` — load gate + Kai writer cap (exit 0 when ≤2 other writers).
- K7 (read-only): `k7-plan.md` (published d/34a212f3), `k7-rows.tsv` (3,009 rows classified).

Status at hand-off: part 1 NOT applied (writer cap red: slk + ben builds + #359·AQ).

## cs #377 — APPLIED 7 Dec ~12:12Z
- Renders (`render.cjs real`, `renders-real.jsonl`): 185 slots → 110 new Cartesia renders **1,529 chars** + 62 library clips; 13 slots
  EXISTS_IN_LANGUAGE beyond the 8 granted ones (the dry run stopped at 100) → their 6 rows HELD (`held.json`):
  S0657L02B03, S0657L03B02, S0658L02B02, S0667L02U01, S0654L02U05, S0654L03U05. 78 of the chars are known clips rendered for
  held rows (S0667L02U01, S0654L02U05, S0654L03U05) and left unlinked.
- `build-apply.py` → `apply.json` (72 text ops + 167 audio.link), `split-apply.py` → apply-1/2/3 (door cap 100 ops). Dry 0 drift;
  applied events **dce2226d**, **8a078624**, **3524cd99** (undo files in Popty's undo dir).
- `readback-listen.cjs`: 84/84 rows as planned (56 changed, 16 deleted, 6 kept, 6 held as-was), 0 silent slots on changed rows.
  Listen page (164 distinct clips, UNHEARD): `listen-page.url`.
