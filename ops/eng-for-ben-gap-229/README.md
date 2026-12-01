# ops/eng-for-ben-gap-229 — eng_for_ben known-side gap (cs #229, Kai 1 Dec 13:21Z, canon L35)

The 9 LEGOs of d/7e4d8a25 item 3 whose Bengali prompt carried a "…": S0534L02 S0547L02 S0549L02 S0557L02 S0589L02
S0599L02 S0616L01 S0626L02 S0630L01. Not S0608L03/S0615L02 (grown by #714·AM, ops/paid-cleanup-ben-709).

`tools/gap.cjs plan|render [--dry]|changeset|readback|listen`, `run.sh` (per LEGO: dry run, then apply if every op passes).
Regenerates: `plan.json` (live script-view, guards), `readback.json`. Does NOT regenerate (keep): `renders.jsonl` (the clips),
`changesets/*.changeset.jsonl` + their `.applied.jsonl` ledgers (each names its undo file: POST :3470/api/production/eng_for_ben/edit-batch
{"undo_file":…,"apply":true}), `listen-page.url`, `intros-drift.json`, `run.log`.

Decisions: the script-view "lego_debut" row IS the course_legos row (covered by lego.update); B01 keeps sharing the LEGO's clips
(S0630L01B01 adds only "?", linked with allow_text_mismatch); EXISTS_IN_LANGUAGE English refusals link the named existing clip in the
slot's voice (0 chars); LEGO intros re-rendered (they spoke the gap); "can I have" lowercase like every LEGO. Legacy lego_introductions
sync NOT applied: its drift includes 6 LEGOs of other jobs, and the learning app does not read that table.
