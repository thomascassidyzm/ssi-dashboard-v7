# ops/hye-fix-399 — hye_for_eng retranslate + respell + relink + one render (cs #399, Kai YES 1 Dec 17:49Z)

Work product shared by #399's workers. What regenerates and what does not:

- `input/*.tsv` — REGENERATES: `node extract-bands.cjs <seeds.json> <slots.json> 30` from Popty
  `GET /api/production/hye_for_eng/seeds?status=all` and `tools/audio/slot-text-census.cjs --course hye_for_eng --json`
  (QA copy). Snapshot of 1 Dec 17:52Z. Line = level(S/L/P) id known target extra.
- `census-forms.tsv` — from #391·AN's census (d/83553c7f): tier, form, census's proposed standard, note. Proposals, not truth.
- `held-from-301.json` — the hye rows #301 held for this pass.
- `plan/*.tsv` — DOES NOT REGENERATE: the hand retranslation (worker judgement, cited). id, new target, class, confidence, source, note.
- changesets + `*.applied.jsonl` ledgers + undo names — DO NOT REGENERATE: what was applied live.
