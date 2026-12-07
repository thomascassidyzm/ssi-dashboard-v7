# cs #305: relabel North v2 S1087L02 'ydyn nhw?' = 'are they?' -> 'ydyn nhw' = 'they are'

## Applied by cs #342·AQ, 7 December 2026

Applied the exact three operations in `edit.json` through the admin edit-batch door after a successful transactional dry run. Followed #378·AP's committed report (`eac66fd90:ops/aran-pins-378/progress.json`): named key `kai` (`admin:all`), with this job's own agent label `kai-cs342-s1087l02-relabel`. This completes the apply blocked in #305 and #339; no worker-key refusal was retried.

Event: `fb17e377-78c5-4aa3-a3c1-a06f17c1bf2a`. Server undo file: `2026-12-07T11-11-08-512Z-fb17e377-78c5-4aa3-a3c1-a06f17c1bf2a.json`. The apply response also preserves `undo_ops`.

Evidence is in `apply-342/`. Read-back through the same door used the new labels and both retained audio IDs as expectations, plus null known/presentation slots: dry run passed with zero changes. The served [script API](http://localhost:3470/api/production/cym_nv2_for_eng/script-view?seedStart=1087&seedEnd=1087) now returns `ydyn nhw` = `they are` and both original target takes. The other phrase rows and the entire S0141 script response match the captured before state.

One offline test reads only the captured API responses; it never accesses the network or database. Observed failure on the before response and success on the after response:

    RELABEL_SNAPSHOT=before node --test ops/relabel-s1087l02-305/apply-342/readback.test.cjs
    node --test ops/relabel-s1087l02-305/apply-342/readback.test.cjs

**GAP:** [Aran's English booth](https://popty.app/r/human_aran_eng), checked through its live queue API with `fresh=1` (`fresh:true`, `fromSavedCopy:false`), still returns `The Welsh for <src>are they?</src> is <tgt>ydyn nhw?</tgt>.` for this intro. Its kind remains `introsentence`, not the pinned card. The anticipated automatic intro change described below has therefore **not** happened in the served queue. The English known prompt remains empty, as already identified by #305. No queue code or audio was changed in this apply-only job. Service responses were checked; no visual browser inspection was performed.

Live data is applied. These evidence files are for branch review; no code merge or deployment is required for the relabel.

## Original preparation by cs #305

Aran 2026-12-07 (Deborah's North v2 proofread): "Relabel it 'ydyn nhw' = 'they are' and re-record the prompt and intro? Y".

`edit.json` is an edit-door body for `cym_nv2_for_eng`. The worker could not apply it: the agent key was refused with
`{"error":"the agent key does not carry scope admin:all","code":"AGENT_IDENTITY_REFUSED"}`. An admin:all holder dry-runs
it, then repeats it with `"apply": true`:

    node tools/agent-admin/call.cjs --agent <id> POST /api/admin/course-edit/cym_nv2_for_eng/edit-batch --body-file ops/relabel-s1087l02-305/edit.json

What it does and why:
- `lego.update` changes the text. The `expect` asserts the 5 Dec state (read live on 7 Dec).
- The Welsh clips are NOT relabelled. They are the same two course_audio rows that S0141L01 (released, 'ydyn nhw?' =
  'are they?', the question) plays. Relabelling them to 'ydyn nhw' would break S0141L01's link. normalize_text keeps the
  '?', so the text trigger would otherwise drop S1087L02's target slots. The two `audio.link` ops (allow_text_mismatch)
  put the same takes straight back. Per the re-record rule, takes stay when only punctuation changes.
- The phrases S1087L02C01/C02/B01-B07 are untouched.
- Intro: presentation_audio_id is already NULL (no intro was ever recorded), so the edit clears nothing. The
  Introductions line `introsentence:17cc6bba-0ce2-4db7-8aee-95e96c36a599` changes its words by itself. It is pinned to
  'Record these first' on human_aran_eng by `PINNED_INTRO_LINES` in services/voice-engine/booth-wanted-phrases.cjs,
  and the pin is active only once the row says the new words.
- English known prompt: known_audio_id is NULL, so there is no take to re-queue and no clip to hold a grant. No booth
  source lists a v2 LEGO's empty known slot (the LEGO source fills target1/target2 only). This is an open gap.
