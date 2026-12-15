# pdc_for_eng scan + fix plan (cs #826·AX) — READ-ONLY, nothing applied

Copy: ssi_copy_20261215t033000z (built 2026-12-15 04:11Z), read with ops/paid-cleanup-scan-447/copy-read.cjs snap.
census.json = tools/qa/quality-census/run.cjs over that snap (hits capped at 400 per check).
p26.cjs / caps.cjs read the snap JSON only (no DB): `node p26.cjs snap.json > p26.json`.
Doug's frontier (seed grid, 15 Dec): 667 approved, 668 drafted (redo 15 Dec 13:33Z) — 668 excluded everywhere.
Plan page: see the job report. Apply only on Kai's Y, via /api/admin/course-edit/pdc_for_eng/edit-batch --key kai.
