# ops/469-ita-l26 — ita_for_eng scan family 9 (L26: LEGO English re-cut to the seed's words), cs #474

Kai Y 1 Dec 19:03Z. Source: nightly scan `ssi_copy_20261130t033000z_b`, `hits.lego_not_in_seed_known` (110 rows).
`decisions.cjs` classifies all 110 (apply / hold / drop-contraction / drop-ruled) with the reason per row.
`tools/zut-probe.cjs` checks a proposed English against every LEGO, component and phrase of a saved Popty `/seeds` read.
`tools/l26.cjs plan|render [--dry]|batch [--apply]|readback|listen` — Popty HTTP routes and tools/audio/render.cjs only.

Regenerates: `plan.json` (live), `readback.json`. Keep: `renders.jsonl` (the clips), `edit-batch-apply-*.json` (request +
response incl. the undo: POST :3470/api/production/ita_for_eng/edit-batch with the returned undo, `"apply": true`).
Machine evidence (scan rows, live reads, dry runs): ~/ssi-evidence/ssi-dashboard-v7/ops/469-ita-l26/.
Writes were sequenced after #455·AN (family 1) finished.
