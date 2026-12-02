# ops/ita-for-zho-intros-392 — cs #392, ita_for_zho intros Azure Xiaochen -> Cartesia zh f9a4b3a6 (Kai yes 1 Dec 17:42Z)

- `census.json` — every ita_for_zho LEGO whose presentation_audio_id was an Azure Xiaochen clip on 1 Dec 17:45Z (564 rows, 13,370 chars):
  slot ids from GET :3470/api/production/ita_for_zho/seeds, voices from `tools/audio/clip-voices.cjs` on the nightly QA copy.
  `text` is the current clip's own words (kept exactly, even where it differs from #269's template).
- `run.py dry N` → `dryrun.jsonl`; `run.py real --conv <id>` is the night run (render once + link-clip replace/expectCurrent).
  Its log is ~/ssi-evidence/ssi-dashboard-v7/ops/ita-for-zho-intros-392/run.jsonl; a copy is committed here after the run.
  Undo = each link row's `before` linked back with audioId/expectCurrent swapped. No Azure clip is deleted.
- RESULT (2 Dec 00:00-00:25 UK): 564/564 slots link-clip'd to f9a4b3a6 clips, 0 skipped, 0 refused; 13,342 chars logged (+~28 for the
  S0149L01 render that timed out but was stored, linked free from the library). `run.jsonl` = the night log (copy),
  `listening-sample.json` = the 20 clips on listening page d/36d601ac (UNHEARD). Results doc d/c27605f8.
