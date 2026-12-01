# ops/455-ita-for-eng-p9 — ita_for_eng P9 one-word-swap rewrites (cs #455, Kai YES 1 Dec 18:43Z)

Kai: "I'd try to rewrite them all - removing them earns us nothing". Every USE basket the 30 Nov scan flagged
(`use_frame_repeat`, 519 pairs, 363 LEGOs) is resolved on ALL its one-word-twin pairs: one row of each pair kept,
the other rewritten into a different frame from words taught by that LEGO, LEGO kept, seed-sentence rows never touched (P26).

`tools/p9.cjs kit|check|plan|render|changeset|apply|readback` — see its header.

Regenerates: `kit/*.md`, `kit/legos.tsv` (from the 30 Nov dump), `plans/*.plan.json` (live pre-check), `readback/*.json`.
Does NOT regenerate (keep): `rewrites/*.json` (the authored Italian), `renders/*.jsonl` (the clips),
`changesets/<set>/*.changeset.jsonl` and their `.applied.jsonl` ledgers (each names its undo file:
POST :3470/api/admin/course-edit/ita_for_eng/edit-batch {"undo_file":…,"apply":true} through apply-changeset's signer).
