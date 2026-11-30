# ops/paid-cleanup-ben-709 — eng_for_ben ruled families (cs #714·AM, Kai's "#709", 30 Nov)

Applies the families #698·AM sized in d/7e4d8a25 that Kai (and Tom, running order) already ruled: 1 (seed-sentence rows
under an early LEGO + the placement-only ones), 2 ("we'll" → "we will"), 4 (the 7 P17 rows only), 5 (8 ZUT/K8 rows),
6 (8 one-LEGO-too-early rows), 3 (ONLY S0608L03 and S0615L02, L32). Held untouched: the 9 Bengali-only-gap LEGOs,
S0211 doesn't/didn't, S0228/S0501/S0573, S0398 "become".

## Regenerates (from the nightly copy, no live DB)
1. `node ops/paid-cleanup-scan-447/copy-read.cjs snap eng_for_ben <EVID>/snap/eng_for_ben.json` and
   `… baskets eng_for_ben <EVID>/snap/baskets.json <seeds of the moves>` (EVID = ~/ssi-evidence/ssi-dashboard-v7/ops/paid-cleanup-ben-709)
2. `node ops/paid-cleanup-ben-709/tools/plan.cjs <EVID>/snap` → `plan.json`, `A.changeset.jsonl`, `A.groups.json` (per-op guards), `B-candidates.json`
3. `node tools/changeset/apply-changeset.cjs ops/paid-cleanup-ben-709/A.changeset.jsonl --check`

## Does NOT regenerate (written at night by `night-run.sh` → `tools/night.cjs`, then committed)
`*.applied.jsonl` ledgers (with each batch's undo file: POST :3470/api/production/eng_for_ben/edit-batch {"undo_file":…,"apply":true}),
`A2.changeset.jsonl` (deletes of moved originals, built from LIVE after A), `renders.jsonl`, `B.changeset.jsonl` + `B.opgroups.json`
(built from renders), `readback.json`, `listen-page.url`. Never edit a changeset after its first apply: the ledger is by line.

## Decisions taken here (taste-safe, each listed in the report)
- **"Exact twin" was English-only in #698's count.** 26 of its "twins" carry a DIFFERENT Bengali; the early row is then the
  only place the seed's own prompt is practised (P26), so it is MOVED under the last new LEGO, not deleted. Only rows whose
  known AND target equal a row under the last new LEGO are deleted (7 in family 1).
- "Last LEGO" = the seed's last NEW LEGO (P26). A move whose last LEGO is not contiguous in the sentence is held (S0468, S0499, S0517, as #698 listed).
- Moves copy the row's own columns (decomposition, metadata, status …) from the copy and link the original's three clips;
  the original is deleted only once the copy is live serving those clips (A2: make-before-break).
- S0226L01U03: #698's reword "the man is helping me" equals S0226L01U05 word for word → deleted instead.
- S0278L01B03 Bengali: smallest question edit "গত রাতে কি শেষ করতে হয়েছিল?" (no subject added; the LEGO has none).
- S0107L03B02: no question-less Bengali clip exists; the row keeps its own clip (same words, question intonation).
- L32: each LEGO grows to the whole chunk = its seed sentence; the LEGO's gapped restatements (B rows) are deleted; rows that
  only bolt words onto the old gapped LEGO are reworded to carry the whole chunk where natural (608 U04; 615 U02 "but…",
  U03 "and…") and deleted otherwise. Components are left as they are (all still inside the grown LEGO).
- S0608L03U05 and S0064L03B03: their renders are refused EXISTS_IN_LANGUAGE (recorded in eng in another voice; a second
  performance needs Kai's re-record grant). The refusal is the answer: S0608L03U05 is deleted (it was broken either way),
  S0064L03B03's edit is held whole.
- Text edits go only after their clips exist: render first (library first), then the edit + explicit audio.link in one
  changeset (the phrase trigger re-points a changed slot to the same-voice clip of the new words), so no slot is left empty.
- Spend cap 2,300 chars (brief: "at most about 2,000"; dry-run sizing 30 Nov: fam 5 = 71, 4 = 105, 2 = 1,482, 3 ≈ 580).
  Groups render in the order 5, 4, 2, 3; a group that would pass the cap is held whole.
