# cs #301 — settle #290·AN text-vs-clip rows (Kai)

- `plan.json` — every row decided (260 from the #290·AN census on the 1 Dec 03:30Z QA copy, plus fra S0094L01C02). Hand-judged; NOT regenerated.
- `build-changesets.cjs` — plan.json + `renders.jsonl` (the night's /api/audio/render answers) → `<course>.changeset.jsonl`. Regenerates.
- `renders.jsonl`, `*.changeset.jsonl`, `*.applied.jsonl` — written by the night apply; the ledgers are the record, keep them.
- Apply: `node tools/changeset/apply-changeset.cjs <file> --key kai --agent kai-301 --batch 24` (22:40-07:00 UK only).
