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

## Tom's design rule for link 3 onward (voice note, 2026-12-08 17:32Z)
Canonical seeds were chosen because they were good in English, not because they are the easiest or most powerful path
for each L1. v4 built seeds one at a time from the target language and converged on almost the same set by 668, but the
journey could be far easier per starting language (Chinese or German learners of English).
- Keep the DESTINATION fixed: the communicative coverage of the 668-seed set across the metagraph's six layers.
- Free the PATH per L1: both the sentences AND their order may differ, chosen for least difficulty in understanding
  and pronunciation from that L1.
- Reuse the v4 prompt and its findings (find them in Popty: start with estate-search "v4 seed" / "metagraph six
  layers", services/course-builder/lib/phrase-generation-v4.cjs, ops/561-deu-v4-pilot).
- Applies to link 3 (L1 profile + sequence) and onward. The eng_for_zho pilot must show DIFFERENT EARLY SENTENCES,
  not just a different order. This widens step 4: the sequence stage may author/choose new seeds, not only reorder
  the canonical pool; coverage of the six layers is the fixed constraint.

## Tom: the first ~100 seeds are LEVELS (2026-12-08 17:36Z) — link 3 onward
- Level 0, meta-conversation: managing the talk itself ("I don't know", "say again", "I'm learning").
- Level 1, immediate desires ("I want a coffee", "where are the toilets", "what's going on").
- Level 2, contributing to the immediate group conversation and joining in.
At each level, map the learner's L1 PRAGMATICS onto the English way of doing the same job, with the least cognitive
load. Example: Chinese speakers use tags like 好不好 / 是不是 / 不知道 constantly; English does not, so they need the
English equivalent that lets them join in.
The models act as TEACHERS: expert in both languages and in the methodology, thinking about how to teach someone who
has only one of them. This goes into the L1 profile (pragmatic hazards and habits per level) and the sequence step
(level-ordered path, destination coverage fixed). The eng_for_zho pilot must SHOW it.

## Tom clarifies (2026-12-08 17:38Z) — supersedes the "100" above
- "100" was only an example. Each level is whatever size matters most (10 seeds, 30, ...); seeds are not precious and
  may be reorganised freely.
- The ANCHOR is the KNOWN language. Learners think in their own language and want to say those thoughts in the target
  as fast as possible, not wait to think in the target. So the seed set AND its order are keyed to the known language
  and stay broadly the same across every target from that known language (English→Spanish, →Portuguese, →Chinese
  share them).
- English for Chinese speakers: known = Chinese, so the seeds come from what a Chinese speaker thinks and wants to say.
  Design consequence: the sequence/profile artefact is per KNOWN language (reused across its targets), with a lighter
  per-pair adjustment for target-side pronunciation hazards — not a fresh path per course.

## Link 3 (partial) — landed ab463a511 on main
- Built: L1 profile stage (`services/course-builder/lib/l1-profile.cjs`, files in `services/course-builder/l1-profiles/`),
  sequence stage + optimiser (`lib/seed-sequence.cjs`), canonical-list routes (`routes/canonical-lists.cjs`:
  GET /canonical-lists/:slug, POST /canonical-lists, POST /canonical-lists/:slug/assign), CLI
  `tools/course-pipeline/pipeline.cjs profile <course>|--active [--write-contract]` and `sequence <course> [--load]`.
- Restart requested via restart-hold for the new routes.
- NOT yet run: no profiles generated, no sequences, no lists loaded. eng_for_zho / eng_for_ita have no contract yet.
- Design is per-course; Tom's rulings above require per-KNOWN-language profile + levels 0/1/2 + authored early
  seeds with six-layer coverage (speakability tags: services/shared/metagraph/speakability/tags.json). Continuation
  link reshapes on top of these modules.
- Gap: phrase-pool-first (r-2026-10-12) not wired.

## Link 3 (reshaped) — landed on main (9dcff1616, b44cc52af, 31869eb67 + sequence commit)
- Known-language profiles: services/course-builder/l1-profiles/known/{known}.json — 21 known languages, every level 0/1/2
  ≥8 habits (a thin level gets its own cached call). Pair profiles: l1-profiles/{course}.json — 86/86 live+beta.
- Rendered contracts: l1-profiles/contracts/{course}.contract.cjs (86). NONE installed: a file in docs/pair-contracts
  turns on the BLOCKING known-vocab check, so installing is `pipeline.cjs profile <c> --install-contract`, a deliberate step.
- Known paths (teacher-authored level 0/1/2 seeds in the known language + want scores): l1-profiles/known/{zho,ita}.path.json
- Sequences: l1-profiles/eng_for_zho.sequence.json (718 on path, levels 25/30/30, 35 replaced in-cell, 49 repaired,
  coverage HELD, order ac52977d) and eng_for_ita.sequence.json (726, levels 24/33/30, 29 replaced, 51 repaired, HELD,
  order 8fb1a616). First 30 sentences share 1 of 30 between them. Full evidence: ~/ssi-evidence/ssi-dashboard-v7/popty-only-chain/sequence/
- Canonical lists loaded UNASSIGNED (both courses have course_seeds): seq-eng-for-zho-ac52977d, seq-eng-for-ita-8fb1a616.
  Link 5's shadow course assigns one (GET /canonical-lists/:slug; POST /canonical-lists/:slug/assign on a seedless course).
- Gaps for link 4/5: phrase-pool-first (r-2026-10-12, #67·P) not wired; authored known originals keep the `{target}`
  placeholder — the build must fill it with the target's name in the known language.

## Link 4 (ease jury + empty human gates)
- Jury: services/course-builder/lib/ease-jury.cjs — judge(D) one cached call per seed (stage `jury`, ease-jury:1j1);
  registered into rule-registry (coverage().juryEmpty = []); hook via `J.withJury(P.hooksFor(course))` in
  tools/course-pipeline/pipeline.cjs (build + stale).
- Write gate: POST /api/seed/complete body `jury:true` runs the registered jury (opt-in; pipeline does not send it).
- buildSeed statuses: built | dry-run | failed | seed_fault (seed sentence wrong → translate re-run with faults, once).
- lib/pipeline.cjs: DEFAULT_HUMAN_GATES = [], per-course `quality_rules.human_gates` override, gate_mode 'jury'.
- seed-stages.fillTarget fills `{target}` in canonical English and authored known originals.
- Gap for link 5: phrase-pool-first not wired (no cross-course pool read route).
- First real jury verdicts will come from link 5's shadow build (no model calls made in link 4).

## Link 5d (shadow build, seeds 1-30, eng_v5_for_zho + eng_v5_for_ita) — landed on main
- Generator commits: e75428a18, 11ca77fb6, 59bbed758, e38f3ed38, b9d968258 (decompose prompt names the comma-tag
  filler stamps "Sorry, I don't know" / "Excuse me, do you see me?").
- Result: zho 30/30 built (seeds 30, LEGOs 68, phrases 648, fingerprint 4d9499c08c1523ed); ita 30/30 built (seeds 30,
  LEGOs 64, phrases 498, fingerprint 91af7d8077124214). Every first-pass refusal built on ONE retry after the generator
  changes: zho S7, S8; ita S5 (3 attempts), S18, S19, S22.
- Level split of the first 30 (sequence level_sizes): zho 25 level-0 + 5 level-1; ita 24 level-0 + 6 level-1; no level 2.
- Model cost over all link-5 run records: zho 123 model calls / 30 cache hits; ita 161 calls / 25 hits.
- Rebuild is NOT identical and NOT free: replaying ita 23-30 made 0 cache hits (every decompose re-called; 23 and 27
  re-refused once then rebuilt). The decompose cache key changes with the prompt/inventory, so a replay re-generates and
  rewrites rows. Gap for the next link: pin the key so an unchanged seed replays from cache with the same fingerprint.
- zho/ita first-30 overlap: 1 of 30 canonical sentences shared (by design: per-known-language paths). `report`'s
  overlap line reads only the latest run record ("0 of 1") — a reporting gap, not the real overlap.
- Refusal classes seen: comma-tag filler stamps (anti-template gate; fixed at the prompt), garble_doubled USE row,
  law_floor (USE 4 of 5), jury_grammar incomplete object clause (zho '我不知道我说的'), Italian relative 'cosa' after
  'vuol dire' (should be 'quello che') — 6 jury faults at S23, and an unorderable 'Per me un attimo' (S27).
  Jury labels Italian-side faults as side "known" on eng_v5_for_ita — side naming looks inverted for these v5 courses.
- Evidence: ~/ssi-evidence/ssi-dashboard-v7/popty-only-chain/link5d/ (logs, refused.txt) and …/runs/.

## Link 5e (replay) — branch cs/895-popty-only-link-5e-prove-unchang, not merged
- Diagnosis: link-5d "stale" was genuine (decompose template edited after build; inputs identical, prompt sha differs).
  Defect 1: a seed built on a retry replayed attempt 0, was refused again, and missed on the retry (key carries the API's
  error text). Fix: accepted answer stored against the attempt-0 key (stage-cache getResolution/putResolution), replayed
  through jury + write gate, full loop on any refusal. Defect 2: --refresh re-asked only attempt 0; now every attempt.
  Test: services/course-builder/lib/seed-stages-replay.test.cjs (4 pass).
- eng_v5_for_zho 1-30 ACCEPTED: before 4d9499c0…; settle passes rebuilt stale seeds (refusals at S9, S12, S17, S19, S28
  each needed fresh attempts); passA and passB both 30/30, 35 cache hits, 0 model calls (jury included), fingerprint
  7f85cbc687a6b8ba… both; stale after 0 of 30.
- Invalidation (read-only key check): changing S20 re-keys S20 + S27 only; changing S3 (an opening LEGO) re-keys 3-30 by design.
- eng_v5_for_ita NOT accepted: before 91af7d80… (18 stale of 30); S1-3 rebuilt, S4 ("puoi ripeterlo") refused on 9
  fresh runs (0 BUILD rows → law_floor / DEBUT_WITHOUT_PRACTICE / recombination). Generator gap, not replay. Shadow now
  e90d0310…: S1-3 new, S4-30 older content. The pre-5e Italian content is preserved: #584 item2/content.json and audio.json hold Italian 1-30 alongside Chinese, and item2/lookahead.md was published.
- Evidence: ~/ssi-evidence/ssi-dashboard-v7/popty-only-chain/link5e/ (per-pass logs, stale/fp files) and …/runs/.

Link 5e, ita S4 after 87281f41a: the retry feedback confirmed the cause. Every BUILD row "puoi ripetere …" collides under
phrase-ZUT with S3's "puoi ripetere piano" → "you can repeat slowly": Italian "puoi …" is both "can you …" and "you can …",
and known normalisation drops the "?". Informed retries then hit DEBUT_WITHOUT_PRACTICE at insert, which is fatal (no
further retry). Fingerprint over [4,30] stayed e90d0310 throughout, so nothing was partially written. Not a methodology gap (corrected,
f7ac80045): the conflict is S3's GENERATED practice row, not the seed path, and the owning upstream defect is that the
decompose prompt never carried the Italian profile's own known-side rules (questions, pro_drop). It now does, plus: prompts
are spoken, so a question prompt keeps one target and its statement twin is not written. ZUT and floors unchanged.
Seeds 1-3 replay: 7 hits, 0 calls, 272a978c twice.

Link 5e replay6 (after f7ac80045): S3 rebuilt clean under the spoken-prompt rule; S4 then PASSED validation (no ZUT
hold-out, floors met) and failed only at write: seed-complete's replace upsert switches is_new on for the old S0004L01
row (stored as a non-debut with no practice) before its phrases are written, and the debut guard refuses it
(DEBUT_WITHOUT_PRACTICE, 500, fatal). [4,30] still e90d0310 — no partial write. Fix needed in the route on main (upsert
non-debut, write phrases, then set is_new) plus a Popty restart: outside this link's no-merge/no-deploy brief.

Link 5e landing packet (f4887a37f + route pin): seed-complete writes a non-debut LEGO becoming a debut as LEGO (is_new
false) → phrases → is_new true; guard untouched; other cases unchanged. Not atomic: a phrase-write failure leaves that
LEGO non-debut with partial practice, a finalise failure leaves practice written and is_new false — both 500 with the
LEGO named, both fixed by resubmitting replace=1. Land: merge to main, restart popty-course-builder-api via
restart-hold. Rollback: revert f4887a37f, same restart. Then, once: ops/popty-only-chain/link5e-ita-continue.sh.
