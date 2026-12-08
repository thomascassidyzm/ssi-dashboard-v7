# Popty-only chain (plan d/45f826b6) — shared scratch between links

Link 1 (rule registry) — landed on main.
- Registry: services/course-builder/lib/rule-registry.cjs (RULES, runCourse, runSeed, seedDump, coverage, registerJury)
- New families: services/course-builder/lib/rules/registry-rules.cjs; #447 port: rules/families-447.cjs; nightly: rules/detectors.cjs
- Write gate: services/course-builder/routes/seed-complete.cjs §2b (seed appended as USE) and §4b (registry blocks)
- Scan: node tools/registry-scan/registry-scan.cjs <course> | --dump <file> | --coverage
- Jury slot for link 4: registerJury('jury_grammar'|'jury_understood', fn) — empty now
- Gaps for later links: course-edit-ops door not gated by the registry; lawFloor 4/5 vs phraseFloor 3/5 (kai clash pass)
- deu_for_zho shakedown: law_floor 599, use_frame_repeat 411, thin_debut 282, seed_is_use 63, seed_not_played 64, zut_lego 43
