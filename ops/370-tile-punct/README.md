# ops/370-tile-punct — Welsh v2 stored tiles re-fitted to punctuation-only edits (cs #370·AR)

Tool: `tools/course-optimization/tile-text-drift.cjs` (reads live via Popty `GET /seeds?status=all`, never writes).
Fix function: `refitTilesToPunctuation` in `services/shared/decomposition-refresh.cjs` (#368·AR, 1782e26bd), the same
one the edit door now runs on every punctuation-only `phrase.update`.

Files per course: `<c>.plan.json` (counts, PUNCT rows, WORD rows listed only), `<c>.changeset.jsonl` (ops: set
decomposition, expect decomposition + target_text), `<c>.before.json` (text/English/clips/LEGO ids/glosses for --verify).
The 8 Dec morning files are the DRY RUN (git history). `apply-tonight.sh` (unit cs-long-keep-370-apply) waits for #316
to apply and push, RE-PLANS from live, overwrites these files, applies, verifies (`<c>.verify.json`) and commits.
WORD rows (real word changes since the tiles were made) are never fixed here.
