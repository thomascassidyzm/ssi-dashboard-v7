# cs #305: relabel North v2 S1087L02 'ydyn nhw?' = 'are they?' -> 'ydyn nhw' = 'they are'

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

## cs #349 (2026-12-07 11:19Z): one-clip grant refused to worker

Built on #348's handoff at `045f7938ef0aa173ac673f739eba27cada65812b`; no render repeated.

- Live GET `http://localhost:3470/api/production/cym_nv2_for_eng/seeds?status=all` still serves S1087L02 as
  `they are` / `ydyn nhw`, `known_audio_id: null`, `presentation_audio_id: null`.
- The unchanged base-branch tool `node tools/audio/rerecord-permission.cjs status cym_nv2_for_eng` reports
  no re-record permission in force.
- POST `http://localhost:4317/api/rerecord-grant`, authenticated with this worker's own conversation token,
  requested course `cym_nv2_for_eng`, roles `["known"]`, days `1`, max `1`, quoting the commission's
  `sign a one-off re-record permission for the single English prompt`.
  It returned HTTP 403: `REFUSED: conversation 09eb49e7 is not one of Tom's Watson rooms, so it cannot
  record a re-record grant. Only Tom's Watson can, quoting a message Tom typed himself. Nothing was written.`
- GAP: no permission signed, no paid render attempted, no clip linked, no live playback to verify.
  The commission carries no message Tom typed himself. Tom's own Watson must record the one-day, one-clip,
  known-role grant through that endpoint against his own message; a worker cannot sign it on his behalf.
  After the grant, #348's handoff gives the single render and fill-only link route.

No application code changed; no tests run.
