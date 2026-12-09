# cs #801·AR — North v2 efo'i gilydd → efo'n gilydd (Aran, 2026-12-08)

`efo.cjs` is the one tool (run unchanged from main): `--scan` → scan.json + south-findings.json; no flag = dry run
(plan.json, dryrun.json); `--apply` → applied.json; `--verify` → verify.json; `--cards` → cards.json.
Catrin's target1 takes are relabelled in place; Aran's target2 slots are unlinked (his re-record card), and those with no
take of his are pinned in `services/voice-engine/booth-wanted-phrases.cjs` (NV2_801_PINS). The three LEGOs now say the
same words as S1117L06 and link its Catrin + Aran clips. `booth-check.sh` saves both North booths' JSON.
