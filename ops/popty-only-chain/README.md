# Popty-only chain (plan d/45f826b6) — shared scratch between links

Link 1 (rule registry) — landed on main.
- Registry: services/course-builder/lib/rule-registry.cjs (RULES, runCourse, runSeed, seedDump, coverage, registerJury)
- New families: services/course-builder/lib/rules/registry-rules.cjs; #447 port: rules/families-447.cjs; nightly: rules/detectors.cjs
- Write gate: services/course-builder/routes/seed-complete.cjs §2b (seed appended as USE) and §4b (registry blocks)
- Scan: node tools/registry-scan/registry-scan.cjs <course> | --dump <file> | --coverage
- Jury slot for link 4: registerJury('jury_grammar'|'jury_understood', fn) — empty now
- Gaps for later links: course-edit-ops door not gated by the registry; lawFloor 4/5 vs phraseFloor 3/5 (kai clash pass)
- deu_for_zho shakedown: law_floor 599, use_frame_repeat 411, thin_debut 282, seed_is_use 63, seed_not_played 64, zut_lego 43

Link 2 (content-addressed, idempotent stages) — landed on main.
- Cache: services/shared/stage-cache.cjs — cachedCall({stage,stageVersion,promptVersion,model,input,prompt}) keyed sha256(canonical json incl. resolved model id + prompt sha); files at ~/ssi-evidence/ssi-dashboard-v7/stage-cache/calls/<2>/<key>.json (POPTY_STAGE_CACHE overrides)
- Stage runner: services/course-builder/lib/seed-stages.cjs — translateSeed (fills a missing course-seed side via POST /course/:code/translate), buildSeed (decompose → POST /seed/complete?replace=1, 400 errors fed back, max 2 retries), decomposeKey; hook slots hooks.profile (link 3), hooks.jury (link 4), hooks.version joins the key
- Replace mode: /seed/complete body replace:true or ?replace=1 — skips the already-built guard, upserts, prunes this seed's rows the submission no longer holds (keeps USE rows other seeds borrowed); borrowed seed-sentence USE is now idempotent for all callers
- Fingerprint: GET /api/course/:code/fingerprint[?seed_min&seed_max] (:3471) — per-seed + total sha over content columns
- CLI: node tools/course-pipeline/pipeline.cjs build <course> --seeds a-b [--dry-run] | stale <course>|--all | fingerprint <course>
- Manifests: stage-cache/manifests/<course>.json (canonical sha, seed texts, decompose key per seed) — stale = recorded key ≠ key now
- phrase-generation.cjs: opts.stageCache opt-in caching for generateLegoPhrases/generatePairingPhrases (off by default)
- Not yet done: a real two-build byte-identical run (needs a shadow course + course_seeds; link 5); sibling courses are found by manifest, not canonical_list_assignments (link 3)
