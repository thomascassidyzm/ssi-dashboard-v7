# cs #380: South Pod 1 pod cast -> Eleri / Dan

Aran, 8 Nov: North and South keep their own casts; South Pod 1 Learner = Eleri (f), Local = Dan (m).
`cym_s_for_eng:pod-1` `listening_pods.speakers` still named Catrin (women) / Aran (men) on the TARGET side,
while the course cast (`voice_config.podCast`) already said Eleri / Dan for all 28 speakers.

One `pod.cast.set` (serving_ok, label-only) set every speaker's target side to its course-cast voice. Known
(English) side untouched. Applied 2026-12-03 14:19Z, event 984ca8a5, undo_file
`2026-12-03T14-19-30-268Z-984ca8a5-163f-4379-a780-a2a82d68ec16.json` (replay: POST
/api/production/cym_s_for_eng/edit-batch {"undo_file": "<name>", "apply": true}). Clip links unchanged 231/231.
No voice approval existed for the course, so nothing went stale.

- ops.json: the op as applied (minus "apply"); dryrun.json / applied.json: the route's answers; speakers-before.json: the old cast.
