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

## cs #348 (2026-12-07 ~11:17Z): state after Tom's Watson applied the relabel

- Live read (GET /api/production/cym_nv2_for_eng/seeds?status=all): S1087L02 = 'they are' / 'ydyn nhw', target1/2 still
  acbc3d08/231d88aa, known_audio_id NULL, presentation_audio_id NULL.
- Intro: GET /api/recording/voice/human_aran_eng serves `introsentence:17cc6bba-…` as kind 'pinned' (Record these first),
  text 'The Welsh for <src>they are</src> is <tgt>ydyn nhw</tgt>.', recorded:false. No write was needed: the pin above went live with the row.
- English known prompt: the clone render was REFUSED by the render door with the dry run (POST /api/audio/render, cym_nv2_for_eng,
  role known, 'they are', seedPosition 1087): `EXISTS_IN_LANGUAGE`. 'they are' is already recorded in English in 65 clips
  (e.g. 342cae6b-9ee4-4643-916e-81bdbc0a92e3, voice legacy_import, cym_s_for_eng known). Not retried. The slot stays empty until one of these:
  (a) a re-record grant for cym_nv2_for_eng known (a Tom-signed tts_rerecord_permissions row), then one clone render plus
      POST /api/production/cym_nv2_for_eng/link-clip `{"links":[{"legoId":"S1087L02","role":"known","audioId":"<new id>"}]}`; or
  (b) a person picks one of the existing English clips and links it with the same link-clip body.
