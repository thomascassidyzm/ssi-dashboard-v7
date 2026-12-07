# cs #339: not applied — admin scope missing

Checked 2026-12-07 at 11:07 UTC. Reused cs #305's body unchanged from Popty
main `6c022d681`; `git diff 6c022d681 -- ops/relabel-s1087l02-305/edit.json`
was empty. No replacement edit was built.

Ran the README's dry run through the committed helper as this job's own identity:

```sh
node tools/agent-admin/call.cjs --agent cs-339-s1087l02 POST /api/admin/course-edit/cym_nv2_for_eng/edit-batch --body-file ops/relabel-s1087l02-305/edit.json
```

It exited 1 and returned:

```json
{"error":"the agent key does not carry scope admin:all","code":"AGENT_IDENTITY_REFUSED"}
```

The request was refused before the edit engine: no successful dry run, no
`apply:true` request, no content event or undo. The documented extra `kai` key
is reserved for Kai's agents; this worker is acting for Tom/Aran and did not
claim that identity. No credentials or access policy were changed.

Live read via Popty's existing API:

<http://localhost:3470/api/production/cym_nv2_for_eng/script-view?seedStart=1087&seedEnd=1087>

The response still showed S1087L02 as `ydyn nhw?` = `are they?`. Its debut
`17cc6bba-0ce2-4db7-8aee-95e96c36a599` had no known audio, and target slots
`acbc3d08-575f-40c9-a61a-4b6b4da18227` / `231d88aa-b880-49db-ace2-fc788d4b617e`.
This verifies the served API response, not a rendered browser view.

Prior work: #290 dispatched #305; #305 prepared this body and reported the same
scope refusal. #322 failed to start (`spawn ENOTDIR`). The current Command Surface
API returned no job for #323, so its outcome could not be established there.

**GAP:** an authorised admin:all holder must run the same dry run, inspect its
result, then submit the body with `apply:true` per README. The relabel remains
unapplied. No code changed and no tests ran; this commit records the operational
attempt only.
