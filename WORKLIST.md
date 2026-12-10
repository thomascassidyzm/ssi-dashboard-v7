# WORKLIST — ssi-dashboard-v7-clean (Popty) · shared, multi-agent. READ THIS HEADER BEFORE EDITING.

The live "what's next" for this repo, for **all** agents (local, cloud/web, any account).
Coarse on purpose — for Opus: **directions, things to build, areas to think through.** One line per
item; if it needs detail, **link a doc** (the plans under `docs/`, e.g. `docs/course-optimization/WORKLIST.md`,
`ralph-methodology.md`), don't inline it. This is *not* a bug tracker or a subtask list, and it sits
**on top of** the main-branch rail in `CLAUDE.md` — it doesn't restate it.

### How to use (the whole protocol)

**Status marks** — one box + a suffix, nothing else:
- `[ ]` open — free to grab
- `[~] @handle MM-DD` — claimed / in progress (e.g. `[~] @cloud-3 06-14`)
- `[x] @handle MM-DD` — done (leave it; the groomer archives it)
- `[!] @handle MM-DD — why` — blocked / parked

`@handle` = a stable tag you pick for yourself (`@tom-local`, `@cloud-3`, `@web-acctB`). Date = today, `MM-DD`.

- **Grab:** flip `[ ]`→`[~] @you MM-DD` and commit **only that one line** (`worklist: claim <slug>`). If it's already `[~]`, pick another. A `[~]` older than **5 days** with no branch behind it is stale — re-grab it, note `(was @x, stale)`.
- **Add:** append `[ ]` to the **end** of the relevant section. Never renumber/reorder/reflow existing lines (append-only keeps merges trivial).
- **Finish:** flip `[~]`→`[x] @you MM-DD`, same one-line commit.
- **Merge conflicts here are always two independent line edits → keep BOTH, strip the markers.** Never overwrite the other side. Don't bundle worklist edits with code commits.
- **Branch hygiene** (inherits `CLAUDE.md`): work on your own branch — `claude/*`, `docs/…`, `fix/…`, `feat/…`, it makes no difference now. **Nothing auto-merges**: GitHub Actions is off on this repo, so a pushed branch sits there until you merge it to `main` yourself or Tom merges it through the command surface, and nothing pulls or restarts a machine until someone presses Deploy (which runs `git pull` on that machine's checkout). So **never** add your claim/commit onto someone else's branch (you mix your work into theirs and neither can land alone), and never bundle a claim with a code change.

⚠️ **Methodology rails are a hard line — read before authoring/regenerating any course content.** ZUT: one known prompt → exactly **one** target form (production direction; naturalness is *not* the tie-breaker). The **known side is a controlled language too** — never use English the learner hasn't been given. Vocabulary is **known / target / seed** — never "source". **Never generate TTS or delete generated audio without showing a plan + getting approval** (costs money / irreversible). Full doctrine: `ralph-methodology.md` + the pair-contract under `docs/pair-contracts/`.

---

## 🧭 Directions / bets   (the why — changes rarely)

- **The methodology lives in the prompt + gates, not in 70 manual rebuilds.** `zho_for_eng` is the *controlled experiment*; the principles it surfaces get distilled into the generation prompt + validation gates, then **regenerate** every course. We are not hand-rebuilding all ~70 courses. → `ralph-methodology.md`
- **ZUT outranks naturalness.** One known → one target, deterministic; many known → one target is fine (convergence pairs are a *teaching* asset, not waste). → `ralph-methodology.md` "ZUT Outranks Naturalness"
- **The known side is a controlled language.** Prompts tile from introduced glosses + a small free class (glue, inflection, NPI-under-negation, do-support) + construction licenses unlocked at a carrier's debut. → `ralph-methodology.md` "The Known Side Is a Controlled Language"
- **Better × Simpler × Cheaper (multiplicative), judged on the *learning experience*** — least action to confidence, not truth. Agents self-apply it and proceed at >90% narrative confidence.
- **Two streams, divided labour:** the speaking course is the *recombination engine*; the **listening pods** carry high-frequency zero-combination formulas (你好/谢谢 are deliberately absent from the course). Omissions there are intentional, not gaps.
- **Database-first; quality bar is zero-tolerance** (no audio that mismatches text). All voices generated at **1×**, speed adjusted in-app. Never read course data from JSON — Supabase is SSoT.
- **Per-pair rules are instances, not universals** — the pair-contract (`docs/pair-contracts/`) is the language-specific layer; free class / NPI / negation machinery are *known-language* specific. → `docs/pair-contracts/_TEMPLATE.contract.cjs`

## 🔨 To build   (claimable — one line, link the plan)

- [x] @codex-328aq 12-07 **Dan/Eleri rebuild survives swap clearing** — `cs/328-enhancement-swap-clear`: RAM/PSI guards, retryable capacity pauses and recovery tests; landing/restart still pending.

- [x] @claude-ara-gaps 08-06 **ara_lb_for_eng: the 12 audio gaps inside seeds 1–300 are filled** — 32 clips, $0.013, 0 deletions. Whole shipped zone (rounds 1–638, 14,231 items) now delivers; rounds 500–519 went 450/452 → 452/452. Also fixed `/regenerate-phrase` storing an unprefixed `voice_id` (`9f3dbea1`, deployed to watson-1). Open for a human ear: whisper reads Lebanese `رح يلتقي` in the Layla voice at CER 0.3–0.7 — on audio live since May, not on anything this run made. → `docs/ara-lb-seed-1-300-gap-fill-2026-08-06.md`
- [x] @claude-local 07-05 **Phase 8 presentations = ONE BUTTON (author→render→bind) + slot-ledger dashboard — SHIPPED to main (`fddc8c6b`), deployed to Camberley (phase8-audio + production-api restarted).** Implements `docs/presentation-authoring-redesign.md`: intro text is authored inside /generate (frozen per-language frame from `presentation_templates`; Sonnet-CLI judgment-only agent decides bare vs "as in — '<seed>'" per LEGO + FLAGs suspect content into content_feedback); readiness gate + separate text stage deleted; presentation TTS routes via resolvePresentationVoiceId (xAI clone = estate English voice, beats legacy Azure scaffold configs on eng-known); one bind helper keeps course_legos FK + lego_introductions in sync (+ component phrase FK); AudioPipeline shows the Audio Ledger (slots: in-scope/linked/link-ready/to-author/TTS-jobs/skipped) + "one button, three stages" strip + post-run authoring/flags summary. Piloted live (ben_for_eng S0139L01 bare 'sorry' / S0143L01 contextual 'earlier' — clone voice, both consumers bound, 0 flags). REMAINING (gated): `database/migrations/20260705_purge_pending_presentation_rows.sql` — delete all 11,124 pending/% placeholder rows (7 courses; 2,367 are redundant re-renders of live audio, 7,443 orphan-prone component rows) once every phase8 host runs `fddc8c6b`; then the transition branches in getAudioNeeds can go.
- [ ] **Work the S351–668 fix-queue** (Kai's old-way extension): **371 real issues** found by the 4-gate lint + 16-agent adjudication (of 1,499 raw; ~75% were stemmer/sub-gloss FPs). Real = zut_phrase **90** (synonym/form consolidations — want 要/想, open-door 把-vs-SVO, very 非常/很, help 帮助/帮忙) · known_side **1013** (CORRECTED: tense forms are real, not FPs — Tom) = tense **617** which collapse to **~7 tense-mapping demos** (`contract.knownTenseConstructions`, introduce-once-then-free) + **68 distinct untaught-word re-glosses** + 157 used-before-intro + 48 NPI · metadata_gloss **19** (把/遍) · frame **1**. **Actionable fixes ≪ flag count:** 90 ZUT + ~7 tense demos + ~68 re-glosses + 19 metadata + reorder. → `docs/course-optimization/upper-half-fix-queue.md` (ranked). Tools: `scripts/lint-full.cjs` + `scripts/build-adjudication-inputs.cjs` (this IS the template for the other ~69 old-way courses). Prerequisite gate (`methodology-encoding`) is merged to main — no activity logged against this queue since 06-15; unclaimed, owner to re-rank against the streams below.
- [ ] **[#1 NEXT] Known-language control policy for the regen prompt** — author ONLY introduced forms (each inflected form debuts as an M-LEGO component at first use, exactly as components already work). Makes the now-exact gate satisfiable at scale. → `MORNING-2026-06-16.md` §Next Actions
- [ ] **[#2] zho strict-control pass + S351–668 ZUT consolidations (90)** — introduce/restrict the flagged uncontrolled forms (NOT "7 tense demos" — that model was wrong).
- [ ] **[#3] Ratify French contract from the flags** — define constructions (going-to/`ne…pas`/question-forms/relative/clitics), make ZUT-colliding English person/number/gender-specific, re-lint to confirm collapse.
- [ ] **[#4] Re-run full strict lints** (zho S351–668 + French) — earlier full numbers were stemmed undercounts; the gate is exact now.
- [ ] **Reorder-pilot promotion** (seed-aligned zho order): serving-override + publish-path mapping so the new order actually serves. Dublin gate (June 24) has passed — **unblocked**; owner to re-rank against the queue above. → branch `course-optimization`
- [ ] **Metadata-gloss re-gloss worklist (~19 legos):** debuts that give a grammar label instead of a producible intention (把 = "object marker" → bad). → `/tmp/metadata-gloss-worklist.json`
- [ ] **Incremental / scoped TTS pipeline** — diff-scoped to seed/lego delta, idempotent, addition-safe, methodology-aware (honour `introduce:false`); stop a text tweak forcing a course-wide regen + delete. → memory `project_ssi_incremental_audio_pipeline`
- [ ] **Script View edit-flow rework** — inline edit → Phase 8 regen → auto-approved preview (clone a new `regenerate-phrase` from `regenerate-presentation`; the existing `regenerate-single` re-voices OLD text). Display fix merged (see Done archive) — confirm whether the regen-flow half landed too before re-scoping. → `services/course-builder`
- [ ] **Extend the phrase-level gates** — coverage-rule gate + 了/aspect-cue determinism gate (deferred by BSC; prompt-only for now). The phrase-ZUT gate is already wired to `/api/lego`. → `services/course-builder/lib/validation.cjs`
- [~] @claude-pod-ladder-audio 07-04 **Pod-ladder productization** — Pod Lab has converged on the unified ladder (one t·k·t·t climb, finest units → pure-2× turn; supersedes the per-sentence Stage-1-8 cascade). Next: take it from lab prototype to served product. → `feat/pod-lab` (now on `main`)
  - 07-04 FLEET DONE — all five pilots play the ladder in the Lab: hrv 207/207 groups gapped-sliced; ita 183/196, spa 199/208, fra 189/208, zho 157/205 (xAI casts: gapless-render residue plays real butted `[atom]` clips, dashed). Windows 142/142 + sentence knowns everywhere. zho's 48-group residue = xAI zh voices barely pause at cues — candidates for Azure-voice Take G or human takes.
  - 07-04 audio layer DONE for `hrv_for_eng` core pod (the slate since retired): window translations authored (`author-window-knowns`), 1,620 fine-known clips + 212 Take G takes rendered, all 212 groups sliced to ms spans in `atom_map_fine` (word-boundary/silence gates, 0 failures), Lab plays it all real. Fleet recipe = the four `tools/*-take-g*`/`*fine-knowns*`/`author-window-knowns` tools in order; repeat for the ita/zho/spa/fra core pods after the Croatian audition. Engine change (stage→playlist from atom_map_fine + ms-span slicing in @ssi/core) still open.
- [~] @claude-foldin-sweep 07-04 **Cue-library rollout** — `spa_for_eng` cue-library v1.0 closed-loop verified (8 trigger families restoring ZUT 1:1 against 23 real springs, clearance 17/6/0, zero new collisions). Next: extend the two implementation laws (sweep all surfaced gloss layers; cue inside the prompted chunk) to other pairs. → `docs/course-optimization/cue-library-v1-spa.md`
- [~] @claude-tts-backlog 07-11 **TTS backlog generation ita_for_eng + spa_for_eng — free passes first (renorm/link/clone-copy done), then approval-gated audio pass; hard ceiling $150** → ledger `tools/course-optimization/tts-backlog-2026-07-11-ledger.json`
- [x] @claude-self-explaining 07-27 **Popty self-explaining v1 — compiled explainer (second proof of 'apps ship with explanatory power'; first = ssi-learning-app 2026-07-27). Compiler + drift gate + persona packs (admin/editor/recorder + dev/agent file renders) + noticing rules.** → `docs/self-explaining-popty.md`

- [x] @claude-explainer-v15 07-27 **Popty explainer v1.5 — Docs hub folded into compiled renders (PhaseIntelligence/ProcessOverview/TerminologyGlossary/APMLSpec deleted → pack-rendered pages; glossary+APML rulings sources drift-gated) + admin 'Update docs' button (production-api `/api/explainer/refresh|pack`, live Supabase snapshot) + CI drift-gate workflow.** → `docs/self-explaining-popty.md` §6–7
- [x] @claude-rulings-howto 07-28 **Docs section dies → 'Rulings + How-to' IA (founder ruling 07-28): primary nav Courses / How & Why / Admin; /how = one surface (persona how-to + rulings incl. why-of-APML); compiled reference demotes to admin /stocktake; Seeds/Content/Pods re-home at /canonical/* under Courses; full /docs/* redirects; DOCS_SURFACE gate adapted in lockstep.** → `docs/self-explaining-popty.md` §9
- [x] @claude-qa-gate 08-05 **Course QA approval gate — no course reaches learners without a human play-through of its first X rounds (100 paid / 20 free).** Per-round sign-off recorded against exact audio revisions (a repair moves the fingerprint, the sign-off goes stale arithmetically — no hook into the repair core); cycle/round verification derived as views; flags clearable ONLY by a recorded human action or a byte replacement; claim-a-range dividing enforced by a gist exclusion constraint; publish blocked in `POST /api/production/:courseCode/status`. All 143 courses seeded honestly UNPASSED — 78 are learner-visible and unsigned; retrofit is human listening time, prioritised from the new estate view at `/qa-gate`. → `docs/course-qa-approval-gate-2026-08-05.md`, `ops/sql/20260805-course-qa-gate.sql`
- [x] @claude-vadlab-v2 07-29 **VAD Lab v2 (founder-commissioned): live contour view w/ playhead + syllable ticks; record-yourself flow (Safari/iOS) w/ tagged calibration corpus (S3 via /api/vad-recordings, chunked); experimental normalised pitch-shape track; remove human-v-TTS tempo framing (founder ruling); utterance-unit constraint into the doc. JS/python extractor parity verified; e2e chromium 3/3 (fake-mic record flow) + webkit 2/2.** → `docs/course-optimization/prosody-lab-poc.md`

- [~] @claude-vadlab-breadth 07-29 **VAD Lab breadth + clean xAI clips (four founder rulings 07-29): language search/filter in Browse; tour broadened across languages; Record Yourself featured langs = spa/fra/ita/zho (Basque stays available, not default face); lab data re-sampled for real spa/fra/ita/zho breadth; xAI VAD-Lab clips re-mastered without the acompressor hiss (additive clean variant, Kai's pipeline untouched).** → `docs/course-optimization/prosody-lab-poc.md`
- [x] @claude-948-booth-flag 12-04 **Booth Problem flag (cs #948·AO)** — every booth line gets a one-tap Problem flag with an optional note; one Problems list for Tom, Aran and Kai where the words are fixed and the line comes back through the computed re-record path.

- [x] @codex-953 12-04 **Booth microphone choice (cs #953·AO)** — Explicit mic selection, USB-first defaults, exact-track checks and full per-take settings shipped to popty.app (073468ad2). 66 tests pass; served Chromium check reproduces the disabled input before deployment and passes afterwards (simulated microphones, mocked API). Physical NEOM hardware not available to this worker.

- [!] @codex-995 12-04 **Catrin good takes stay recorded (cs #995·AO)** — #988's live redo queue verified empty, Health 217/217 saved; restart/slow-build fixes tested on cs/995-popty-stop-catrin-human-catrinll (73ce74797). Staging API disabled; runtime deployment outstanding.

- [x] @codex-125ap 12-04 **Per-human-voice Resemble option and protected nightly Dan/Eleri raw rebuild** — deployed; Dan/Eleri on, 17,558-clip cohort, guarded 00:30 London batch and 07:00 counts; live smoke 1 rebuilt / 1 held.

- [x] @codex-352 12-08 **Listening bookends through Popty's audio route** — known-slot voice, per-course role reuse and unchanged approval/spend guards; parent #340·AS. Tests written, not run; runtime deployment follows the drain gate.

## 🤔 Areas to think through   (open design — link the think-piece)

- [ ] **Big-10 semi-builds** — `X_for_eng` + `eng_for_X` for the top combinations, parallelised across agents (more tokens, not more days). What's the right fan-out + cost ceiling? → `docs/course-optimization/WORKLIST.md`
- [ ] **Listening-pod ↔ course overlap** — which early pod vocabulary (if any) should become USE phrases vs stay pod-only. Tom: "a bigger question to leave for another day" — the two-stream boundary is deliberate.
- [ ] **Pair-contract derivation for non-`eng` known languages** — the gate only runs when course-known === contract `known_lang`; each new known language needs its own free-class / NPI / negation machinery. → `docs/pair-contracts/_TEMPLATE.contract.cjs`
- [ ] **了 / aspect-cue determinism** — construction features (了 present vs absent) need a deterministic English cue so the learner always knows when it's there. → `ralph-methodology.md`
- [ ] **Learner migration on reorder** — frontier resume rule (max over completed seeds, monotone), content-hashed order snapshots, `learner_course_state`. → memory `project_ssi_learner_migration_plan`
- [ ] **deu_for_eng seeds 1–5: diagnose the quiet click artefact on the six rebuilt clips** (low priority — Tom heard it, accepted it for now, wants to know later whether it's the voices or our processing). → `docs/deu-seed1-5-click-artefact-flag-2026-08-06.md`

## 🚧 In flight / don't collide

- **`course-optimization`** (@claude-local) — reorder-pilot detailed worklist + data artifacts (order, rehoming map, suppression decisions, parked IDs). Not yet merged to main.
- **Pod lanes** — active work now lands directly on `main` via `feat/pod-lab`. `feat/pod-tts-resilience` and `feat/pod-explainer-audio` remotes exist but show no commits since 06-04 — status unclear, check before building on them. (`pods/casting`, `pods/dialogue-autocue`, `pods/registration` no longer exist — stale names, removed from this list.)

- [~] @fable-72 11-02 — **Code-elegance pass (Fable team, #72·AC)** — small behaviour-preserving commits across SPA utils/composables, production-api helpers, course-builder route plumbing; proposals page published to the surface, unbuilt.
- [~] @fable-96 11-02 — **Popty second wave (#96·AC)**: per-unit restart graph in auto-deploy (landed 83f310f) and one SPA API base + timed fetch (landed fae580d, #98·AC); open: one tested paginator (production-api/debut-practice/phrase-v4-door page-all loops) — needs a booth-idle production-api restart.

## ⛔ Blocked / parked

- [!] @tom 07-03 — **Dublin gov pitch date (June 24) has passed** with no record here of outcome. Owner to confirm whether it happened / went well and close this out (or re-open with follow-ups). → memory `project_ssi_dublin_pitch`

## ✅ Done archive   (recent shipped — groomer trims)

- [x] @claude-local 06-14 — **Methodology encoding MERGED to main** (`b41ba8d1`, reviewed): 4 gates (phrase-ZUT on the `/seed/complete` golden path, metadata-gloss, frame-coverage, known-side) + prose + pair-contract `_TEMPLATE`. phrase-ZUT made phrase-granular (Tom's call): a collision holds out only the transgressing phrase(s), never the whole seed; LEGO-level conflicts still hard-reject. ⚠️ Unverified whether the course-builder was `pm2 restart`'d on Camberley to activate it. → `ralph-methodology.md`
- [x] @claude-local 06-15 — **CLARIFIED: there is no "v2 zho."** `zho_for_eng` IS v1: **S1–350** = MVP refined toward new methodology; **S351–668** = Kai's old-course-builder extension (created 06-08/09, ungated). All draft; served = older 350-MVP manifest. The from-scratch "regenerate via prompt+gates" only applies to FRESH pairs. The `cmn_for_eng` experiment was a DRIFT (re-deriving v1's done breakdowns) — **binned**. Real lever for existing courses = GATE-AND-FIX (above), not regenerate.
- [x] @claude-local 06-15 — **GATE-AND-FIX TEMPLATE TRAVELS TO FRENCH + STRICT no-inflection rule (Tom).** Full lint on `fra_for_eng` (1652 legos, old-way); English known-side scaffold reused verbatim (known=eng); first-pass French contract committed; frame-coverage made **script-aware** (`validation.cjs`, was CJK-only). **CORRECTION (Tom 06-15): NO inflection allowance** — a known form is usable only as an EXACT introduced LEGO/component (no stemming, no tense-class, no morphology exemption). Fixed: `stemKnownGloss` now exact; removed `stemStrip` + my wrong `knownTenseConstructions` from both contracts. So French conjugation ZUT is REAL (English must be person/number/gender-specific), not exempt; known-side debt is large+real (strict samples zho 100/40, French 131/40). **Full corrected brief: `docs/course-optimization/MORNING-2026-06-16.md`.**
- [x] 06-15 — **Stage-0 explainer ladder tuner** (`feat/stage0-tuner-popty` lane) shipped and merged to main — whole-part-whole ladder, course picker, light-theme support, navbar fix.
- [x] 06-09 — **Script View: show ALL lego phrases** (removed substring gate, learner parity) merged to main.
- [x] 07-03 — **Pod Lab converged on the unified ladder** — one t·k·t·t climb from finest units to a pure-2× turn (the stage number IS the fusion level until the chunk is the whole turn, then it becomes the speed ramp); supersedes the per-sentence Stage-1-8 cascade. Merged to main (`feat/pod-lab`). Follow-on: "Pod-ladder productization" (To build).
- [x] 07-02 — **Cue-library v1.0 for `spa_for_eng` closed-loop verified** — 8 trigger families restoring ZUT 1:1, clearance 17/6/0, zero new collisions. Merged to main. Follow-on: "Cue-library rollout" (To build).
- [x] @claude-local 06-13 **zho seed-aligned reorder authored** (sayable by ~R3, seed-completion drumbeat, value-weighted yield, rehoming keeps text+audio with zero TTS) — 226 phrases authored/gated/voiced R1–700, parked draft as a parallel lane. → `docs/course-optimization/WORKLIST.md`

- [x] @codex-646 12-09 **Named-voice grants for bookends** — scoped render and link-clip permission, job #646.

- [x] @codex-150 12-09 — Resemble Enhance phone defaults and Popty backlog controls.
- [x] @codex-136 12-09 — Holmes Resemble worker + resumable Popty nightly coordinator deployed; live take 30.82s (~117/hour), sustained overnight rate unverified.
- [!] @codex-302at 12-10 **Welsh v2 approved intro media** — exact #282 carriers, clone English only, Holmes Resemble mastering; Popty live import remains a separate integration gap.
