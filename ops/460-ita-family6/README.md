# ops/460-ita-family6 — cs #460: ita_for_eng scan family 6 (Italian words used before they are taught), Kai YES 1 Dec 2026

| file | what | regenerates? |
|---|---|---|
| `plan.py` | the per-row decision for all 46 rows the 30 Nov scan flagged (move / reword / none = false positive / defer to #455) and the text each was planned FROM | no — it is the judgement |
| `lib.py` | offline reader of a Popty `GET /api/production/ita_for_eng/seeds` file: where each exact word form is first available (LEGO, component, earlier seed sentence) | — |
| `check.py <seeds.json> [--export]` | P1 both sides, LEGO containment, ZUT across the course, one-word twins in the destination basket; `--export` writes `plan.json` | `plan.json` yes |
| `clips.json`, `applied-*.json`, `batch-ops.json` | written by `tools/course-optimization/ita-family6-p1-460-2026-12-01.cjs` on apply (clip ids per slot; the batch; Popty's answer incl. undo) | no |

Source rows: `~/ssi-evidence/ssi-dashboard-v7/ops/nightly-course-scan/ssi_copy_20261130t033000z_b/ita_for_eng.hits.json` → `hits.untaught_target`.
