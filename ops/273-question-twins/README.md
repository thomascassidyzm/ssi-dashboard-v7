# cs #273 — practice phrases that differ only by a trailing "?" (Tom, Easy-mode testing, 1 Dec 2026)

Regenerates (nightly QA copy, read-only):
1. `node tools/paid-cleanup-717/snapshot.cjs <course> <snapdir>/<course>.json` for every beta/live course (env from ~/ssi-restore/qa-copy-fresh.env).
2. `node ops/273-question-twins/census.cjs <snapdir> ops/273-question-twins/census.json` — groups of BUILD/USE rows in one LEGO whose
   texts match apart from a leading "¿" / trailing "?" (and the space before it); verdict question / statement / unclear.
3. `node ops/273-question-twins/plan.cjs ops/273-question-twins/census.json ops/273-question-twins/changesets` — one changeset per course
   plus `plan-log.json` (deleted, kept slots, unclear, no-audio).

Rule: a QUESTION group keeps one row with its "?" (USE before BUILD). Every other row is deleted if the LEGO stays at the floor
(4 BUILD / 5 USE; 1/1 for seeds 1-3), else its slot is kept and given the survivor's exact words and clips, and logged as a slot
that wants a fresh phrase. Unclear groups (declarative questions like "you don't mind?", fragments) are logged only.

Does NOT regenerate once applied: `changesets/*.applied.jsonl` (ledgers, undo files). Never edit a changeset after its first night.
Apply (22:00-07:00 UK): `node tools/changeset/apply-changeset.cjs ops/273-question-twins/changesets/<course>.changeset.jsonl --agent cs-273`.
