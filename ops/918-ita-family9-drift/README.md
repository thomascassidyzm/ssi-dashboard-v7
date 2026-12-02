# ops/918-ita-family9-drift — ita_for_eng family 9 seed/LEGO drift (cs #921, brief #918)

Kai YES 2 Dec 12:46Z: per item, pick the fix that puts seed, LEGO, phrases and intro back in step.
`decisions.py` is the record (verdict and reason for all 71 items; hand-written, does not regenerate).
`plan.py <saved GET /seeds> [renders.jsonl]` -> `plan.json` (ops with expect values); `batches.py [--links]` -> request bodies
(Popty caps a request at 100 ops); `render.py [--dry]` -> `renders.jsonl` (the clips; keep); `table.py` -> `table.md` (published).
`edit-batch-apply-*.json` hold request + response incl. the undo (keep). Reads and writes go through Popty HTTP only.
