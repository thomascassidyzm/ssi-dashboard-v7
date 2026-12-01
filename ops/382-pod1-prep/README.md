# ops/382-pod1-prep — cs #382·AN, Pod 1 231 prep for the 18 refused courses (1 Dec 2026)

Courses: bul cat dan ell est fas heb hye lav lit nep nor pol tha tur ukr swa `_for_eng` (`unrecorded`) + `cat_for_spa` (`pod-1-231`), from #374·AN's blocker sheet.

- `fixes.json` — the RECORD (not regenerable): every pod line whose words this job changed, what to, why, source; plus the lines held. Applied through Popty `PATCH /api/admin/pod-sentences/:id` (pods key, agent `pods-382-pod1prep`), then re-read blind by `tools/pods/verify-pod-text.cjs --apply`.
- `ledger.md` — the RECORD of what was applied live, per course, with evidence-log paths.

Regenerable: verifier logs `~/ssi-evidence/ssi-dashboard-v7/docs/pods/verify-pod-text-*-applied-log.json`; split repair logs (row snapshots, reversible) `~/ssi-evidence/ssi-dashboard-v7/docs/pods/*-unrecorded-split-array-repair-2026-12-01-{dryrun,applied}-log.json`; census `node tools/pods/pod-draft-approval-census.cjs <pod>...`.
