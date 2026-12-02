# ops/ita-for-eng-need-to-split — "I need to" = avere bisogno di, "I have to" = dovere (cs #498)

**APPLIED 2 Dec 2026 by cs #897 — see `apply-897/`** (368 rows live, 0 held, 11,720 English chars; `apply-897/results.tsv`, read-back `results.json`; `held*.jsonl` are transient holds — Popty restart drains and EXISTS_IN_LANGUAGE before Kai's approval — all resolved by the read-back). Originally: plan only. Kai said "Sure" to the split
(1 Dec ~19:46Z); he sees the person count before any apply.

- `change-list.json` / `change-list.tsv` — the 376 rows to change: id, row type, seed, LEGO, old English, new English,
  Italian (unchanged), what it touches, and the QA-copy known-audio id / phrase uuid. Read from the nightly QA copy
  `ssi_copy_20261201t033000z`, so the apply job must re-read live and carry `expect` values; rows with a
  `#455 band rewrite` note were rewritten after that copy (8 lose dovere and drop out; 9 must be re-derived).
- `readback-all-rows.tsv` — all 1,131 rows the net caught, with the hand decision (change / keep / out-of-scope).
- `decisions.cjs` — the hand read-back overrides and flags (canon R0.13).
- `tools/candidates.cjs` → `tools/propose.cjs` → `tools/report.cjs` — offline, read a dump file only. Regenerate with
  `tools/course-optimization/course-dump-readonly-2026-10-14.cjs ita_for_eng <dump.json>` (QA copy: source
  `~/ssi-restore/qa-copy.env` first). Evidence (dump, candidates, report.json) is in
  `~/ssi-evidence/ssi-dashboard-v7/ops/ita-for-eng-need-to-split/`.
