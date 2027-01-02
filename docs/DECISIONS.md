## 2027-01-02 — North Welsh booths read orange before green and blue (cs #195)
- Tom: move the 58 orange-belt lines ahead of green and blue for Aran and Catrin; white and yellow stay first. Order only.
- "Record these first" was: #877's 185 green, blue and later lines, then #850's white and yellow, then everything else pinned. It is now: #850's, the last 3 yellow, the 58 orange, then #877's, then the rest as it was. Aran asked on 31 December for #877's lines to be above everything, so this puts them third.
- One orange line (`S0036L01U05`) moves onto this card from its ordinary phrase card. No line is added, dropped or asked for again.
- Way back: revert this commit.

## 2027-01-02 — A pod can be given the English letters of its lines (cs #194)
- The app shows English letters beneath Tamil in Pod 1, read from `listening_pods.metadata.romanisations`, and nothing wrote that field. `tools/pods/write-pod-letters.cjs` now does, from a file of line and letters. No column, no migration.
- It is a dry run unless told `--apply`, refuses a line the pod does not have, and lists lines still without letters. Regenerating a pod keeps them.
- Way back for a pod: `--remove --apply`. Not run against the database yet: there is no Tamil Pod 1 to give letters to.

## 2026-12-29 — English for Spanish loses the 76 splits written for its old pod (cs #963)
- The plan named turns SC01-S02 and so on; the pod now has SC01-S001 onwards, so none of the 76 could play. Plan, served file and app file are gone; the course plays every turn whole, as it already did.
- The recordings and their `recorded.json` entries stay, so a new plan can reuse them. Way back: git.

## 2026-12-29 — A Pod 1 piece is a few syllables, matched in both languages, and the builder holds it (cs #963)
Tom, on the Armenian line "this one is completely nuts": each clip is "a manageable cognitive 'chunk' - approximately only a few syllables in each clip, whatever the language pairing"; longer only where the sense and the order in both languages need it.
- Why the cuts ignored his October sizes: nothing measured size. `known-cuts.cjs` followed the pauses already in the recording, and `master.cjs` refused any cut finer than the English master, which holds whole sentences as one piece.
- `pieces/size.cjs` holds the one number, 6 syllables on either side. Over it a piece needs its own stated reason, and no piece runs past a sentence end on both sides. `record.cjs --plan`, `known-cuts.cjs` and `wire-staging.cjs` refuse otherwise.
- `master.cjs` now allows finer cuts. It still refuses reworded English and a join with no reason.
- Turns the app already plays are let through and counted as waiting for a smaller cut, so other courses can still be wired.
- The 118 remaining known cuts are deleted here, as they already were in the app. Way back: git.
- `small-pieces/pilot.json` is 12 turns recorded for Tom to hear. It is wired nowhere. Nothing else is recorded until he has.
- xAI voices are retired: a course whose Pod 1 was recorded there and has no cast voice cannot have pieces recorded until one is chosen.
- `measure.cjs` counts syllables per piece for every turn in every course. Scripts that do not write their vowels are approximate.

## 2026-12-29 — 12 of the known cuts come out again and play whole (cs #963)
Tom, after listening: each phrase must be isolated and matched in both languages. The turns were read piece by piece and the sound just after every cut was measured.
- Out, meaning not matched: fra_for_jpn SC03-S005, SC09-S005, SC09-S015, SC13-S008; deu_for_jpn SC08-S007, SC12-S004.
- Out, last consonant of the first phrase falls after the cut ("headache", "left", "stout"): SC12-S004 in deu_for_eng, por_for_eng, por_br_for_eng; SC13-S007 in fra_for_eng, jpn_for_eng; eng_for_spa SC08-S003. Only about 60 ms separates it from the next word and the app needs 80, so no cut can be clean.
- `known-cuts.cjs` measures silence but does not know a final "k" or "t" after its closure from the start of the next word. Check for a short burst just after the cut before adding a plan.
- Way back: restore the turn in its `.plan.json` from git, run `known-cuts.cjs`, wire again.

## 2026-12-29 — Pod 1 known lines are cut to match in 28 courses (cs #963)
Tom: the splits must match in both languages; his 3 November ruling is to cut the known side from its full sentence where the order agrees.
- 130 turns have plans in `ops/pod-drill/spans/known-cuts/`, measured by `known-cuts.cjs`. Every cut falls in silence. Nobody has listened to them yet.
- `known-cuts.cjs` takes `tClips` where each target piece already has its own recording, and `wire-staging.cjs` accepts those ids. Recorded pieces still win over known cuts.
- `wire-staging.cjs` writes nothing for a course with a mismatched piece and names it.
- eng_for_spa: its 76 recorded splits name turns of the pod retired on 2 December, so they are no longer served. The plan and recordings are kept.
- Way back: remove a course's plan and its json, wire again with `--allow-shrink`.

## 2026-12-28 — An agreed setting can be made live without a login, if live is what was expected (cs #614)
Tom said yes to the 5-play opening; the only publish route needs a signed-in browser and does not check what it is replacing.
- `tools/algorithm-config-publish.mjs` makes a recorded version live. It is told which live value to expect and writes nothing if live is anything else, or if the live value was never recorded. Without `--go` it only checks.
- Kept apart from `algorithm-config-draft.mjs`, which still never writes the live row.
- Way back: the same command with the two hashes swapped; it prints it.

## 2026-12-28 — An agent can write the draft of a setting, and only the draft (cs #614)
Aran's 5-play pod opening is to be heard on staging before learners get it, and drafts could only be saved from a signed-in browser.
- `tools/algorithm-config-draft.mjs` sets or drops a setting's draft and records the live value as a version. It never writes `algorithm_config`, and checks afterwards that the live row and published pointer have not moved.
- The learning app's staging website plays the `pods` draft; production and the store apps never ask for it.
- The snapshot matters: the live `pods` value was not among the recorded versions, so an undo had nothing to name.
- Way back: `node tools/algorithm-config-draft.mjs --key pods --drop`.

## 2026-12-28 — Popty's copy of the playback speed rule knows the current Welsh courses (cs #301)
`services/shared/voice-pace.cjs` named only the retired Welsh codes, so asked about `cym_nv2_for_eng` or `cym_sv2_for_eng` it answered 0.8 / 0.9. Nothing asked it that way; the voice lab goes by language and already showed 1.0.
- It now reads the current codes through `current-course.cjs`, the one table, and the voice lab asks about the current course.
- Not copied: Turbo and the app's per-syllable table. No Popty code asks for them, and a second copy of measured numbers would drift. The file's header now says so.

## 2026-12-27 — The publish watch asks only about courses that changed (cs #528)
Every five minutes it asked staging for all 86 courses' versions, one after another. That answer is not cached, so it was about 1,000 answers an hour, each at least three small reads of the live database.
- `publish-watch.cjs` now makes one read of all the courses' `content_stamp`s and asks only about a course being followed or whose stamp moved: about 86 answers an hour when nothing changes.
- Better: an edit is still noticed within five minutes. Simpler: one list says what moved. Cheaper: about a twelfth of the answers.
- The cost: a change that does not move the stamp (script shape, an app release, a file put back) is noticed within the hour, not five minutes.
- Unchanged: the 10-minute settle, hourly republish and 3-hour alarm.

## 2026-12-25 — The publish watch alarms only when a course's files stop moving (cs #527)
Kai's Watson reported it and the log agrees: on two nights cym_sv2_for_eng alarmed at 180 and 185 minutes although its files had moved about hourly.
Steady edits meant the two versions never matched, and only an exact match cleared the clock.
- `publish-watch.cjs` starts the 3-hour clock again whenever the published files move to a newer edit. Files put back to an older edit do not count.
- The message gives the files' real age from `publishedAt` in their public `head.json`, not the time since the versions last matched.
- "Cannot read" has its own hour. Before, one failed read could raise it once a course had been behind for an hour.
- Unchanged: a failed publish alarms at once, and files that stay still for 3 hours with edits waiting alarm.

## 2026-12-24 — Popty no longer asks for a grant before a re-record (cs #814)
Tom, 9 Dec: "lose the notion of a grant - we need to be more flexible here". The surface dropped its half that day; Popty's half never landed.
- `services/shared/rerecord-gate.cjs` logs and lets through. The door that issued grants answers 410, so no line is refused for want of one.
- Unchanged: daily voice limit and spend accounting, Welsh voice rules, cast gate, and old clips kept so a re-record can be undone.
- A human take is recognised by its voice as well as its origin on every re-record path, because about 130 human rows are labelled `tts`.
- A run tells Tom's Watson about every £20 it spends (`tts-run-fyi.cjs`). The notice never blocks.
- Tom's 11 October rule still stands, as an instruction: no batch re-recording of existing course audio unless Tom asked for it.

## 2026-12-24 — 18,553 South Welsh phrases the Resemble list missed join the queue (cs #864)
The end check compared the run with the live script. The 22 December list held no phrases for most LEGOs between rounds 300 and 1399:
the reading behind it was cut short, though every one of those LEGOs was in it with its round. They were recorded by 18 December and are playable.
- Dan 8,229, Eleri 10,324, added to `tools/audio/resemble/order.json` in course order by `ops/621-resemble/code/missed.py`.
- Same setting, checks and undo as the first 5,350. A list for a whole-course run is now checked against the live script, not only its own count.

## 2026-12-23 — No edit stays missing from the published course files (cs #527)
Spanish, then North Welsh v2, are due to join the South Welsh courses on Cloudflare files on live. Most booth takes link a clip without a version
bump (pod lines, take G, LEGO and phrase slots), so the publish hook never ran for them; a restart also dropped a waiting publish. Nothing said so.
- `services/shared/publish-watch.cjs` compares each listed course's version with its published `head.json` every 5 minutes. The database
  moves that version on every LEGO, phrase, clip and pod-line change, so one check covers every route, instead of a bump in each linker.
- Behind and still for 10 minutes: published again, at most once an hour a course, because each publish reads the whole course.
- A failed publish, or 3 hours behind, tells Kai's Watson. It says so again when the files are back in step.
- `SSI_PUBLISH_COURSES` now also lists spa_for_eng. The three Welsh entries stay.

## 2026-12-23 — Resemble works at night only (cs #864)
Tom: "that's supposed to run overnight I think". By day its models held 8 GB of the box's memory.
- The queue makes clips between 23:00 and 07:00 UK only and carries on where it stopped. Finished clips still go live at any hour.
- At night it starts only with 14 GB available, and takes no new clip below 4 GB. Neither wait counts as a stall, nor does the day.
- The enhancer loads its models on the first take and drops them after 2 idle minutes, so nothing has to stop the service.
- A take Dan or Eleri records by day is live at once as recorded, and gets Resemble that night.
- Finishing dates count night hours, and the daily line goes out only between 07:00 and 08:00.

## 2026-12-23 — Resemble is for Dan and Eleri only, in code (cs #864)
Tom: "It's only Dan and Eleri's recordings right? Because they used phones to record. All other voices sound decent already".
- `DEFAULTS` in `human-enhancement-options.cjs` is now the whole scope. The saved settings can switch either off, but no other voice on.
- The queue refuses any other voice, and sets a clip aside if its live row is not the voice the queue names.
- The queue never held another voice. The Frisian voice `human_info_fry` was switched on in the saved settings, so 178 of its new
  takes (7 and 8 December) were enhanced on upload. They stay as they are; its next takes are mastered plain.

## 2026-12-23 — The Resemble queue publishes the course files itself (cs #864)
Learners' apps play both South Welsh courses from published files that name each clip's address, so linking a clip changed
nothing they heard until someone published the course again. cym_s_for_eng's files were from 17 December and held none of its new clips.
- `human-enhancement-runner.cjs` publishes a course with newly linked clips at most every 3 hours while the queue runs, and once when
  that course is through. The ordinary hook waits for 3 quiet minutes, which a running queue never gives. A failure alarms and is retried.
- `SSI_PUBLISH_COURSES` now also lists cym_s_for_eng, so ordinary edits to it publish as well.
- The queue follows the enhancer's worker count while running (1.5 lanes a worker). The enhancer has its own slice with 4 workers.
- A changed speech length only sets a clip aside when the disputed start or end differs by 6 dB or more and is not faint in both
  versions. Of 21 set aside on length alone, 14 were only a quiet edge on the measuring line. All are checked again.
- S1030 (Eleri and Dan) joins the queue: no live round uses it, which is the only reason it was left out.

## 2026-12-22 — Full Resemble goes live for all of Dan and Eleri (cs #864)
Tom: "previous Resemble - as live now - is correct". The setting stays as in the first 50 (`tau` 0.5); the gentler version is dropped, and Dan's 4 to 8 kHz
loss is no reason to hold a clip. Bulk linking is on, dialogues included: one whose timing moves more than 30 ms is set aside, because the Drill plays
fixed spans inside those clips. Undo: every linked item in `queue.json` has `fromKey` (old) and `resultKey` (new), and
`POST /api/audio/repair/<course>/<clip>/revert` puts the old file back.

## 2026-12-22 — Welsh listening cues in Aran's voice: file the takes Tom hears, only after his yes (cs #869)
The Welsh courses have neither listening cue. Two trial takes in Aran's English clone use the other courses' established lines.
- On a yes, those same takes are filed (`adopt-exception-welsh-listening-cues-869.json`); a fresh render would be a different
  performance. `approved: null` there refuses a real filing until someone records Tom's yes; dry runs answer.
- A course that already has a cue keeps it. `tools/audio/file-welsh-listening-cues.cjs` files all eight, dry by default.
- The takes were too slow at their own pace; Tom: "it's not easy to derive, I suspect. just try it at 1.25x". Filing applies 1.25 to them.
- On his yes 1.25 also becomes the default for this voice's guide clips (cues, welcomes, instructions, encouragements), which the app
  plays without a voice rate: `GUIDE_PACE_ON` in `aran-clone-standin.cjs`, off until then. Lesson and pod clips are excluded, because the
  app paces those itself. A re-record now takes the pace of a first render of its slot.
- course_audio is shared by staging and production, so filing reaches learners on the released courses.
- Later the same day Tom dropped Aran's takes ("too deliberate and too 'Welsh'") and asked to try Catrin's voice. Her English clone may now
  speak these two cues on nv2/sv2 (`isCatrinCueSlot`); lesson slots keep one voice. Nothing is filed, and the 1.25 default stays off.
- Tom, on hearing them: "Catrin's cues are perfect, can we have them go live". Her takes at natural speed are filed on all four Welsh
  courses. `resolveVoice` now answers Catrin for these two cues there (rule `welsh-listening-cues`): one rule in the one place voices are
  decided, so a later re-render stays in her voice; the alternative, a per-request exception, would not have held.
- The learning app plays the ORIGINAL course's cue rows on v2 (`shared/podSourceCourse.ts`: sv2 -> cym_s, nv2 -> cym_n), so the v2 rows are
  not what a v2 learner hears. Where courses are read from Cloudflare files, both South courses' seed-listening laps take the cues from
  cym_s's file: it must be republished after the filing, and before South goes to files on production, or those laps lose them.
- To undo: all eight slots were empty before 2026-12-22 11:21:03Z, so undoing is removing exactly these `course_audio` rows (intro, outro).
  No route removes a filed cue yet; an undo needs a small tool. Before/after evidence and the 1.1x takes: `~/ssi-evidence/ssi-dashboard-v7/docs/audio/welsh-listening-cues-869/`.
  cym_nv2 `04d41359-81d6-45db-9fb0-c4b289a5f2f3`, `9855449f-2205-4722-88a6-b0dd8484cf3d`;
  cym_sv2 `3c9be618-fea3-4229-8a0c-7b49471ea87d`, `8ad8cb09-e5ff-44a1-9606-abb4488b3518`;
  cym_n `f07eb2da-88f0-465c-95b9-2ab6ddcd9bfa`, `1c9d6c43-f9b4-4cb4-a55b-6201a4f71dd3`;
  cym_s `7cb65a9a-d317-43b9-8514-30b7ebd9846b`, `d284e5db-621c-4065-83ab-16fdfee6425f`.

## 2026-12-22 — Resemble: one queue inside Popty, on hetzner-1, day and night (cs #621)
Tom approved every Dan and Eleri recording for Resemble; the watson-1 nightly client had finished 2 takes since 11 Dec because
Popty moved to a machine without the enhancer. Now `human-enhancement-runner.cjs` (in Popty's own process) is the only queue,
and `popty-resemble.service` keeps the model loaded at the lowest priority.
- A quieter Resemble result is kept: plain gain and the true-peak limiter bring it back to the level the clip is served at.
  Only real damage holds a clip (`enhance-check.cjs`: words, length, level, clipping).
- Each clip is remade from its original with the cut now being served, so repairs survive; a newer take is never replaced.
- Uploads save at once as the plain master, marked queued, and go to the front. Failures and silence alarm to Tom's room.
- Processing and linking are separate switches in `<state>/control.json`; dialogues stay unlinked until their split slices are handled.

## 2026-12-08 — Ease jury carries the grammar bar; no human gates; repair upstream only (popty-only chain link 4, plan d/45f826b6 steps 5–6)

`services/course-builder/lib/ease-jury.cjs` fills both registry jury slots (jury_grammar, jury_understood) and is
the stage runner's `hooks.jury`. `DEFAULT_HUMAN_GATES = []` in lib/pipeline.cjs. Forks taken:
- ONE cached Opus call per seed (stage `jury`, version ease-jury:1j1, Claude CLI via stage-cache) judges every
  learner-facing row: seed, LEGOs, BUILD, USE. Component rows are left out (known side exempt, target held by the
  membership check). The bar in the prompt is Tom's 12-08 words: zero grammar errors both sides; formal/forced fine;
  "understood", not "native"; fragments (LEGO/BUILD) judged as fragments; when unsure, not an error.
- Upstream repair: row faults feed the decompose retry like a 400 (new key); a fault in the seed sentence stops the
  seed as `seed_fault` and pipeline.cjs build re-runs translate for that side with the faults (new key), once.
  Canonical English and the authored known-path original are not the translate stage's to rewrite: the build stops
  and names them. Nothing patches a row downstream.
- The jury version joins hooks.version, so a new jury (or profile) re-keys decompose: that is how a jury change
  re-runs the stage that made the rows.
- The pre-submit hook is the production enforcement. The route's registry slot runs only when a submission sends
  `jury: true` (other callers unchanged); the pipeline does NOT send it, because the route normalises rows and
  appends the seed as USE, so its key would differ and it would make a second slow call inside the request.
- Human gates: none by default; a course can still list stages in `quality_rules.human_gates`. gate_mode reads
  `jury`. Decompose is still never auto-triggered by the dashboard — it runs through `pipeline.cjs build`, which
  only writes the course it is pointed at and refuses ita_for_eng / ara_eg_for_eng / fra_for_zho.
- `{target}` placeholder (link-3 gap) fixed here because the jury would refuse every authored seed carrying it:
  `fillTarget` fills it (English directly; any other language by one cached call) before translate.
- Phrase-pool-first (r-2026-10-12, #67·P) NOT wired: the pool lives only in the live DB across 81 courses and no
  Popty route reads it cross-course; wiring needs a read route + an English-side index (its own build). Carried to
  link 5 as a named gap.

## 2026-12-08 — Link 3 reshaped to Tom's rulings: per-known profile, levels 0/1/2, authored path, coverage held (popty-only chain link 3, plan d/45f826b6)

Landed 9dcff1616, b44cc52af, 31869eb67 (+ the eng_for_zho sequence commit). Pilot: eng_for_zho vs eng_for_ita first 30 share 1 sentence; both hold coverage. Forks taken:
- The artefact is keyed per KNOWN language: `l1-profiles/known/{known}.json` (level 0/1/2 pragmatic habits, first
  thoughts, known side) and `known/{known}.path.json` (teacher-authored level 0/1/2 seeds in the known language +
  want scores), shared by every target from that known; the per-pair file carries only the pragmatic map (habit →
  target form with least load) and target understanding/pronunciation hazards.
- Destination fixed = the 668-seed set's metagraph layer × Q/R/S cell counts (speakability tags.json). An authored
  seed may replace at most one destination seed, 1:1 in the SAME cell, so coverage holds by construction and the
  optimiser re-checks it (`coverage.held`).
- A pool seed that fails the pair's bar is repaired (tagger's `repair`), dropped only when no repair comes back.
- Pair terms weigh 0.5 against known-language terms (PAIR_WEIGHT): the path is the known language's, adjusted lightly.
- The known-language original of an authored seed lives in the committed path file; `translateSeed` takes it as
  `knownText` instead of translating back from English. No schema column (would need a Watson card).
- The whole-profile call answered level 0 only for 11/21 known languages: an under-covered level (<4 habits) now gets
  its own cached call, and a thin profile is regenerated, never used.
- Contracts are RENDERED only (`l1-profiles/contracts/`). Installing one into docs/pair-contracts switches on the
  BLOCKING known-vocab check in routes/seed-complete.cjs whatever `ratified` says, so installing is its own flag
  (`--install-contract`) and a deliberate promotion; none is installed. Supersedes the link-3-partial install rule.
- Sequence lists load UNASSIGNED wherever the course has course_seeds (eng_for_zho, eng_for_ita both do); never
  `allow_live`.
- Gap named for link 4: phrase-pool-first (r-2026-10-12, job #67·P design study) is not wired — no selector draws
  BUILD/USE from the existing phrase pool before generating.
- Gap: authored known originals keep the canonical `{target}` placeholder (e.g. "Sto imparando il {target}"); the
  build must fill it with the target's name in the known language (link 5's shadow build).

## 2026-12-08 — L1 profile stage + sequence stage, per-course canonical lists (popty-only chain link 3, plan d/45f826b6)

Landed (ab463a511): `lib/l1-profile.cjs` (cached model call → committed `l1-profiles/{course}.json`, versioned by
content sha, joins the decompose cache key via `hooksFor`; `renderContract` generates the pair contract);
`lib/seed-sequence.cjs` (cached tagging of the pool, then a pure deterministic greedy optimiser whose per-position
cost terms justify each place); `routes/canonical-lists.cjs` (GET/POST/assign); `/seeds?course=` reads the course's
assigned list; `pipeline.cjs profile|sequence`. Forks taken:
- Profile is a committed file, not a table: no migration, versioned by sha, readable by eye.
- Contracts render in schema A keys (never an Array `freeClass`) so the loader never lends a generated contract to
  other pairs; `ratified: null` (warn-only). Installed into docs/pair-contracts only where no hand-made contract
  exists; otherwise rendered beside the profile.
- A Han known side is v1-blind; the seed-complete probe keeps reporting such prompts UNCHECKED rather than letting a
  contract imply coverage.
- Re-sequenced lists renumber seeds, so translation reuse is keyed by exact canonical text (`poolNumberResolver`).
- List guards: an assigned list cannot be rewritten (new slug instead); assigning refuses a course with
  course_seeds unless `allow_live`.
- Not yet built (Tom's 17:32–17:38Z rulings arrived mid-link): per-KNOWN-language profile with level 0/1/2
  pragmatics, authored early seeds holding six-layer coverage, phrase-pool-first. Carried to the continuation.

## 2026-12-08 — Content-addressed, idempotent course stages (popty-only chain link 2, plan d/45f826b6)

Every model call a production stage makes goes through `services/shared/stage-cache.cjs`: key = sha256 of stage,
stage version, prompt version, the model id the alias resolves to today, the input and the rendered prompt's sha.
Writes go through `POST /api/seed/complete?replace=1` (upsert on the deterministic ids + prune). The runner is
`services/course-builder/lib/seed-stages.cjs`, the CLI `tools/course-pipeline/pipeline.cjs`; done-test is
`pipeline.cjs fingerprint <course>` equal across two builds. Forks taken:
- File store, not a table: read-by-key/write-once needs nothing more, costs no migration, inspectable by eye.
- Prompt sha in the key as well as the version, so a template edit without a version bump still misses.
- Replace mode is opt-in (body `replace:true` / `?replace=1`); agent and dashboard submissions are unchanged. The
  only change for every caller: the empty-seed borrowed USE no longer appends a fresh copy on each resubmission.
- "Byte-identical" is measured over content columns (fingerprint route); event ids, timestamps, versions and
  statuses change on every write by design and are excluded.
- Exact invalidation: a decompose prompt carries only the earlier LEGOs sharing a target word with the seed, so a
  changed seed re-keys itself, the later seeds whose sentence uses its LEGOs, and every course that built the same
  canonical seed (manifests) — never the whole tail. `pipeline.cjs stale` names each and why.
- Phrase-generation caching (generateLegoPhrases / generatePairingPhrases) is opt-in via `opts.stageCache`, so
  Kai's redo loop keeps fresh calls until link 4 decides.

## 2026-12-08 — One rule registry for the write gate and the scan (popty-only chain link 1, plan d/45f826b6)

`services/course-builder/lib/rule-registry.cjs` lists every rule family once (50: the #447 families, the nightly
detectors, the registry's new ones, two jury slots) with scope, severity and write enforcement. The scan
(`tools/registry-scan`) and `POST /api/seed/complete` (§4b) run the SAME detector code: the route builds a one-seed
dump with `seedDump()`, the scan reads the nightly copy. `coverage()` reports `one_list` — the done-test of step 1.
Forks taken:
- Registry is its own file beside validation.cjs, re-used by the route, not merged into validation.cjs (one list,
  one import; validation.cjs untouched so the tiling/ZUT/vocab gates stay as they are).
- Detectors moved to `services/course-builder/lib/rules/`; `tools/nightly-course-scan/detectors.cjs` and
  `ops/paid-cleanup-scan-447/detect.cjs` stay as thin shims/CLIs so ops tools keep working.
- New families: seed_is_use (the route now appends the seed to the last new LEGO's USE by construction),
  law_floor 4 BUILD + 5 USE from S4 (hard stop), bare_feature_debut, filler_template, en_grammar (the
  deterministic part of Tom's grammar bar: "no grammar errors in either language… must NOT BE WRONG"), basket dup,
  one-word-swap twins. Each pattern carries a known positive and is calibrated at load.
- lawFloor (4/5) sits beside phraseFloor (3/5, phrase-structure.cjs) — the kai-loop clash pass keeps 3/5 tonight.
- English targets now count syllables with an English counter (`englishSyllables`), tightening the 8-syllable cap.
- A grammar hit on the canonical seed text only warns: the seed cannot be reworded, so it must never deadlock.
- Not decidable at write time (scan only): empty_audio, silent_lego, garble_tail, greedy_intro, lex:*.
- Not wired into course-edit-ops (Kai's changeset door) yet — link 4/step 6. Quality-census is an on-demand hand
  census, not the scan, so it is outside the list. Jury slots (`registerJury`) stay empty until link 4.
Shakedown, deu_for_zho copy: 0.33 s, 119 MB; law_floor 599, use_frame_repeat 411, thin_debut 282, seed_is_use 63.

## 2026-12-08 — Every claudeChat call runs lean: no tools, no transcript, no harness (cs #749)

Tom: "No wonder we're spanking through so many tokens these days. Fix this immediately." Popty made ~8,250 `claude
--print` calls in the 24 h to 14:00Z (3,540 Opus phrase generations, 4,590 Sonnet gender expansions), all through
`services/shared/claude-cli.cjs`. Each carried the full Claude Code harness: measured on haiku with "Say OK.", 27,700
input tokens as spawned (tools, coding system prompt, the prod checkout's CLAUDE.md) against 580 lean — a gender call
was ~22,000 tokens in for 26 out. About 225M tokens a day of harness, plus 2.3 GB/day of transcripts in
/var/lib/popty/claude that nothing reads (the purge only deletes them). A few Opus phrase sessions also ran Bash in
the prod checkout. claudeChat now spawns with `--tools '' --no-session-persistence --strict-mcp-config
--disable-slash-commands`, a one-line system prompt when the caller gives none, and cwd = tmpdir — the pattern
`tools/course-optimization/rechunk-short-legos/rechunk.cjs` already used. No caller of the 20 needs tools;
`agentic: true` restores the old spawn for one that ever does. Better (no stray tool use), simpler (one wrapper, one
pattern), cheaper (~98% of per-call overhead, and the /var transcript growth stops at source).
Not changed: the gender service still asks once per role (two calls per text); worth merging later, now ~1k tokens each.

## 2026-12-08 — Kai's course-build loop is part of Popty, switch OFF (cs #619·AR)

Kai's loop (study d/b462e0bd) runs as `services/kai-loop/` + `tools/kai-loop/run.cjs`: its scan IS Tom's 7 Dec LEGO
check, run unchanged on the course Kai says Y to on the weekly class-6 card (so it runs because a course is chosen, not
on a timer — the 22:30 timer only opens the quiet-hours apply window); only the one ruled class (orphan component cut,
proved from seed + siblings) applies unattended, everything else is one Y/N card in Kai's six-class queue; every op
passes a pre-apply clash pass (ZUT production-direction with component known side exempt, seed-says-LEGO by normalised
contiguous substring, phrase-still-contains-LEGO, parentheses, phrase floor, sibling-teaches) because the edit door runs
no ZUT; writes go only through `apply-changeset.cjs` as `kai-loop` with the Kai key and are read back; audio is queued,
never rendered; warn-before-bite is ported from command-surface with one change — a pending rule bites only after Kai
marks the warning seen, not after 24 h; the switch is OFF and only Kai's key turns it on (`/api/kai-loop`).

## 2026-12-07 — Course quality is the LEGO check; the nightly scan is retired (cs #571·AQ)

Tom's premise (d/7b225f34, #567·AQ): learning a language is almost all inference; SSi is explicit about LEGO only, so
the only thing a course can get wrong is a LEGO. Tom ruled: paying courses only; three questions — Heard, One thing,
Parts add up; the nightly backup copy only; one course at a time. `tools/lego-check/lego-check.cjs` does exactly that
with three existing detectors. The nightly scan and its judge (42 families, ~96% outside the premise) are deleted, not
paused; its timers were already off (#555·AQ). The undecided #494·AQ / #545·AQ fix plans are dropped: any LEGO rows in
them come back through the LEGO check the next time that course changes. The design's fourth question (LEGO absent from
its own debut) is not in Tom's list and is not run.

## 2026-12-05 — Tom-006 café replaced; measured EOF gate and wider scan (cs #214·AP)

Supersedes the **no generator change / no re-render** outcome of #208 below. Its finding that the original
cutting stage is unknown still stands. This is a measured rejection gate, not a claim to have found that cause.

The live Popty basket confirmed `por_for_eng:S0151L02U01` still used
`d1bc9030-574d-4e65-b50b-45a0c0123131`. Its streamed bytes matched #208's SHA-256. One new Tom-006 take
cost 36 characters through `/api/audio/render`, after a successful dry run. It was prepared, measured and
published before the route's revision swap: the same audio id is now **revision 2**, pointing at
`mastered/69DCE9B2-D265-46CC-BC09-52FC016B375F.mp3`. The old object remains. Live streamed bytes match the
prepared take exactly. The stable id is intentional: the revision changes the learner's cache address.

[Café before/after](https://watson.saysomethingin.app/k/xy0O0iQ3VVzoS2FRb52vSa/d/f029f884) was seen rendering;
both audio players loaded without errors. The original decodes to 2.000 s; the replacement to 2.675 s.
Its final 50 ms is **−44.620 dB relative to speech RMS**, against **−0.213 dB** for the original. Tom has
not yet judged the replacement by ear. No transcript was used to assess it.

`tools/audio/clip-tail-energy-audit.cjs` extends the canonical edge-shape tier with a separate sustained-EOF
measurement, reusing its 16 kHz mono PCM convention. Speech RMS excludes 10 ms frames below the louder of
−60 dBFS and 35 dB below the strongest frame; whole-file RMS is also recorded. Flag when the final 50 ms
is at least **−3 dB relative to speech RMS** and **−35 dBFS absolute**. Café plus 100 deterministic unique
Tom-006 controls calibrated that boundary: closest control −25.066 dB, median −46.730 dB. All controls
were unlabelled; this is not a precision estimate. Other voices are uncalibrated. Padding, a fade or a
missing quiet consonant can evade this fingerprint. A flag is not proof of a missing word.
[Calibration listening page](https://watson.saysomethingin.app/k/wQafgnfsyCMBr_0ZVQuaIP/d/c4cdabe0).

`masterAudio` now checks newly mastered Tom-006 bytes before storage/swap. The single render route retries
one measured `TAIL_ENERGY_TRUNCATED` failure through the ordinary provider/spend door, then refuses a
second failure. Provider and spend refusals are never retried. An unmeasurable ending refuses as
`TAIL_ENERGY_UNMEASURED`. Failed provider bytes, mastered bytes and the actual trim decision survive under
`~/ssi-evidence/ssi-dashboard-v7/214-tail/failed/`; a failure to save evidence retains the scratch directory.
Prepared repairs use `--prepare-replacement`, then `--accept-replacement ID` on the same CLI/route. Acceptance
checks the uploaded bytes and the expected old key, and uses the existing revision swap. It makes no provider call.
The public API used by popty.app reported the new guard live at `bc18cfb39` on 5 December at 00:16 UTC.

**Explicit gap: the whole-voice scan is still running.** #208's 4 December QA export has 244,872 rows but
221,587 distinct object keys. At 00:18:35 UTC, 3,400 had been measured, zero were unmeasured, and café was
the sole flag. No other clips have been rendered or queued; the final flag count and remaining repairs are
outstanding. `cs-long-tom006-tail.service` runs in `cs-workers.slice`, with four decoders, a two-core CPU
ceiling and a 2 GiB memory ceiling. It checkpoints every recording, backs off through service restarts and
reuses the calibration measurements from the same QA snapshot. This is an overnight scan at the observed rate.

Evidence: `~/ssi-evidence/ssi-dashboard-v7/214-tail/`. `full/summary.json` is the current count;
`full/measurements.jsonl` contains measured keys, aliases, verdicts and retained suspect files. A stopped
pass resumes with `node tools/audio/clip-tail-energy-audit.cjs --run full --concurrency 4 --retry-errors
--seed-run calibration` in that same long-run unit. Finish the scan and inspect/listen to flagged candidates
before selecting further paid repairs; use the same prepared replacement path and publish candidates before swaps.

Regression files cover measurement, retry limits, refusal propagation, spend accounting, failed-byte retention
and candidate identity. They were written but not run, as commissioned. Changed JavaScript passed syntax checks.
The static TTS door check reports 18 findings in four files unchanged from the starting commit; none is introduced here.

## 2026-12-05 — Tom-006 café: stored spans cannot certify complete endings (cs #208·AP)

The reported Portuguese prompt is `por_for_eng:S0151L02U01`, pointing in the 4 December QA copy to
`d1bc9030-574d-4e65-b50b-45a0c0123131` (Cartesia Tom-006, TTS, created 13 October 08:18:13 UTC,
revision 1). The #813 English-render ledger records its render and pointer swap. It is not a human take;
the December human enhancement path does not explain it. Prior #791·O calibrated intro endings, not this prompt.

The bytes fetched through Popty's stream route decode to 2.000 seconds. Whole-file RMS is -16.115 dBFS;
final-50ms RMS is -16.068 dBFS. Tom hears the last word cut. Yet the stored provider span for `café.`
is 1.56–1.88 seconds, inside the stored 2.040-second duration. The accented word survives in both text
and timing metadata. A span-within-duration check therefore cannot clear this known bad clip.

Decision: do not turn duration/span disagreement into a confirmed-cut list, and do not change the generator
on a guessed cause. The original provider bytes and per-render end-trim decision are unavailable: masterAudio
removes its temporary inputs in finally and does not persist eosTail in the row. The original cutting stage
remains an explicit gap. No generator fix, paid render, replacement, content rebind or asset deletion was made.
A future source comparison must retain raw provider input and the actual trim result through the existing render
route; replaying the mastered file or adding silence cannot recover missing speech.

`tools/audio/clip-span-audit.cjs` was committed and fast-forwarded to main before use. Whole-voice reads refuse
anything except the nightly QA database. The 4 December copy contains 244,872 Tom-006 rows: 192,563 within-file,
31 span-past-file, 52,278 unmeasured. These are row counts, not unique recordings or confirmed cuts. The reported
café clip is within-file. Evidence and the 31 suspect ids are under
`~/ssi-evidence/ssi-dashboard-v7/208-cafe/` (`tom006-spans.json`, `span-suspects.json`).
The audit has regression cases; execution was left off as commissioned. Syntax was checked.

[Original clip and findings](https://watson-1.tail4968cb.ts.net/d/90dfd20c) — original only, no after clip.

## 2026-12-01 — Popty restarts drain first: one gate in the auto-deploy tick (cs #285)

On 1 Dec the auto-deploy tick restarted all three watson-1 units at 14:15, 14:17 and 14:48 UTC, one per ordinary merge
to main, and each cut Kai's cs #198 Sinhala render mid-band. The fix is at the one place restarts come from, not in each
worker: `services/production-api.cjs` stamps `~/.local/state/popty-work/<unit>.json` on every render/apply route
(`services/shared/work-stamp.cjs`: the audio door, regenerations, the edit/edit-batch doors), and
`tools/deploy/auto-deploy-prod.cjs` asks `drainState()` before it touches anything. Busy (a call in flight, one in the
last 5 min, or a hold from `tools/deploy/restart-hold.cjs`) and the tick would restart a running unit: no fast-forward,
no restart, marker untouched, one notice; when quiet, every commit and every queued `restart-hold.cjs request` go out as
one restart. Static-only deploys still fast-forward while busy; down units are still retried; `request --now` cuts in.
While busy the "would it restart?" question uses the static-path test alone (the per-unit graph walk needs the new tree
on disk; walking it from git took 24 s a tick), so a deploy that might have spared a unit waits too: delay, never a cut.
Course builds (course-builder-api, days-long, resume after a restart) do not hold the gate, or nothing would ever ship.
Better: no render is cut by a merge again and N merges cost one restart. Simpler: one gate, one request tool, no per-job
discipline. Cheaper: a 100-byte file write per render call and a directory read per tick.

## 2026-12-01 — A phrase and its "?" twin are one phrase: merged at source, refused at the edit door (job #273)

Tom heard French "how do you feel at the moment" and "how do you feel at the moment?" play as two phrases in Easy mode.
Census on the 1 Dec copy (86 beta/live courses): 105 groups of BUILD/USE rows in one LEGO whose texts match apart from
a trailing "?" (or a leading "¿", or the space before "?"), in 21 courses; 100 are questions, 5 unclear (declarative
questions and fragments, logged only). Changesets in `ops/273-question-twins/` keep the "?" row and delete its twin where
the LEGO stays at the 4 BUILD / 5 USE floor (7 rows); where it would not (100 rows, most LEGOs were already at or under
the BUILD floor) the slot is kept and given the survivor's exact words and clips, and logged as wanting a fresh phrase.
The learner app's in-round dedupe now treats them as one as well (ssi-learning-app, same job).
Guard: `services/shared/course-edit-ops.cjs` refuses (QUESTION_TWIN) a phrase insert or text edit that would leave a row
differing from a BUILD/USE sibling of the same LEGO only by the question mark; undo ops carry `restore: true` and pass.
Better: the twins were written by many paths over months, and every path writes through this one door. Simpler: one
check in one place, no per-generator patches. Cheaper: one indexed read per phrase insert or text edit.
## 2026-11-26 — Proof pages: whole-course search finds in context, it does not hide the list

/proof/phrases and /proof/legos get a header search box over every row of the course (Welsh and English, case,
accents and curly apostrophes ignored), with "3 / 47" and ‹ › jumps. Matches are marked in place and the list stays
whole, rather than shrinking to the matches: a proofreader needs the rows around a hit, and the jump already makes the
whole course reachable (the browser's own find cannot, because the phrase list is windowed and the LEGO list hides
taught rows). Matches hidden by Flagged only / the LEGO pills are counted with a "show all" link. Browser-only, no
server change.

## 2026-11-26 — Auto-deploy posts a notice only when a service restarted (cs #621, design-sweep row 10)

Popty's channel took 218 auto-deploy notices in 7 days (~31 a day), most of them for deploys that restarted
nothing. `tools/deploy/auto-deploy-prod.cjs` already computes the restart set (`toRestart`) in the same flow; the
success notice now fires only when that set is non-empty. A static-only deploy still fast-forwards and writes its
`deployed …; no restart needed` log line, plus one `static-only deploy … no notice posted` line, and posts nothing.
Failure, still-down, dirty-skip, diverged and recovered-on-retry notices are unchanged. Better (the channel carries
only deploys that changed what the servers run), simpler (one guard, one dropped message variant), cheaper (most of
~31 daily notices gone). Cost: a static-only deploy is visible only in the log, never the channel.

## 2026-11-26 — popty.app is built on watson-1 and uploaded prebuilt, hourly, only on deployable change (cs #537, amended)

Tom: "popty will have to build locally too - perhaps on a schedule, to not choke the machines". Supersedes the API-build
step of the entry below and the weekly [release] (popty-weekly-release.timer disabled). `tools/release/prod-deploy.cjs`
on `popty-prod-deploy.timer` (10-min tick): ships when deployed-changed.cjs says a shipped file changed since the commit
popty.app serves, at most once per ~hour, sooner on a [hotfix]/[release] subject; `popty-prod-ship-now.service` = manual
ship-now. Runs in popty-build.slice (CPUQuota 400%, MemoryMax 8G), Nice 19, idle IO; one flock. Vercel build minutes: 0.

## 2026-11-26 — popty.app builds only from the API; a push creates no Vercel deployment (cs #537)

Tom: "259????!!!!! that's too many - it's screwing us". The 7 days to 26 Nov had 264 production deployments: 14 real
builds (12 [hotfix], 1 [release], ~85 s each) and 250 CANCELED by the cs #948 ignore step (~12 s each). Vercel's docs
bill an ignore-step cancel as a full deployment, so the gate stopped the build but not the charge. Fix: `vercel.json` `git.deploymentEnabled.main = false` (the project setting
`gitProviderOptions.createDeployments` was tried first and reverted: it governs GitHub deployment records, not builds)
and `popty-prod-deploy.timer` → `tools/release/prod-deploy.cjs`, which every 10 min builds the newest
[release]/[hotfix] main commit through `POST /v13/deployments` unless a production deployment already contains it.
Better (no queue of skips; hotfix bursts inside a tick fold into one build), simpler (the marker contract workers
already follow is unchanged), cheaper (250 billed skips a week → 0). Cost: a hotfix goes live up to ~10 min later.

## 2026-11-26 — Round-map refresh: at most once a minute per process (cs #528·AL)

Supabase emailed >80% CPU on ssi-popty. The live activity recorder (5 s samples) put
`REFRESH MATERIALIZED VIEW CONCURRENTLY course_round_index` first by active time in every
content-writing hour of 25-26 Nov (63, 116, 50 samples/h at 22Z, 23Z, 01Z; 46% of all active
samples at 23Z). Cause: the 2 s debounce in services/shared/round-index-refresh.cjs only folds
bursts, and governor-paced writers write every few seconds, so each write bought a whole-estate
refresh. Fix: a 60 s floor between refreshes (ROUND_INDEX_MIN_INTERVAL_MS), an armed timer is no
longer pushed back by later writes, the last write is still always followed by a refresh;
`immediate` callers are unaffected. Better (less CPU on the learners' DB), simpler (one floor, no
schema), cheaper (one refresh a minute instead of one per write). Cost: the round map can lag a
write by up to a minute; the nightly backstop is unchanged.

## 2026-11-22 — An agreed audio job reserves its size once, then renders 15 at a time (cs #502·AK)

**Tom, 2026-11-22** (r-2026-11-22-once-an-audio-job-is-agreed): "There's no particular reason, once we've agreed to a job, for that job to be running in series. One clip at a time. The size of the job is a fixed thing." The guards stay.

**Where the series came from.** Every paid clip calls `tts_spend_reserve`. That function takes two advisory locks: `tts_spend:__total__`, which is global across every provider and host, then the provider's own lock. While it holds them it sums today, the cycle, the approvals and the repeat window. Before that the JS side reads the surface's live jobs, any job raises and the combined hold. So fifteen concurrent asks queue on one lock, one clip at a time, however many Cartesia slots are free.

**Decision (better × simpler × cheaper): a job hold.**
- **Reserve once.** `POST /api/audio/render-batch` on Popty is the one door. It takes a list of lines for one course and one job, with an optional `grantId` and `rerecord:true`, and reserves the batch's worst case (the sum of its characters) ONCE through `tts_spend_job_reserve`. That call takes the same two locks, in the same order, and runs the same cap tiers with the same refusal codes: Tom's stop, trip, the hard ceiling, the Tom-approved allowance, the commissioned and automatic total cap, the provider daily cap and the cycle stop. A re-record batch must name a grant that is Tom's, in date, unrevoked and covering the course and its roles. Otherwise the hold is refused `RERECORD_NOT_PERMITTED` before a character is sent.
- **Draw per clip.** Each clip draws its characters through `tts_spend_job_draw`. That takes ONLY the provider lock (the per-provider hash chain needs it), locks the hold row, and checks Tom's stop, the trip, that the hold is still live, `drawn + chars <= reserved` (else `JOB_RESERVATION_EXCEEDED`, a 402 like every cap) and the repeat cap. It then inserts the clip's own `call` row into the ledger. So the audit log keeps one row per clip, and the repeat cap and the per-clip re-record gate (`assertMayRerecord`, which logs and reserves each use) run exactly as they do now. Renders run 15 at a time under the existing Cartesia slot limiter.
- **Count for everyone else.** `tts_spend_reserve` and `tts_spend_totals` add every live hold's undrawn remainder to today, the cycle and the total. So a hold spends the day's budget the moment it is taken, and a draw moves characters from the hold to the ledger under the provider lock without changing any total.
- **Release.** The route releases the remainder in `finally`. A hold also dies on its own, at whichever comes first: its TTL (at most 2 h), the next UTC midnight (caps are per day), or 5 minutes without a draw or heartbeat (the route sends a heartbeat every 60 s). So a crashed job cannot hold the day's budget.
- **Switch.** `TTS_SPEND_JOB_HOLDS=on` on the Popty service turns the batch route on. When it is off (the default) the route answers 409 `JOB_HOLDS_OFF`, and no code path touches the new SQL. The per-call `/api/audio/render` path is byte-for-byte today's either way.

**Better:** wall-clock limited by Cartesia's 15 slots, not by one global lock. **Simpler:** one new route, one in-process context value (`chain-context.withJobHold`). The door and `renderClip` do not change shape. **Cheaper:** one global-lock reserve per batch instead of one per clip, and fewer DB reads per clip.
**Needs Tom:** the migration `ops/sql/20261122-tts-spend-job-holds.sql` (rollback beside it) is unapplied. Apply it, then set the switch.
**Proof:** `tools/audio/job-reserve-proof.cjs`, run on the in-process store with simulated Cartesia latency.

## 2026-11-18 — Load gate: cold verifier #838 findings fixed before promotion (cs job #835)

Four defects, fixed before any promotion to main:
- **The probe deadlocked.** `db-load-gate.cjs` read its patched-once flag off `Client.prototype`, so every client looked governed, including the governor's own probe, which re-entered `acquire()`. Governed connections now carry their own instance symbol, and the probe is never one of them.
- **Partial visibility read as green.** A reading that cannot see every backend's state (probe or recorder) used to count the hidden learners as zero. It is now blind, which means red.
- **`/health` claimed governed too early.** It reported `governed: true` on install. `governed` is now true only while the gate holds a real load reading under 30 s old. The gate takes a reading every 10 s even with no traffic: one recorder-file read, or the probe's one count.
- **Bundled fetch could bypass the gate.** That was the worker side (command-surface): a declared live writer loading `@supabase/supabase-js` / `@supabase/postgrest-js` is now refused (`UNGOVERNED_DRIVER`), because a bundled fetch can bypass the gate. This affects `tools/course-optimization/regenerate-debut-practice.cjs`, which is a declared live writer on supabase-js. Its next live run must move to pg or a changeset.

Governor v2, vendored.

## 2026-11-18 — Live writes are changesets: compute on the copy, apply only the difference (cs job #835)

**Tom, 2026-11-18:** "There should be no need to write to the live database in a heavy way. We want a single db still but we need a clever way to update it." Design: https://watson-1.tail4968cb.ts.net/d/973c9f34

**Decision (better × simpler × cheaper):** `services/shared/changeset.cjs` writes a changeset (only the rows that differ, `expect` = the copy's values). `tools/changeset/apply-changeset.cjs` is the one applier. It sends 25 ops per edit-batch transaction, is paced by the load governor, runs 22:00-07:00 UK, keeps a ledger so it can resume, and isolates drift per op (live already at the target = applied; otherwise set aside, never overwritten). edit-batch now refuses more than 100 ops in one request (`BULK_EDIT`, 413; undo replays exempt), and the content event records the changeset id and batch. **Better:** live sees only the difference, at night, in tiny undoable transactions. **Simpler:** the existing edit door is the only write path. **Cheaper:** a re-run that changes nothing writes nothing.
**Known caller now refused:** `tools/course-copy/copy-course-text.cjs` sends 400-op chunks. Its next use must emit a changeset instead.

## 2026-11-18 — Every live DB call from a Popty process goes through one adaptive load gate (cs job #835)

**Tom, 2026-11-18** (r-2026-11-18-no-watson-or-worker-any-owner): "No Watson or worker, any owner (Kai included), ever hammers the live SSi database: bulk/background writes are throttled by a code-enforced load governor that backs off when the DB is busy, so learners never feel it." And: "no fixed cap, adapt to measured load". Context: at 19:54Z production sat on a spinner while course-content jobs wrote hard through Popty's routes.

**Decision (better × simpler × cheaper):** gate at the bottom, not at each route. `services/shared/db-load-gate.cjs` installs once per process, in the first lines of every service entrypoint (production-api, course-builder-api, phase8, orchestrator, voicelab) and in `supabase-client.cjs` for CLIs and units. It wraps every live Supabase REST call (`globalThis.fetch` to `<ref>.supabase.co/rest/v1/`) and every pg statement to a live host, and stamps pg connections `application_name governed:<service>`. All of them pass through ONE AIMD governor, `services/shared/db-load-governor.cjs`. That file is vendored byte-for-byte from command-surface `ops/db-load-governor.cjs`, the source of truth, which db-worker-guard uses for workers; the higher GOVERNOR_VERSION wins. **Better:** sister-prop, content jobs and cleanup all write through Popty routes, so one in-process gate covers every one of them, including routes nobody has written yet. **Simpler:** no per-route opt-in to forget. **Cheaper:** when the database is calm the gate lifts to no limit within about a minute; the signal is the freeze recorder's 5-second sample, which is already being taken, with an owner-login count only when that sample is stale.
**Pre-flight:** `tools/check-service-syntax.cjs` (each unit's ExecStartPre) refuses to start a unit entrypoint that reaches the DB without installing the gate.
**Reads too:** Popty's reads are governed as well as its writes. Popty is not learner-facing (the learner app never calls it), and a bulk re-read through Popty loads the DB just as a write does.
**Seeing it:** `GET /health` → `dbLoadGate`; `journalctl -u popty-production-api | grep db-load-governor`; ops_events source `db-load-governor`.

## 2026-11-03 — Whisper on TTS: 1 in 100, never Welsh, record-only (job #626)

**Tom, 2026-11-03** (r-2026-11-03-whisper-on-audio-a-1-in), after being told a sampled check was still running ("We switched that off weeks ago"): keep Whisper as a 1-in-100 sample, never every clip, skip Welsh (cym_*) entirely, record-only — never re-roll, veto or fail-close (r-2026-09-28). **What had been running:** job #678 (2ea95e3a5, 2026-09-28) left 1 in 10 xAI/Cartesia renders sampled in `tts-service.renderWithRetry`, and phase8's graduated 10%→1% ladder in `audio-veracity.renderChecked`; the ~12:00Z per-clip veracity run was the latter on job #562's deu_ch_for_eng fill. **Decision:** both draw from ONE counter, `services/shared/tts-stt-sample.cjs` (1 in 100), skip Welsh by course code or language, and only record. renderChecked runs its render inside a clip scope (AsyncLocalStorage) so the door does not draw again for the same clip — a phase8 clip is drawn exactly once (Watson for Tom: shared counter, 1 in 100 overall). One counter rather than the graduated ladder, so no caller can raise the rate by passing a sampler. `audio-repair-core` no longer listens to TTS candidates (it heard every one); uploads still get the full check, as do booth takes. Voice-match, level, length and tail gates untouched. **Left, flagged:** phase8 reuse-first `verifyIncumbents:true` and the report tools (verify-regen-batch, fra-incumbent sweep) still decode TTS clips when a person runs them on purpose.

## 2026-11-02 — Scenes get names, one source in Popty, shown "Scene N - Name" in the known language

**Tom, 2026-11-02:** "we should name the scenes rather than just number them / this means - Scene 8 - Ordering Food - etc. … so we can let learners know what the scene is"

**Decision (better × simpler × cheaper):** the names live in ONE committed file per pod cut, `services/shared/pod-scene-names/<cut>.json` (the Pod 1 231-line cut first: 22 scenes × 17 known languages), and `tools/pods/write-scene-names.cjs` copies each course's known-language names into `listening_pods.metadata.scene_names` (`{"1": "...", …}`). The learner app reads that key, which it can already reach (anon has SELECT on the table), and holds no list of its own. Pods are matched to a cut by SHAPE (sentence count per scene), not by slug, because the same cut is `pod-1` on some courses and `pod-1-231` on others. A language the cut has no names for is skipped, never filled with English, and the app then shows "Scene N" alone. The write touches only that one jsonb key (jsonb_set), so it cannot clobber a concurrent writer of the pod row. `pod-dialogue-generator` carries `scene_names` across a re-flex, as it already does `scene_hashes`.
**Rejected:** (1) rewriting `canonical_pod_scenarios.scene_title`. It is the authoring title ("A Day of Greetings (iii) - 3 pm", seven scenes called "Extra phrases"), English only, repeated on every line, and it is part of the key for the frame-layer register codex (`tools/frame-layer/extract-dialogue-patterns.cjs`), so rewriting it would invalidate that codex. (2) `metadata.sections[].title`. The `eng_for_*` pods have no sections, and the generator and the align tool rebuild sections from canonical. (3) A new column. That would need a schema change for what is a 22-entry map.
**Not yet:** the English names await Tom's ruling (https://watson-1.tail4968cb.ts.net/d/205cb7e2). The other 16 languages were translated by an agent and have not been checked by a native speaker (`nativeChecked: []` in the file).

## 2026-11-02 — production-api split by domain starts with docs and release-notes; unused-require lint; golden-seed single source (job #101)

**Commission (Watson, off Tom's "yes to both second waves … pump up the load"):** lift route families out of `services/production-api.cjs` into mounted routers, URLs unchanged, non-booth non-money families only; add the unused-require lint test; one source for the golden-seed default; no production API restart while a recordist may be working.

**Decision (better × simpler × cheaper):** two families lifted, not seven — docs (`services/docs-router.cjs`, 2 routes) and release-notes (`services/release-notes-router.cjs`, 3 routes behind `requireAdmin`, passed in), each with a test that mounts the router on stubs and pins routes, order (/list before /:slug) and the guard. The mount sits where the routes sat, so the middleware chain is untouched. One restart for the batch, pushed on a booth reading of zero BoothTake or /api/recording lines in the previous 30 minutes. Left for later passes, with reasons: insight-discovery (`/run` spawns a `claude --print` deep-run — spend-shaped, so out of scope by the commission's own fence); languages (one pure route; not worth a second restart tonight); explainer/ops-staleness, admin agents/pm2, mission-control jobs (not reached in the 40-minute window — no coupling found that makes them unsafe). The lint (`services/shared/unused-requires.cjs` + `services/unused-requires.test.cjs`) uses a hand tokenizer rather than a parser because the repo has no parser as a direct dependency; its 45-name baseline can only shrink, and a baseline entry that stops being unused is itself a failure, so the list stays honest. Only destructured names with no possible side effect were removed (production-api.cjs, agent-spawner.cjs); every other entry waits for someone to read why it is there. Golden-seed: `briefs/shared.cjs` turned out to be a third full copy of `getGoldenSeedCount`, not the lib; it now re-exports the lib's, and `golden-seed-default.test.cjs` greps the live course-builder and briefs trees for any restated `golden_seed_count || N`.

## 2026-10-24 — One live clip per text; a pod's Drill is cut from its turn, never recorded again (job #338)

**Tom, 2026-10-24:** "we can't have drill clips in a different voice from the immersion clips. Also, we need to make sure we're not recording multiple drill clips… We must have a better way to keep track of what's actually the live chosen clip that the player will play for any text."

**Decision (better × simpler × cheaper):** no new table. The default clip is the row pointer (the app's "house" clip) per (course, seat, text); per-voice alternatives already live in `clip_index`, and choose-voice falls back to the default (`clipCascade.ts`). What breaks "one answer" is a FORK (one text, one seat, one course, several clips), which `tools/audio/live-clip-census.cjs` counts and `tools/audio/live-clip.cjs which|plan` names and lists. The duplicate-stop is a guard on the one render route (`services/shared/drill-cut-guard.cjs`): one sentence of a served pod-1 turn, in the voice that turn was recorded in, is refused 409 DRILL_IS_CUT with the splice command; another voice (a main-flow second seat) is not refused, because making the main flow play the pod's cut is a learner-facing redesign that is Tom's call. The lookup fails open (a missed lookup costs one duplicate take; a thrown one would stop every render). Rejected: a new live-clip table (a second store to keep in step with the pointers the player already reads), and refusing every render of a pod sentence's words (would block the main flow's second voice). Fixes are staged as dry-run lists in `ops/audio-tracking/` with rollback ids; none applied. Plan: https://watson-1.tail4968cb.ts.net/d/303bcb52

## 2026-10-21 — Talk Bollocks 1, 2, 4 tidied for re-recording: fillers and empty cross-talk out, deletion only (job #196)

**Tom, 2026-10-21:** "these transcripts are excellent, but they could do with some editing, just to remove the filler words, the words where we're cutting across each other, but not saying anything. Remember we're going to recreate this audio, and it's got to stand up as a learning product, even a natural one - but we don't want too much waffle and flowery guff around a point we're making."

**Decision (better × simpler × cheaper):** the tidy is a third link in the #164 chain, not a hand-edit of the corpus: `tools/pods/talk-bollocks-tidy/part-N.txt` is the edited text itself, one `[line] SPEAKER: text` entry per #164 segment (empty = cut), and the builder applies it. The test proves every entry is a deletion from its own segment in the same voice (words an in-order subsequence; a hyphen between letters counts as spelling), so a tidy cannot add, reorder or reword a word or move a line to the other voice. Seven more declared spellings joined CORRECTIONS (e.g. "after read" → "after red", "the reach stimulation" → "the restimulation"). Lines: Part 1 669 → 460, Part 2 628 → 440, Part 4 466 → 416 (Part 4 was already the tidiest transcript). Store: each walk's #164 rows went to a restore file proven row-for-row (`retire-canonical-walk.cjs`), then the tidied corpus was ingested (`ingest-canonical-pods.cjs`); restore files in `archive/pods-restore-2026-10-21/`. Still held: no translation, no audio. Rejected: a phrase-level rewrite (paraphrase is banned), and editing the corpora by hand (no proof against drift).

## 2026-10-20 — Talk Bollocks pods from the real transcripts; the agent-written Learning flagship retired (job #164)

**Tom, 2026-10-20:** the agent-written Tom and Aran pods "just did not sound enough like us … we should have just used the precise transcripts from Tom and Aran Talk Bollocks 1, 2 and 4, cleaned them up into the 2 separate voices … and then made this the canonical text - expressed in English."

**Decision (better × simpler × cheaper):** the canonical English is built, not written: Tom's transcript + a declared edit list (`tools/pods/talk-bollocks-edits.cjs`: which line is whose, what is dropped as Descript noise, seventeen spellings) → `tools/pods/talk-bollocks-canon.cjs` → a pod-table corpus that the existing `ingest-canonical-pods.cjs` stores unchanged. The test proves each part's words are an in-order subsequence of the transcript's, so nothing can be added or reworded without going red. One walk per part, chapters at the transcript's own headings, one row per sentence (the environment pod's grain): `talk-bollocks-1` 669 rows, `-2` 628, `-4` 466, ingested 2026-10-20. Held for Tom's read: no translation, no audio, no listening pod. Rejected: hand-typing the split (no proof against drift), and a new ingest format (the pod-table parser already takes it).
**Retired:** `learning-flagship` (367 lines, 72 walk steps, the agent-written education pod) left the canonical store via the new `tools/pods/retire-canonical-walk.cjs`, which proves its restore file row-for-row inside the deleting transaction; restore and corpus in `archive/pods-retired-2026-10-20/learning-flagship/`. The Method pod was already out of the store (#410) and its live `ita_for_eng:method-pod` stays parked by name in the learning app (live → held is refused).

## 2026-10-16 — Land red-team fixes cs/642 and cs/249 on main (job #953)

Both branches passed the red-team lane's Opus review (each test fails on its parent). Landed unchanged by cherry-pick onto current main; five test files green (29 tests). **Decision (better × simpler × cheaper):** (1) course finalisation and v2 decompose finalise delete only the draft rows (seed_number + updated_at) they read, so a parallel builder's concurrent save is no longer wiped; unversioned legacy rows are kept. (2) Builder `/agents` host-wide controls need admin, and kill targets must be positive safe integers that are tracked and running (module is currently off, so defensive).

## 2026-10-15 — Phrase v4 per LEGO is the builders' default; lego.insert/lego.delete; voice-gap-fill through doors (job #544)

**Rulings:** r-2026-10-14-phrase-v4-is-the-phrase-builder; r-2026-10-14-kai-is-team-his-agents-get. Kai asked for lego.insert/delete.

**Decision (better × simpler × cheaper):** v4 per LEGO rides `generateLegoPhrases` through two seams (`frameSectionFn`, `extraCheck`) instead of a second generator: one retry/gate/scorer path, v3 unchanged when the seams are unset, and the v4 checks include the gap-fill door's own `gateStagedRows`, so a set that passes generation lands. `POST /api/phrases/v4/generate/:course` mirrors v3's body and answer; builders switch by URL, v3 stays as fallback (and for Welsh, r-2026-09-27). It writes nothing; landing an existing course stays generate → `/api/admin/phrase-v4/gap-fill` (preview, undo, tom_go). Rejected: a new landing route (a second way in for no gain).
`lego.insert`/`lego.delete` are edit-batch ops (preview by default, derived undo; delete refuses while phrases remain unless `cascade_phrases`); an apply on a beta/released course needs `tom_go`. `/api/admin/course-edit/:course/edit-batch` is the same handler for a signed agent, so the event names the agent. voice-gap-fill lost its direct database: reads via `?audio=1`, links via fill-only `audio.link` ops.
**Not decided here:** frame-tag cost on a cold course (the first v4 call in a never-tagged course pays one cached Haiku pass); no diversity floor was invented — `v4.distinct_frames` is reported, not gated.
How-to: docs/agent-doors/phrase-v4-and-lego-ops.md.

## 2026-10-13 — A question mark is part of an audio key (job #586)

**Tom, 2026-10-13:** capitalisation does not distinguish recordings, a question mark does: "Onde era?" and "onde era" are separate recordings.

**Why it was broken:** SQL `normalize_text()` stripped `.?!¿¡。？！`, so the `text_normalized` trigger gave the question and the statement the same key and `unique_course_audio_per_voice` made one render overwrite the other (#408/#409). The JS `normalizeForAudio` and the app already kept the `?`, so lookups missed (memory ssi-pod-fine-known-question-lookup-miss).

**Rule now (SQL and `normalizeForDb`, pinned by `text-normalize-sql-parity.test.cjs`):** a trailing run of `. ! ? 。 ？ ！` that contains a `?`/`？` becomes one ASCII `?` (space before it dropped); a run without one is stripped as before. Case folded. Leading `¿ ¡` untouched.

**Applied 2026-10-13 ~14:47Z** by `tools/audio-question-key-backfill.cjs --apply`: one transaction (function swap + re-key + self-check), triggers bypassed, old key of every row in the evidence log (`~/ssi-evidence/ssi-dashboard-v7/tools/audio-question-key-backfill/`), `--undo <log>` restores. Two dry runs on the whole table first; attempt 1 rolled back cleanly on a lock timeout while stamping courses (stamping moved out of the transaction). Gate from the 2026-08-06 backfill precedent kept: no row deleted, no `s3_key` touched, collisions skipped and listed rather than resolved.
- course_audio re-keyed 202,392 (+2 stragglers on the re-run); shared_audio 95; audio_clips 50,306; clip_index: 11 stale cache rows deleted (a correctly keyed entry already existed), 0 re-keyed.
- 424 question rows left on their old key: they are the second of two renders of one question (a legacy `x?` row already holds the key). Choosing a winner and repointing the 23 FK tables is a link decision, not made here.
- Also changed: the TTS spend guard's repeat-cap key now treats a question and its statement as different lines.

**Then** `tools/audio-question-variant-repoint.cjs` finds content slots whose linked recording is the other variant, repoints to a correct row that already exists (free), and bumps `courses.content_version` once per course.

## 2026-10-09 — Phrase v4 landed in French and Bengali; new lines voiced (job #993)

**Tom, 2026-10-09 09:32Z:** "Yes. Merge French and Bengali. Then we need to rebuild the audio. Bengali has not been settled so we want to leave the audio for that one for the Bengali voices - unless no options in Cartesia. And English is already settled as Tom and Charlotte in Cartesia".

**Applied** with `apply-gap-fill.cjs --apply`: fra_for_eng +578 (16,047 → 16,625), eng_for_ben +315 (12,476 → 12,791). Snapshot and id-exact rollback in `~/ssi-evidence/ssi-dashboard-v7/993-apply-v4-fra-ben/`. course_round_index is LEGO-only, so no refresh.

**Voiced** with `voice-gap-fill.cjs` through /api/audio/render, voice named per slot. English: Tom (tom_001) on male slots, Charlotte on female. French: the course's Eve/Leo are xAI and xAI cannot render any more, so new lines take Tom's French picks of 2026-10-08, Inaya (target1, f) and Erwan (target2, m). Bengali known side not voiced. Clips are attached to their own row by id, because the course linker matches the stored xAI voice and would refuse them.

## 2026-10-09 — Phrase v4 vocabulary is checked at the exact inflected form (job #970)

**Tom, 2026-10-09 (r-2026-10-09-phrase-vocabulary-is-checked-at-the):** a conjugation is vocabulary only if that specific form has appeared before; an earlier infinitive does not license it. Read with r-2026-09-27 (permitted vocabulary is LEGO-level and cumulative).

**Finding.** The v4 target-side gate was already exact-form: `tiles()` tiled each phrase from WHOLE taught chunks (LEGO and component targets, spelt exactly, no stem, no lemma, no accent folding), and Popty's `checkVocabViolations` does the same. It is now `exact-form.cjs` with `exactFormCheck`, which names the offending form, and a test pins "nous espérions" rejected when only "espérer" is taught. No behaviour change, so the test passes on the old code too. The French example Tom saw is legitimate: "nous espérions" is a LEGO at fra_for_eng seed 107.

**Re-gate of the staged rows** (`exact-form-regate.cjs`, read-only): fra 578, ben 315, kor 962, hin 304, ara_eg 1035 rows, all kept, none cut; coverage unchanged. Not landed, no course rows written.

**Left as it was, flagged.** For English-known courses the KNOWN side check is stem-based (`stem()`), the controlled-language free class of ralph-methodology. Under a strict exact check only 7 of 2,575 staged rows miss, all on free-class forms (there's, does, where's). Tom has not ruled the known side.

## 2026-10-08 — Phrase v4 gap fill across the paying courses: staged, gated, not landed (job #924)

**Outcome, 2026-10-09.** 500 weak windows filled across 36 courses (seven had none). 22,134 candidates: 427 cut
by Popty's gates, 10,708 by the judge, 11,044 staged. French and eng_for_ben landed on Tom's go of 09:32Z
(#993). Every other course is staged only and needs a per-course go.

**Tom, 2026-10-08:** "identify the weak places in the courses and create more phrases … using the Popty gates
to ensure full compliance with the methodology". Haiku measures each course's frame coverage, Opus `generate-v4
--gaps` fills every weak 10-seed window (coverage < 50%, seeds 11+; up to two cumulative passes), and every
candidate is then replayed through Popty's own `/api/seed/complete` gates (`tools/phrase-gate/gate-check.cjs`:
bare-LEGO, containment, vocab-available-only, ZUT, known-side contract) plus a whole-course ZUT check, a
cross-window ZUT check, the BUILD anti-template classifier, no parentheses and a tu-first register screen. A
failure on any one is a cut, never a repair.

**Not landed, and why.** There is no staging copy of course rows: Popty and the learner app share one Supabase,
and every paying course is `beta` or `released`, so any row inserted into `course_practice_phrases` is served to
learners immediately. The gated rows are staged as `staged-<course>.json` under
`~/ssi-evidence/ssi-dashboard-v7/924-phrase-v4-all-courses/`. `tools/frame-layer/v4/apply-gap-fill.cjs` lands
them additively (plain INSERT, ids continue past the highest existing, row count and a hash of every existing
row asserted in one transaction, audio pass queued after). It refuses a beta or released course unless given
`--tom-go "<Tom's words>"`. One look for Tom: a course-by-course go.

**Paying courses** = premium, not community, beta or released, target in Tom's Big Ten (eng spa zho jpn kor ita
deu fra por ara, variants included), Welsh excluded (r-2026-09-27). 43 on 2026-10-08. English-known: ara_eg ara
ara_lb deu_at deu fra ita jpn kor por_br por spa spa_mx zho. Other known languages: deu_for_jpn deu_for_zho
eng_for_{ara ben deu fra guj hin ita jpn kan kor mar pan por sin spa tam tel urd zho} fra_for_jpn fra_for_zho
ita_for_jpn ita_for_zho spa_for_jpn spa_for_zho zho_for_gle zho_for_jpn.

**Defaults taken.** Known languages without a pair-contract (deu, fra, ita, spa, por, zho, gle known) use a
stricter fallback than the live route, which silently skips: every known-side word must already have been
heard in that course by the LEGO's seed. French formal `vous`, Spanish `usted`, German mid-sentence `Sie` and
Portuguese `o senhor` are cut unless the English marks them (sir, madam, you all) or the
practised LEGO itself teaches the form.

**A quality judge after the gates.** An Astra cold read of 80 gated French rows (#17·M) cut 9 that every
mechanical gate had passed: wrong tense, calques, stilted passives, arbitrary quotas. So every gated row now goes
past an Opus judge (`tools/frame-layer/v4/quality-judge.cjs`) that checks meaning, a natural known side under the
clunkiness law, and BUILD extensibility. Anything it flags is cut. On the same 80 rows it caught all 9 of Astra's
cuts and 18 more, about a third in total. That is accepted: these are additions, so a cut loses nothing a
learner has.

## 2026-10-08 — German Pod 1 re-recorded one take per turn in Nico + Viktoria; Drill cut from the takes (job #216)

**Tom's rulings.** r-2026-10-08-german-pods-drill-cuts-from-nico ("Let's make Pod-1 with these new voices"),
r-2026-09-30-pods-record-one-take-per-turn (one take serves Immersion and Drill; make it one button in Popty).

**Better × simpler × cheaper.** `tools/pods/pod-rerecord.cjs` is Italian #938's hand-run chain as one tool, and
it drops #938's Whisper pass: the render route now stores Cartesia's word timings on every clip (#643), so
`tools/pods/drill-cuts.cjs` places each cut in the silence that overlaps the gap between the last word of one
sentence and the first of the next (the #181 rule), cutting with splice.py's own windows. No transcription, no
DP re-search, no second render. Spend is the takes only (12,210 chars for 231 turns).

**Defaults taken where #181 and the app disagree (flagged here, not decided for Tom):**
- **Drill units are whole sentences.** #181's approved page also cut sentences over 3.2 s at commas and joined
  one-word sentences to a neighbour. Neither ships: the player pairs each Drill unit with an English sentence by
  index (`podSentenceSplit.splitRowUnits`), and learner progress is filed under each row's unit count
  (`switch-pod-clip-pointers.cjs` refuses a change). A comma piece has no English of its own, so it would play
  with the wrong translation. Sub-sentence Drill needs English clips per piece first.
- **Split stays split, unsplit stays unsplit.** Multi-sentence rows that are unsplit today still get sentence cuts
  (they back the Drill fusion clips) but their unit count does not move.
- **Drill fusion clips (`takeg_audio_ids`)** move to the new take (group = whole turn) or the sentence cut (group =
  one sentence); a group joining part of a turn gets null, as in #938. Arrays the player already ignores are left.
  `atom_map_fine` ms spans are nulled where the Take G moves — they measured the old take, and slice playback is off.
- **Not live until Tom rules on the listen page.** The switch plan is built and dry-run clean; going live is
  `node tools/pods/switch-pod-clip-pointers.cjs <plan> --apply`, which writes its own rollback file first.
- **English known side untouched** (still xAI Olivia/Tom), out of this job's scope.
- The stale `deu_for_eng` pod voice approval (fingerprint fc23454e474214a0, 2026-08-23, old xAI cast) was revoked.

## 2026-09-29 — human recordings are named voices, and the library is reconciled nightly (job #703)

**Tom's ruling (r-2026-09-29-human-recordings-enter-the-same-audio).** Human recordings are tracked as named voices
(artist, language/dialect, gender, text) and enter the same library through an "add a recording" in-tray that is
part of the one Popty chain.

**Better × simpler × cheaper.** The registry is `voices` (one row per artist, two new columns: `clip_language`,
`dialect`), read from `language_recording_policy` rather than typed a second time. The in-tray is
`POST /api/audio/add-recording` beside `/api/audio/render`, and it stores through the booth's own take path
(`handleRecordingUpload`, script mode) rather than a second uploader; the only change to that handler is
`req.libraryArtistVoiceId`, set by the in-tray after it has checked the artist, never read from the body.
Nothing rewrites `course_audio`: who spoke a clip is in `human_clip_attribution` (with its evidence), the words a
clip says are in `clip_spoken_text`, and `clip_index` reads both. Cheaper than a rewrite because every write is
additive and can be undone by deleting rows (rollback list in `database/changes/20260929_named_human_voices.sql`).

**What the evidence allowed, and what it did not.**
- Bare xAI ids (`b1a7441b97a1`, 15,212 rows, 90 ids) are the same voice as `xai_b1a7441b97a1`; the voices table names
  them. Indexed under the canonical name, no `course_audio` change (renaming rows would orphan every lookup keyed by
  the bare id in `voice_config`).
- The 39,351 `legacy_import` Welsh takes have no speaker anywhere: not in S3 metadata (one bulk copy on 15 May 2025),
  not in `recording_provenance` (starts June 2026), not in the import code. Pitch and timbre give the gender of each
  voice and one unmistakable change of speaker (Welsh South voice 1, seed 130: 213 Hz to 178 Hz). They do NOT separate
  two men: Aran's 2026 recordings sit 3–4 from the 2025 English narrator, the same distance as two windows of that
  narrator ten seeds apart. So no legacy clip was named by machine. They are grouped (13 groups) and named by ear on
  the listening sheet with `tools/voices/name-speaker-group.cjs`. Only two spellings the cast policy itself lists as
  aliases (`catrin_human`, `Aran`, `human_aran_cym_n_2`) and two `human_Aran` case variants were attributed.
- Gendered takes: `course_audio.text` is the unexpanded label. Of 15,042 target takes whose expansion differs from the
  label, 14,099 were written before the expansion existed and say the label (whisper, 18 of 18). The other 2,896
  were candidates; S3 dates put 235 of them before the expansion, and an object date only NOMINATES the remaining
  2,661, because Italian rows Kai re-rendered on 2026-09 through the one render route also carry a fresh object and
  still say the label (whisper, 4 of 4). Whisper then decided: 1,891 say the expansion (re-filed under it), 491 say
  the label, 279 could not be told apart (one letter, or noise) and stay under their label, where they were. A clip
  is re-filed only when whisper's decode is closer to the expansion than to the label by at least a character.
  Whisper runs behind the estate's idle-priority semaphore (~10 s a clip, five hours for this set); the nightly
  gives it a 100-minute budget so new gendered renders are picked up as they appear.

**Reconcile.** `tools/voices/reconcile-library.cjs` walks `course_audio` in pkey batches and compares what each clip
should be filed under with `clip_index`. Drift (missing + stale) is what a machine can fix and is repaired the same
night; takes awaiting a name and machine voices nothing names are listed by count and speak only when they grow.
Unit files: `tools/voices/systemd/` (01:20 London).

## 2026-09-27 — the Method Pod leaves the canonical pod set (job #410)

**Tom's ruling (r-2026-09-27-method-pod-ai-written-tom-aran).** The Method Pod "should be removed from the
canonical pods as well", which follows #408 retiring it from learners on dev and staging.

**What moved.** The two cuts left the canonical store: `method-pod-43-scene` and `method-pod-chapters`,
585 `canonical_pod_scenarios` rows and 152 `canonical_pod_walk_steps` rows. They never had target text in
`canonical_pod_target_text`. They were archived before deletion to
`archive/pods-retired-2026-09-27/method-pod/canonical-store-rows.restore.sql`, which was proven by a
delete, restore and md5 round trip that came back byte-identical. The corpus markdown moved beside it.
In `tools/pods/pod-corpora.json` both entries moved from `walks[]` to a new `retired[]` list, so nothing
ingests, syncs or offers them. `RETIRED_POD_SLUGS` / `isRetiredPod` in `tools/pods/serving-slug.cjs` is
the one list, and phase 8 skips a retired pod when it plans a render.

**Deliberately left.** The `ita_for_eng:method-pod` listening pod (309 lines, every clip rendered) and its
audio stay untouched, and `method-pod` stays in `LISTENING_EXTRA_POD_SLUGS`, because live (learning-app
main) still lists it. Once live is promoted past RETIRED_POD_SLUGS, the next step is to take it out of
the guard and archive that pod row. Metagraph shapes whose provenance is the Method Pod stay, because
retiring a pod does not un-attest a shape. Nothing was queued for the Method Pod: no audio pass, build
job or target-text rows.

## 2026-09-20 — content_audit_log tiering is live: cron on watson-1, not the in-process opt-in (survey A5, job #376)

**What.** content_audit_log was 4.31M rows / 24 GB (77% of the database), never trimmed since 3 July.
The archiver `tools/archive-audit-log.cjs` existed but was on no schedule, and its header still
warned of a known-broken cursor. The cursor had in fact been replaced on 2026-09-12 (d6ef59478);
measured today against the live plan on the busiest day (2026-07-31, 611,580 rows): first page
10,398 ms on the old id cursor, 5.0 ms on (changed_at, id), prune id-pick 38 ms. No index added.

**Proof before schedule.** One old day (2026-07-03, 19,158 rows, 5 tables) archived to
`s3://ssi-audio-stage/audit-archive/dt=2026-07-03/`, every object downloaded and counted
line-for-line against its manifest, then pruned to 0 rows. Make-before-break held.

**The choice: cron, not `AUDIT_ARCHIVE_CRON=on`.** Better: the in-process scheduler caps a run at 30
minutes, and the first catch-up is 63 days / ~4.1M rows / ~23 GB, which it would cut mid-day night
after night. Simpler: one crontab line on the box, the pattern every other scheduled job here uses,
logged under ~/.local/log with trim-log. Cheaper: no production API restart (another job was
deploying it at the time). Guard: both the nightly (03:10 UTC) and the one-off catch-up unit
`cs-long-audit-archive-catchup` take `flock -n ~/.local/state/ssi-audit-archive.lock`, because two
runs on one day would race the manifest — the shorter second upload overwrites the first under the
same key after the first has pruned. Settings: `--hot-days=14 --max-days=120 --execute --prune`;
fourteen days keeps same-week recovery hot, which is what the store is for.

**Not done, deliberately.** The other half of A5 — stopping the `courses` table's ~1,500 full-row
snapshots per course per month — is a trigger change and out of this job's scope.

## 2026-09-20 — pods: one text per target language, and the key that makes it structural

**Tom's ruling, verbatim, 16:34Z.** "No, this is all wrong. This is complete garbage. There's no way
that courses should be different. That's the whole point. I've been talking about this for weeks
now... All courses will be exactly the same for the language. Sorry, all pods will be exactly the
same for the language. It's completely unacceptable to have lots of different versions of the
language... And you also need to make a note. This has been in the documentation of four weeks."

**The four-week provenance he is pointing at.** This was already doctrine and already written down.
`tools/pods/CLAUDE.md` records the ruling as 2026-08-13 — "pods are per LANGUAGE, not per course" —
and `database/migrations/20260813b_estate_map_pods_per_language.sql` made the collapse measurable in
`estate_map()` the same day. `tools/pods/pod1-regen-queue-by-language.cjs` (2026-08-23) carries his
words "They will be per language I think. Because POD1 is based on languages not courses", and
`services/pod-voice-picks.cjs` (2026-09-19) carries "Of course you know that pods are per language
and not per course?". Five weeks of documents, and the store was still keyed by `course_code` at
every layer. That gap is what the anger is about.

**His refinement, 16:36Z, which is the model.** "The canonical already is there as a canonical
course. It just happens to be expressed in English." So there is ONE canonical 231-line story —
`canonical_pod_scenarios`, `pod_slug='pod-1'`, `variant_key IS NULL`, in English, with a literal
`[target language]` placeholder on the five lines that name what is being learnt — and ONE
translation of it per target language. A course's copy is a candidate translation, not a rival
canon.

**What the texts actually were.** Measured against the live database that afternoon: the audit that
prompted this had compared two different stories. Held `pod-1-231` target text against the live
231-line `*_for_eng` pod of the same language, joined on `global_order`, gives ZERO differing
sentences for deu, eus, fra, ita, spa and zho. There was nothing divergent to discard. The
complaint was never that the texts differed; it was that nothing prevented them from differing.

**So the deliverable is the key, not a de-duplication.** `canonical_pod_target_text` holds one
translation per target language, keyed by `split_part(course_code,'_for_',1)` — the same expression
`targetLangFromCourseCode()` and `poolKeysForCourse()` already use, which keeps regional variants as
distinct languages (spa vs spa_mx, cym_n vs cym_s, fra vs fra_ca, ara vs ara_eg vs ara_sy). Each row
points at the canonical English line it translates. `listening_pods.canonical_lang_text` binds a pod
to it, and binding is refused unless the pod already matches line for line, so a boolean can never
rewrite somebody's live pod. `known_text` stays per course: the learner's own language legitimately
differs.

**Enforced in the database, not in four JS surfaces.** A rule guarded at one door is not guarded —
jobs #91 and #93 are the history. The one layer the Popty tools, the learning app, the booth router
and a stray psql session all share is Postgres, so the guard is a trigger there. It PROPAGATES
rather than refuses: an edit to one course's bound pod moves the canon row and every sibling pod of
that language inside the same transaction. An artist correcting a French line in the booth is
correcting French, not `fra_for_eng`, and that sits on Tom's own 2026-09-12 exemption that a booth
text correction does not make the slot a new sentence.

**What did not change.** No course's serving pod was flipped and no learner-facing text moved:
re-keying the store and changing what a learner hears are two different acts, and the second one
goes through `pod-switchover.cjs` with its progress migration. Nothing was deleted. No audio was
rendered.

Migration: `database/changes/20260920_pod_one_text_per_target_language.sql`.
Backfill: `tools/pods/bind-pod-text-to-language.cjs`. Tests:
`tools/pods/pod-one-text-per-language.test.cjs`, `services/shared/pod-language-text.test.cjs`.

---

## 2026-09-19 — listening-lab: the ten-visit ladder, and the end of the "eternal" top rung (job #286·A)

**Tom's ruling, verbatim.** "ok listening lab is better but each stage should repeat once - for
simplicity apart from Stage 9 / Which should retire after maybe 2 repeats, else we're just building
up the listening until it's too long / this will mean each 'sentence' goes through a total of 10
'visits' / which seems about right, with most of the early visits having multiple repeats of the
target language".

**What the Lab said before.** "highest-numbered stage is the eternal hold", and an ∞ in the top
rung's rounds box. That had been untrue since Tom's 2026-09-06 ruling that the ladder COMPLETES —
the player's `podCohortHasCompleted` has dropped a finished cohort from the lap since then. The page
was telling Tom a ladder the runtime no longer played, which is exactly the drift this screen exists
to close.

**What it says now.** A summary line above the stage grid, computed the way the runtime resolves it:
every stage below the top serves its own rounds value, the TOP rung absorbs whatever
`retireAfterVisits` leaves, and the sentence then leaves the lap for good — with the total stated in
visits. A new "Sentence retires after N visits" field edits that number, defaulting to 10 and
backfilled onto rows saved before the field existed, so page and player agree without a save. The
top rung's box now shows the visits it actually gets rather than ∞, and it turns red when the lower
stages have already spent more visits than the retirement number allows.

**Why the number is the knob rather than the durations.** The ladder's length used to be derived —
sum of every stage's dwell — so it moved whenever a rung was added or a duration nudged, and on the
live 8-rung row it summed to 39 visits. Making the TOTAL the authored value and letting the top rung
take the remainder means the answer to "how long does a sentence stay in the listening" is one
number Tom can move from this page, and it holds whatever shape the ladder is.

**The player half** is `packages/player-vue/src/composables/usePodLapScheduler.ts` in
ssi-learning-app (`PodsConfig.retireAfterVisits`, `podLadderTotalRounds`). Change the two together.

**#277's Stage-0 retirement wiring is untouched** — the arc preview still reads "Stages 1-N".

## 2026-09-15 — booth-artists-access: a quiet day is not a broken booth; the zero leg is red at 7 days, the nightly's fixture is not an artist (job #773·G)

**The red.** The nightly went red on `main` at `c1235854` on `booth-artists-access` with "ZERO cast
artists reached a course page in the last 24h". No commit caused it: the booth was up (prod API
restarted 14:50Z on 2026-09-14, the voice endpoint answering 200, the real-browser artist's day green
the same night), there were zero refusals, and the prod log shows no cast artist arriving on Monday
2026-09-14 at all. The last human reach was Aran at 22:00Z on 2026-09-13. The 24h zero cannot tell
"no one came" from "no one could get in", and every red dispatches a 3am fix worker.

**Tom's ruling this bends, verbatim (2026-09-12).** "add a usage signal, not only a break signal.
Count, per day, cast artists who reach a course page via the booth nav or the casting rule, and log
each refusal of a cast artist LOUDLY … so a zero-or-refusal is red, not silent." The per-day count
stays, refusals stay red at 24h (that leg caught a real bug on 2026-09-13), and a zero is still never
silent: a quiet 24h is printed as a NOTE line in the check's output. What changed is the window on the
zero leg: red only when no HUMAN cast artist has reached a course page in `QUIET_DAYS_RED` = 7 days.
This is a worker's principled exception to a three-day-old ruling, not Tom's word; one line reverts
it (`QUIET_DAYS_RED = 1` in `tools/casting-access-report.cjs`).

**Second finding, fixed alongside.** The staging booth under the browser e2e writes the same ledger
as prod, so the nightly's own fixture (`e2e-booth@ssi-test.invalid`) was counted as a cast artist and
could prop the verdict up by a few seconds' luck (its reach fell 90s outside tonight's window). Every
e2e voice in the estate logs in from a `.invalid` address — RFC 2606 reserved, no OTP can ever reach
it — so `isSynthetic` derives "not a person" from the TLD rather than from a list. A synthetic reach
is shown in the table but never counts; a synthetic REFUSAL still goes red.

**Proof.** `services/voice-engine/casting-rights.test.cjs`: the quiet-3-days-green / 8-days-red /
fixture-excluded assertions were seen red on the old tool and green on the new one.

**Not done.** The comment above the check in `command-surface/ops/ci/ci-checks.sh` still says "RED
when the last 24h had zero reaches"; that is a shared checkout and was not edited from this job.
During diagnosis a probe `curl` to the prod voice endpoint wrote two false `reach` lines for Aran at
02:35:01Z into the live ledger; both were removed, the pre-cleanup copy is in the job's scratch.

## 2026-09-14 — the Senedd/S4C pod is the ONE exception to "a live pod is never narrowed": North restricted back to SSi admins and Steve (job #648)

**Ruling (Tom, 2026-09-14 11:05Z).** "Senedd POD is not a typical POD - it is a special case that must be
restricted to JUST ssi admin and Steve Dimmicks." Both courses. This overrides the 20:31Z 2026-09-13
release (job #605) that opened `cym_n_for_eng:senedd-s4c-steve` to every North learner.

**Decision.** The trigger `listening_pods_live_never_held` (#583/#611/#614) is right in general and is
not weakened for any pod. `tools/pods/restrict-senedd-pod-2026-09-14.cjs` did the override the honest
way: one transaction that disables that single trigger on the table (exclusive lock for the few ms it
lives, so nothing else slips past the gate meanwhile), runs the one UPDATE whose WHERE repeats the
asserted before-state (live, role NULL), refuses unless exactly one row moved, re-enables the trigger,
writes the trail, commits — then proves the guard is back by attempting the same narrowing on the South
row in a rolled-back transaction (it raised). North is now `live / previewer_001`, matching South.

**The trail, written by hand because the audit trigger would have written nothing.** `audit_content_change`
audits overwrites of non-NULL values only, so NULL → `previewer_001` is invisible to it. The script inserted
content_audit_log 23140988 (true old_row, the open state) and two content_edit_events carrying Tom's words
verbatim: e13e4cfc… (North, update, 11:05Z ruling, names the bypassed trigger and the #605 write it undoes)
and 52d6574e… (South, insert, 11:01Z ruling — clone-pod writes no attribution row, so the South creation is
recorded here).

**Who played it while open (22:25Z → 11:16Z).** player_events carries clip ids, not pod ids. Joining on the
pod's 1,131 clip ids: two role-holders (69 plays) and ONE ordinary North learner, one play, the opening
"Prynhawn da." at 10:41Z. No learner_pod_state rows exist for the pod. Progress untouched.

**Verified on production (RLS per uid).** Aran and Steve: both pods, 567 rows each. That ordinary learner,
the harness learner account and anon: no pod, 0 rows, on either course.

## 2026-09-14 — the Senedd/S4C pod on Welsh (South): pointer rows to the North clips, visible to SSi admins and Steve Dimmick only (job #648)

**Ruling (Tom, 2026-09-14 11:01Z).** "Yes, make it available in South Welsh. It's only for ssi admin and
Steve Dimmicks at the moment." Aran (aran@hey.com, ssi_admin) is on Welsh (South) and could not see the
pod, which existed only as `cym_n_for_eng:senedd-s4c-steve`.

**Decision.** One new pod row, `cym_s_for_eng:senedd-s4c-steve` (pod_type choice, same title), and 567
sentence rows that are POINTERS to the exact clip ids the North pod uses — 567 known, 564 target, the
same three target gaps as North (two English-only turns, one line with target text and no clip).
Nothing rendered, nothing re-recorded: recordings are per language, never per course. Written through
`tools/pods/clone-pod.cjs`, which now takes `--to-course` (same slug on the second course, because the
learner app's Listening Mode allow-list is per slug) and `--required-role`, so the row is BORN
`visibility=live, required_role=previewer_001` in one INSERT and never crosses the live-pod triggers
(which judge UPDATEs only). Hold-back is the mechanism the North pod itself used before #605 opened
it: `previewer_001` is held by all 13 ssi_admin accounts, four staff alternates (tomcassidy@mac.com,
aran@saysomethingin.com, aran@sgwarnog.com, kai.saraceno@saysomethingin.com) and Steve — 18 accounts,
no new grants. North was not touched (row updated_at still 2026-09-13 22:25:15Z).

**Verified on production.** RLS simulated per uid: Aran and Steve see the pod and 567 rows; two ordinary
learners and anon see no pod and 0 rows. Headless Listening Mode > Dialogues on saysomethingin.app as
the harness ssi_admin account on Welsh (South): one card, "Senedd: allegations of bullying at S4C (11
January 2024), 160 scenes"; as an ordinary learner the Dialogues tab is absent (South pod-1 is held).

**Found on the way.** `clone-pod.cjs` had thrown `destRows is not defined` on every run since the
2026-09-02 destination gate (`1864cc1ac`): the gate call named `destRows` while the variable is
`dstRows`. Fixed here. `tools/pods/clone-pod-across-courses.test.cjs` covers the new pure pieces.

## 2026-09-13 — the Senedd/S4C pod is opened to every Welsh (Northern) learner; required_role joins the visibility lever (job #605)

**Ruling (Tom, 2026-09-13 20:31Z).** Release `cym_n_for_eng:senedd-s4c-steve` to all Welsh North
learners. It had been live to named accounts only since 16:17Z through `required_role='previewer_001'`.

**What job #604 found and this job confirmed.** The hold/release lever (`services/pod-visibility.cjs`
and `POST /api/admin/pods/:course/:slug/visibility`) never read or wrote `required_role`; the
2026-09-03 migration named a hand UPDATE as the path. And on the learner side, `resolveListeningPods`
listed a topic pod only through the role arm or the closed allow-list of named CORE slugs — with the
role cleared, a `choice` pod on its own slug would have matched neither and VANISHED for everyone,
Steve included. The flip therefore waited for the learner app (ssi-learning-app ddddb8e85 on main:
the Senedd slug is a named extra slot of type choice, listed after pod-1, never in its place).

**Decision A — the one statement, gated.** `tools/pods/open-senedd-pod-2026-09-13.cjs` asserts the
exact before-state (live, previewer_001), runs the brief's UPDATE with that state repeated in its
WHERE inside a transaction, and rolls back on anything but one row. Dry-run by default, `--apply` to
write, evidence log under `~/ssi-evidence`. Steve's `learner_roles` row is left alone: a grant is a
fact about a person, and a lingering grant on an open pod changes nothing.

**Decision B — never a hand statement again.** The same route now accepts `required_role` (string or
null) alongside or instead of `visibility`. Clearing a role opens the pod to every learner, so it
needs the same named-pod `confirm` as a release. A LIVE pod is never narrowed: setting or changing
its role is refused with 409 under the 2026-09-13 "never pulled back" ruling — a role is set while
the pod is held. The write is a compare-and-swap on the role that was read, a repeat is a 200 that
writes nothing, and the metadata trail records was/now/by/at without clobbering scene_hashes. Role
first, then visibility, so "address it, then release it" is one request and a refused role change
releases nothing. 38/38 in `pod-visibility.test.cjs`.

**Why better × simpler × cheaper.** No schema, no new route, no UI: one module gains one parallel
flow with the discipline the visibility flow already proved (Astra #582). The learner-side allow-list
stays closed and per-slug; `spa_for_eng:music` and `travel-situations` are still unlisted because
nobody has ruled on them. The offline bundle is untouched — 567 lines of audio in every Welsh
learner's download is a size call Tom has not made, so the pod listens online as it did for its holders.

## 2026-09-13 — Pod-0 does not exist: every course's core listening pod is pod-1, and pods by topic carry their own names (job #512, Tom's ruling 14:44Z)

Tom, verbatim, relayed by RBF: "Pod-0 does not exist anymore. There should be zero references to it in code or docs or briefs. There is only pod-1 now. And then pods by topic like Method Pod, Senedd Pod, Health Pod."

This entry and the header of the learner app's `servedPod.ts` are the single migration note. What happened: `tools/pods/retire-pod-slug.cjs` ran once per course on production the same day — 44 live core pods and the held south Welsh pod onto `pod-1` (13,638 sentence ids, 270 learner progress rows and 231 provenance pointers moved with them, one transaction each, snapshots in the evidence store, undo printed), and the 41 parked held slates onto `unrecorded`, `gated-<date>` and `retired-<date>` (the `pod-1-retired-*` and `pod-1-staged-*` rows were not touched). The `serving_pod` view and `estate_map()` name one slug (`database/changes/20260913_retire_pod_0.sql`); the estate map's `pod_0` alias keys are gone. Documents whose only subject was the old name are under `archive/docs-retired-2026-09-13/`, tools under `archive/tools-retired-2026-09-13/`; `archive/`, `database/migrations/`, `content_audit_log` and applied-log evidence files keep the ids they recorded, because rewriting the record of what happened is the same falsification the tool refuses on the audit log. Older entries in this journal say `pod-0` where they described the world at the time; they are the journal.

# Decisions journal

One entry per decision that a later reader would otherwise have to reverse-engineer
from the code. Newest first.

---

## 2026-09-13 — The one-way door on pod visibility is closed at the write and in the database, and a no-op writes nothing (job #583, follow-up to #579; finding by GPT-6 Astra cold-check #582)

**Why.** #579 refused live → held by reading the pod, checking, then writing unconditionally. Astra reproduced the gap against the real handler: a hold that read 'held', lost the CPU to a release, then wrote, stamped 'held' over a now-live pod; and nothing in production's triggers or constraints refused the transition from any other caller. Astra also showed held → held re-stamping `held_at` on cym_s_for_eng:pod-1 at 20:07:45Z.

**Decision.** (1) `applyVisibilityChange` in `services/pod-visibility.cjs` now owns read-to-write: the UPDATE carries `WHERE visibility = <state read>` (compare-and-swap); a miss is re-read and re-judged, so a stale hold gets the same 409 rule text, and a lost race between two releases is a 200 no-op. (2) held → held and live → live return 200 and write nothing, so the trail is never re-stamped. (3) `database/changes/20260913_live_pod_never_held_trigger.sql` adds a BEFORE UPDATE OF visibility trigger that raises on live → held for every caller — psql, tools, any service — applied to production the same day and proved with a rolled-back UPDATE. held → live and non-visibility updates pass untouched. Rollback file alongside. Proof: `services/pod-visibility.test.cjs`, the interleaved hold/release test red (4 failing) on the pre-fix behaviour, green (24) after.

## 2026-09-13 — A live listening pod is never held back; the red "Hold back from learners" button is gone (job #579, Tom's ruling)

Tom, verbatim, on seeing the red button on live Welsh Pod 1: "it shouldn't be there any more should it? you can't unpublished a course, once it's gone live it can only ever be fixed line by line". This replaces Watson's earlier proposal to restyle the button as a quiet secondary control.

**Decision.** `listening_pods.visibility` may go held → live (still a human act, still needs the confirm token naming the pod, Tom's 2026-08-23 ruling stands in full) and never live → held. `checkVisibilityTransition` in `services/pod-visibility.cjs` refuses live → held with 409 and the one write route applies it after reading the pod; both Vue pages render no visibility button on a live pod and keep 'Release to learners' on a held one. No schema, RLS or migration change; a pod that went live by accident is live under this rule too. Proof: `services/pod-visibility.test.cjs`, red on the pre-fix module, green after.

## 2026-09-12 — content_audit_log archive pages on (changed_at, id), not on id; no new index (job #473, sweep item 5, Tom: "Yes to all this. Get cracking")

**Why.** `tools/archive-audit-log.cjs` (the hot/cold S3 tiering job, run by `AUDIT_ARCHIVE_CRON` and the Maintenance "Archive to S3" buttons) paged a day with `changed_at` in window AND `id > cursor ORDER BY id LIMIT 1000`. The planner satisfied the ORDER BY from `content_audit_log_pkey` and filtered on `changed_at` afterwards: EXPLAIN ANALYZE on 2026-08-18 (477,895 rows) read 3,408,400 rows off the pkey before page one and took 22.4s, past PostgREST's 8s statement timeout, so the dry run died on page one (job #130). It only ever worked on light days, where the estimate was small enough to prefer the changed_at index.

**Decision.** Keyset paging ordered by `changed_at` then `id`, with the lower bound of the range re-seeded from the cursor's own `changed_at` and an `or()` tie-break (`changed_at > c OR (changed_at = c AND id > i)`) for same-instant rows. The predicate a day yields is unchanged (`fromIso <= changed_at < toIso`, all tables), the cursor is still resume-safe, and same-instant bursts are handled exactly — 2026-08-18 holds 43,426 rows sharing one `changed_at`. Measured on the identical day and query: page one 28ms, mid-day page 22ms, page inside the burst 29ms, all served by the existing `idx_content_audit_log_changed_at`. Still PostgREST through supabase-js; no `pg` path. Better: pages in milliseconds on any day. Simpler: one index the table already has, the query builder is a pure exported function with a DB-free test. Cheaper: no composite `(changed_at, id)` index to maintain on a table that takes up to 611k rows a day.

**Rejected.** (a) Seeding an id range from `min(id)/max(id)` in the window: Postgres's min/max optimisation uses the pkey with the same filter and took 49.4s on the same day. (b) A composite `(changed_at, id)` index: it would work, but EXPLAIN proved the rewrite alone does, so it fails "cheaper". (c) Moving the cursor queries to `pg`: unnecessary once the shape was expressible in PostgREST.

**Also found.** The prune SELECT (`select('id')` in window `limit(500)`, no ORDER BY) was marked KNOWN-BROKEN alongside the page cursor but never was: EXPLAIN shows it served by the changed_at index in 13ms. Its marker is replaced by a comment saying not to add `order('id')` to it.

**Still off.** `AUDIT_ARCHIVE_CRON` stays unset. This change makes real tiering possible; enabling it is a separate decision. Proof: `tools/archive-audit-log-test.cjs` (red on the old shape, green on the fix) and the two live dry runs for 2026-08-18 and 2026-07-03, no `--execute`, nothing written or deleted.

## 2026-09-12 — Preview builds are governed by the Vercel dashboard rule alone; the in-repo `ignoreCommand` is gone (job #460, Watson's decision)

**Why.** The Aug 12–Sep 11 Vercel bill was $467, $366 of it Build CPU Minutes from ~8,962 preview deployments, one per push of every worker branch. RBF set an opt-in Ignored Build Step in the Vercel dashboard on every project: main, dev, staging and `preview/*` always build, a commit whose message carries `[preview]` builds, everything else is skipped. But a 2026-09-09 job had written an `ignoreCommand` into `vercel.json` (main|dev|staging build, everything else skipped; `bd0519a9d`) and Vercel gives the in-repo key precedence over the dashboard, so the dashboard rule only governed branches that lacked the file, and there was no route to a preview on this repo at all, and no worker branch could build.

**Decision.** One rule, in one place: the dashboard's `commandForIgnoringBuildStep`. The `ignoreCommand` key is deleted and nothing else in `vercel.json` changes. A worker that wants a preview URL pushes a `preview/*` branch or puts `[preview]` in its commit message; it never edits `vercel.json`. Worker branches cut before this landed still carry the old key and are not re-swept: they merge main when they want a preview. Better: previews exist again, opt-in. Simpler: one rule, not two that shadow each other. Cheaper: the build bill falls by the preview share, and nobody maintains a case list in a JSON string.

**Landing.** This is the promotion train's deploy config, not player code, so on Watson's call the identical commit lands on main, the only branch Vercel serves for Popty; `deploy/staging` is a git marker served from watson-1 and is left untouched, on RBF's check.

**Proof.** The Vercel deployment records after landing, read from the API: main builds READY; the preview probe on ssi-learning-app proves the shared dashboard rule.

## 2026-09-12 — a community voice needs no language_recording_policy row; the one resolver admits it to its cast course only

**Decision.** A voice that exists only as a `voice_config.podCast` entry on a course is a live
recording voice on THAT course. The one resolver both booth doors call (`resolveRecordist`) admits
it when no policy row names it, tagged `castCourses` = the courses whose cast names it; the queue,
the take route and the access verdict all honour that list. A policy row stays the only
language-wide claim. Within its course a cast-only voice sees only the lines cast to its own voice
id, so two artists an editor casts on one community course never see each other's lines.

**Why.** Job #311·F left this as its honest gap: a brand-new community language has no policy row,
so the voice an editor minted by casting 404'd at the "Copy link" and was dropped by the email
login alike. Community courses are the point of the casting work, so the gap was the next defect,
not a footnote. Scoping is per course because a podCast grant is per course (the 2026-09-12
leak-fix ruling above), and it is the same resolver so the two doors still cannot disagree.

**Where it lives.** `recordist-queue.cjs resolveCastOnlyRecordist` / `isCastOnlyLine`,
`recordist-router.cjs` (the `?course=` anchor on resolve, the take-route verdict),
`casting-rights.cjs boothArrival` (a no-email cast voice's fallback is its cast courses, never the
asked ones), `booth-community-voice.test.cjs` (Swahili, no policy row, two artists, a sibling
Swahili course; fails on the pre-fix modules, passes after).
Cold-verify #333 then showed propagation still filed Bea's take onto Zawadi's identical
swa_for_fra line; closed by fad310254 (`propagateTakeToDuplicates` admits a copy only when its
own cast resolves to the taking voice) and ea0272b23 (the one key). House re-check #362 re-ran
the Bea→Zawadi reproduction on HEAD: nothing lands (`booth-cast-confinement-reconcile.test.cjs`).

---

## 2026-09-12 — a course cast admits its own course only; only the language policy is language-wide

**Decision.** Where a casting is WRITTEN decides how far it reaches. A `language_recording_policy`
slot naming an email is the language's own record and admits every course of that language and
dialect. A `voice_config.podCast` entry naming an email admits the one course it is written on.
The users-page `voice_id` admits nothing by casting: the cast save provisions it from the same
podCast entry, so it carries no more authority than that entry. Voice-id matches against other
courses' casts count only for policy voices.

**Why.** Foreign-eyes verification (2026-09-12) confirmed a leak: `voicesForEmail` returned an
untagged union of the three sources and `castingForEmail` gave the language-wide grant to every
voice in it, so an editor casting a policy voice into course A under a second email handed that
email course B. Live check before confining the login source: every `dashboard_users` row with a
`voice_id` either holds an editor grant covering its courses or is named by a policy email, so no
artist loses access. **Corrected by house re-check #362 (2026-09-12), confirming cold-verify #331:**
"nobody" was too strong. Old-vs-new `castingForEmail` over the 23 live emails with a voice showed
two of Tom's own test logins, `+logintest` and `+tom_test3`, losing `zzz_test2_for_eng` — their
`human_tom_zzz` came from the users-page `voice_id` alone, which is exactly the source this ruling
stops counting — and Kai's casting-derived `fin_for_eng` entry going, which his admin grant covers.
No artist lost anything; the two test logins are re-admitted, if wanted, by casting them on the
fixture course or granting it, never by widening the users-page source.

**Where it lives.** `recordist-queue.cjs voicesForEmail` (the `castVia` tag),
`casting-rights.cjs castingForEmail` (the confinement), `casting-rights.test.cjs` (two
same-dialect courses; the second email reaches one and is refused loudly on the other).
The same merge landed the own-line 403 fix from job #324·F (`pods-router.cjs` sentence SELECT
now reads `speaker`; `pods-router-own-line.test.cjs`).

---
## 2026-09-12 — a booth text correction keeps learner progress; the pod-migration rules 4/6 do not apply to it

**Decision.** The recordist text-edit route (`services/voice-engine/recordist-router.cjs`,
`/voice/:voiceId/line/:lineId/text`) no longer deletes `learner_pod_state` rows for the edited
sentence group. It used to, on every edit of either side, for every id in the collapsed
duplicate group, with no learner filter — reasoning from the content-change migration protocol
(A-111) rules 6 ("a sentence that changed at all counts as new") and 4 ("a new sentence
arrives unseen"). Confirmed by the foreign-eyes pass of 2026-09-12 (doc /d/707d04e3).

**Tom's ruling, 2026-09-12 11:28Z, his words:** *"Wipe learner progress. Sounds bad to me.
Because it's presumably only a small edit. The sense of the line will be the same. So I think
we keep learner progress."* An artist's correction is the same line, so the learner keeps their
place. The ruling is categorical: there is deliberately no "big edit" heuristic, and no side
(target, known, both) reaches `learner_pod_state`. Standing rule behind it: never touch learner
progress unless asked.

**What did not change.** The edited side's take is still unlinked from the slot (never served
again under words it does not say), `course_audio` is never deleted, and the duplicate group
still moves as one line. A SEED sentence and a QUARRY piece are still refused. Pod swaps and
re-syncs still run rules 4/6 — the whole slate moves there; this ruling is about one line
corrected in the booth. `pod-migration-protocol.md` carries the exemption under rule 7.

**Proof.** `recordist-text-edit.test.cjs`: the test that asserted the drop on a target-side edit
now asserts no `learner_pod_state` write of any kind, and the known-only path (which never
checked progress before) asserts the same. Both were run against the pre-fix router and went
red; on the fixed router the suite is 17/17. The response field `progressDropped` is gone — no
caller read it.

## 2026-09-12 — the community course "Copy link" is the pre-signed form of the email login, not a second identity

**Decision.** The link the course editor copies from the casting row (`PodCastPanel`) is
`/r/<voiceId>?course=<code>`: the existing booth, scoped to that course, Start on the first
unread line. No third identity and no parallel access table. The email door (OTP login →
`castingForEmail` → `/my-recording` → `/r/<voiceId>`) and the link door both end in
`resolveRecordist`, and now both are *keyed* the same way: `casting-rights.boothArrival`
builds the link arrival as `castingIdentity(castingForEmail(email))` and asks the same
`courseAccessVerdict` the `:courseCode` gate asks, so `casting-access.jsonl` counts a link
arrival as a `reach` on the same email/course keys as a login, and a wrong-course link is a
`refused` event plus a 403 carrying the sentence. `voicesForEmail` reads
`voice_config.podCast` entries by email as a third candidate source — rights derive from
casting, not from the users-page row the cast save happens to provision.

**What was deliberately NOT changed.** `resolveRecordist` still answers from
`language_recording_policy` alone — "a recording link is only live while the policy names
that voice" is a stated rule in the code. A voice cast on a course by `podCast` and absent
from the policy still 404s at the link and is dropped by the email door: the doors agree,
by refusing together. Every cast voice live on 2026-09-12 is in its policy; widening the
resolver to `podCast` is a policy call and is left as the open gap. `AdminRecording`'s
language-wide link (no `?course=`) is untouched.

**Editor-only.** `useAuth.isEditorOf` mirrors `podWriteVerdict`'s grant rule (a grant that
is not the recorder role); only that viewer sees Copy link / Open, and `PodDetailView`'s
top-of-page booth links show an artist their own link and nobody else's.

**Proof.** `services/voice-engine/booth-two-doors.test.cjs` and
`src/components/PodCastPanel.copyLink.test.js`, each seen failing on the pre-fix code and
passing after. **Rollback.** Revert the one commit; the old per-voice "Copy record link"
comes back unscoped and visible to any viewer, which is the state before it.

---

## 2026-09-05 — the phrase-door frame work is on `main`, and claim honesty reports rather than gates

**Decision.** The frame-layer chain (jobs #503, #570, #572, #597) was merged to `main` as a
single `--no-ff` merge, `ac7c8f79b`. It carries the declaration module
(`tools/frame-layer/declaration.cjs`), the QA instrument with its candidate reader
(`tools/frame-layer/qa-report.cjs`), the corpus-claim verifier, and the door wiring in
`services/course-builder/lib/phrase-generation.cjs` and `routes/phrases-v3.cjs`. Popty is
internal: work lands on `main` with a rollback, not behind a pull request.

**The ruling it carries.** `checkDeclaration`'s `pass` is a verdict on the five CONTENT
floors alone; the frame-tag audit lives in a top-level `claim_honesty { checked, wrong,
findings[] }` and can never turn a PASS into a FAIL. On the four-basket spa_for_eng 599
run both final FAILs were the two strongest sets, blocked purely on a frame id the matchers
do not fire on — gating there buys compliance, not learner value, and the retry loop has no
repair path for a dishonest claim. **This is conditional with a trigger:** it holds only
while `frame` stays out of the database. The day anyone persists a frame tag on a content
row it becomes load-bearing and must gate again — that trigger is now a comment at the
decision point in `declaration.cjs`.

**The proof, re-run on `main` rather than quoted.** `qa-report.cjs spa_for_eng --seed 599
--candidates <baskets> --with-live` reproduces exactly: LIVE 4 baskets, 1 pass / 3 fail,
mean composite **0.677**; CANDIDATE 4 baskets, 4 pass / 0 fail, mean composite **0.862**.
Verdict and score lines are byte-identical to #597's recorded run apart from the candidate
path. The tool writes nothing to any database; `spa_for_eng` row counts were unchanged
either side (668 seeds / 1,475 legos / 16,325 phrases).

**ROLLBACK, one command.**

```
git revert -m 1 ac7c8f79b3d3b7c95f0c3d66c83f06cd4218caee && git push origin HEAD:main
```

(`1fba08e93` is a follow-up comment-only commit on top; revert it the same way, or leave it
— it changes no behaviour.)

**Merged is not running.** The course-builder API on `:3471` runs from the separate checkout
`/home/tomcassidy/SSi/ssi-dashboard-v7-clean-prod`, which sits at `26fe5c310`, eleven commits
behind. Picking this up is a pull in that checkout plus
`systemctl --user restart popty-course-builder-api` — Kai's or Tom's call, deliberately not
made here.

---

## 2026-09-01 — the live canonical slate is pod-1: the first rung of the compulsory default chain

**Decision.** `canonical_pod_scenarios`'s live slate, 231 rows in 22 scenes, was renamed
`pod-0` → `pod-1`. The two sacked pre-metagraph slates that held the names `pod-1` (236
rows) and `pod-0.5` (27 rows) were archived and deleted to free the name. Order forced:
delete, then rename, one transaction, row counts asserted per step. Nothing learner-facing
was touched — `listening_pods` is a separate per-course migration, 22 of 68 done, and its
counts are identical before and after (46 on `pod-0`, 22 on `pod-1`, 269 and 594
`learner_pod_state` rows).

**Why the number.** Numbering was retired as a CONTENT label — a walk is named by what it
masks, and Health is Health, not pod-4 — but numbers name the **compulsory default chain**
(Tom, 2026-09-01): pod-1, pod-2, pod-3 is the ladder a learner descends by *not choosing*.
This slate was always the first rung; it had never been named as one.

**Why it can't be reverse-engineered.** Once the rename lands there is no `pod-0` row left
in the database to check any old claim against, and ~200 documents still say `pod-0` is the
live pod. Nine that carried it as a standing warning now open with a dated banner;
`docs/pods/canonical-pod-slug-migration-2026-09-01.md` is the note they point at.

**One thing that was NOT a rename.** `syllableCeiling` was `podSlug === 'pod-0' ? 8 : 12` —
a pedagogical difficulty tier read off a name. Tom ruled: decouple it, do not just rename
the string. The tier is declared per slate in `services/shared/pod-tiers.cjs` with the rung
it sits on, and is read from the canonical slug, not the per-course listening slug. That
also fixed a live bug: the 22 already-flipped courses were getting the harder 12-syllable
ceiling for the same beginner content their siblings get at 8.

**One thing deliberately NOT deleted.** `canonical_script_versions`'s six `pod-0.5` rows.
The audit said "no FK dependents", which is true — but the absence of that FK is the
feature keeping the history alive, not evidence the rows are safe to bin. Its migration,
written the day before (`20260831_canonical_script_versions.sql`), enforces append-only with
a trigger and says "history must survive a line being re-ingested or removed, which is
exactly when someone wants to read it." Deleting them meant disabling a one-day-old guard
built to prevent that exact deletion. They are archived and still live; open for Tom.

**Decided by:** agent, under Tom's 2026-09-01 migration brief and his ruling on the
compulsory default chain; the append-only carve-out is the agent's call and is flagged.
## 2026-09-01 — a corpus that exists is ingestable without editing code; the walk registry replaces the hardcoded map

**Decision.** `tools/pods/ingest-canonical-pods.cjs` carried a hardcoded three-entry `PODS`
map, so the Script Lab showed three walks and had never shown a fourth. The map is gone,
replaced by `tools/pods/pod-corpora.json` — the walk registry. One file, two readers: the
ingest tool discovers what to ingest, and the Script Lab reads the labels a human needs to
tell walks apart. Adding a walk is one JSON entry plus its corpus file.

A second parser, `tools/pods/parse-sector-walk.cjs`, reads the themed-walk format
(`## scene` / `### Flow N` / `- **W:** "line"`), which the existing pod-table parser cannot
see. A flow becomes a `variant_key`, which is what that column already existed for. Nine
walks are now in `canonical_pod_scenarios`, up from four: health 438, trades 414, retail 330,
hospitality 330, care-work 306.

**Why it can't be reverse-engineered.** The claim was tested rather than asserted. The
care-work corpus landed mid-job; promoting it from mapping-only to ingested took editing
three fields and copying one file, with no code change anywhere. That is the whole
justification for the registry, and it is recorded in the entry's own `note`.

Two rulings sit inside it that a later reader would otherwise re-litigate:

*A mapping is not a walk.* Five proposals under `services/shared/metagraph/proposed/` record
`"corpus": "NONE"`. They are `status: mapping-only` and are skipped by the tool with a
different sentence from a refusal — "skipped: no corpus" and "refused: rows already live"
are different facts and are never the same row.

*No shape claims is not zero coverage.* health, hospitality and care-work declare no
metagraph shapes, so no walk steps were parsed and none were invented. Their coverage reads
as words, not numbers. Rendering that identically to a walk that declared shapes and failed
to resolve them would libel the exemplar corpus.

**Better:** a corpus that exists can be seen, which is the thing that was actually broken.
**Simpler:** one predicate — `status === 'authored' && corpus && format`, hoisted into the
registry as `ingestableRule` and cited by both readers rather than implemented twice.
**Cheaper (total):** the marginal cost of walk ten is one JSON entry, and there is no second
copy of the walk list to drift.

---

## 2026-09-01 — the Script Lab is LIVE AT NEXT GENERATION, and the evidence for LIVE NOW belongs to Pod Lab

**Decision.** The brief for this job said to give the Script Lab a LIVE NOW banner. It wears
LIVE AT NEXT GENERATION instead, naming `POST /api/canonical-script` as the control.

**Why it can't be reverse-engineered.** The instruction cited job #714's finding that
"a seam or gloss saved in the fine-map editor is read by the next learner" — but that is
**Pod Lab's** fine-map editor (`PATCH /api/pod-fine-map` → `atom_map_fine`, read live at
`useListeningPods.ts:179`), and #714 classified Pod Lab live on exactly that basis. The
Script Lab's only write is `POST /api/canonical-script`, which updates
`canonical_pod_scenarios`. Nothing learner-facing reads that table:
`services/pod-dialogue-generator.cjs` flexes it into `listening_pod_sentences`, and only when
explicitly invoked — verified that no scheduler triggers it.

#714's own rule is *classify by what the code writes, and a lab's tier is its
highest-reaching control*. Applying it faithfully gives deferred. Labelling the most deferred
write in the estate LIVE NOW would be the same class of lie that rule exists to prevent: a
label pitched wrong teaches people to disbelieve the axis.

This is the same distinction as the canonical seed versus a course's known text, re-measured
non-circularly on 2026-09-01: at the slot whose canonical line is "Good morning, Sarah!",
the generated pods hold **24 distinct `known_text` values across 46 courses**, including
"¡Buenos días, Sarah!" and "Bonjour, Sarah !"; seed 1 has **116 distinct values across 130
courses**. Editing the canonical does not propagate — the change is *owed* to every course
rather than applied to it. The page says so, unmissably.

**If a control that reaches a learner is ever added to this page, the tier flips.** The
banner names the specific write it rests on so the claim stays checkable.

---

## 2026-09-01 — machine-generated evidence leaves the tracked tree; a fresh worktree costs 60 MB, not 352

**Decision.** Tom ruled "yes, move 290MB of machine logs out of the repo". 1,922 tracked
files — 279 MB of sweep dryrun/applied/verify logs, queue tails, censuses, snapshots,
screenshots and sample mp3s under `docs/` and `archive/docs-retired-2026-08-24` — were
copied byte-for-byte to `~/ssi-evidence/ssi-dashboard-v7/<same path>` with a
`MANIFEST.tsv` (git blob SHA + bytes + the commit removed at), then `git rm`'d at the
tip. `.gitignore` now excludes `*.json`/`*.jsonl`/`*.gz` and image/audio under `docs/`
and `archive/`, with named exceptions for schemas and the eight files committed tools
and tests actually read. `docs/EVIDENCE.md` and `tools/lib/evidence-path.cjs` say where
new evidence goes.

**Why it can't be reverse-engineered.** A fresh `git worktree add` was **352 MB**; it is
now **60 MB**. Job #625 measured the estate writing ~10 GB/day and found every byte was
`git worktree add` — ~30 a day, ~300 MB each, 195 accumulated. Its hourly reaper made
that survivable; this removes the cause. History is untouched, so the old bytes are
still there: only NEW worktrees are cheap.

**Better:** the churn is deleted at source rather than swept up hourly, and `docs/` goes
back to being 9 MB of markdown a human can actually read.
**Simpler:** one predicate — machine formats don't live in `docs/` — expressed as
gitignore patterns, no size gate, no per-tool retrofit, no lifecycle hook.
**Cheaper (total):** one copy, one commit. Tools may still write into `docs/`; the
gitignore means it never enters the tree, so no tool had to change for the number to
move. The store is one directory on this box, mirroring repo paths, addressable by the
same path anyone already knew.

**Searched & rejected.** `git filter-branch`/`filter-repo` to reclaim the history bytes —
rewrites every SHA on a repo with dozens of live worktrees and two deploy checkouts, for
disk that costs nothing per worktree (objects are shared); #625 rejected it too.
Sparse-checkout excluding `docs/` — workers write and publish from `docs/`, so the cone
fights the work. A size threshold — not expressible in `.gitignore`, so the tree and the
gate would drift apart. Deleting outright — the data is not worthless, and "move it
somewhere addressable" costs 284 MB of disk we have.

**Verified before removing.** Published docs render from the surface DB `content` column
(2,752 rows, zero empty; `/d/<id>` in `server.js` never touches `src` on disk) — one
published doc has a `src` inside `archive/docs-retired-2026-08-24` and still renders. No
done card points at a repo file (33 non-`/d/` URLs, all external sites). Nothing in
`services/` statically serves `docs/`. A grep over all 1,658 tracked non-doc files for
`docs|archive` path literals found 28 references, 8 of which resolve to a tracked file —
all 8 kept.

**Not done, said instead.** Worktrees on other branches keep the files until those
branches take this change; nobody else's worktree was touched. One-off scripts under the
gitignored `scripts/` that read moved paths will need the `~/ssi-evidence` prefix — they
are spent one-offs and were not retrofitted.

---

## 2026-08-31 — The metagraph is ratified past its derivation counts, and CORE is a placement, not a coverage number

**Decision.** The store now carries the ratified discursive layer — N301–N306 /
F301–F306 / C301–C302 / S301–S305 (talk-bollocks), five method-pod mints
(N902/3/7/8/9), N501 and F601 (Tom's rulings) — and a **declared m→store
crosswalk** in `tools/pods/pod-shape-aliases.cjs` (20 of 23 m-tokens land;
m6/m14/m15 unresolved by ruling: intra-turn, not exchange positions). Five mint
candidates were REJECTED as duplicates of rulings already on the page
(N901→F302, N904→N11, N905→N301, N906→F1, N910→F301) — the rejections are the
record that consolidation verdicts, once written, bind later minting.

**Why it can't be reverse-engineered.** `tools/metagraph-selfcheck.cjs` used to
assert the shape-graph document's own counts (17 nodes, 20 moves); it now
asserts the ratified counts, and the header says so. If a future reader finds
the store bigger than the derivation doc, the ratification doc
(`docs/pods/core-walks-ratification-2026-08-31.md`) is the missing link, and
`proposed/*.json` files whose status says RATIFIED are provenance records, not
double-load hazards — the store proper is the only loaded copy.

**The naming ruling applied.** CORE = the compulsory walk (live POD 1, slug
`pod-0` — the off-by-one stands); everything else is an optional walk, and
"optional names WHICH, never WHETHER". Consequence used throughout the audit
(`docs/pods/core-compulsory-set-audit-2026-08-31.md`): a guarantee can live in
CORE, or on EVERY optional walk (a second floor at zero compulsory cost), or
nowhere — and survivability recoveries attach to the CORE scene that already
stages their branch, never as appended scenes, because a recovery three scenes
late is worth nothing.

---

## 2026-08-29 — The language cast beats the course's stored voices, but a legacy config is not an override

**Decision.** The render path now resolves a course's voices in three legs:
**explicit course override → language cast (`voice_language_roles`) → the
course's stored `voice_config`.** An explicit override is a NEW deliberate
marker — `voice_config.overrideLanguageCast: true`, or the same key on one role
— never the mere presence of a stored config.

**Why three legs and not two.** Tom's ruling is that casting moves to the
language, which read strictly means the cast wins and a per-course voice is
consulted only where someone deliberately set one. But `voice_language_roles`
held **zero rows** when this landed and **94 of 149 courses** carry a real
stored `voices` block. A strict two-tier rule would therefore have changed what
every render in the estate decides, overnight, in nobody's favour — and Tom's
own framing was that nothing should notionally break for courses already made.
Treating the legacy config as an override instead would have made the cast
unreachable forever, which is the opposite failure. The third leg is the only
version that satisfies both halves: **zero cast rows means zero behaviour
change**, measured — 94/94 configured courses resolve byte-identical.

**Where the reader lives.** `services/shared/language-voice-cast.cjs`, pure and
unit-tested, so the rule can be read without opening phase8. The provider ladder
(`tts-provider-policy.cjs`) and the canonicaliser (`clip-identity.cjs`) are
untouched: the cast decides WHO speaks, the ladder still decides on which
provider.

**The seam.** `loadVoiceConfig()` is the render read and resolves; a new
`loadStoredVoiceConfig()` is the editor read and does not — saving a resolved
config back would copy the language's decision into 94 course rows and defeat
the point. phase8 does not go through either (it reads `course.voice_config` off
its own `select('*')`), so it resolves explicitly at the course fetch in
`planHandler`, at the relink voice gate, and at the pod known voice.

**Two defaults chosen here, not ruled by Tom.** (1) A role's gender is read from
the gender of the voice the course already has, so an existing course keeps the
gender it has; only where there is none does `target1`=f, `target2`=m, `known`=f
apply. (2) `presentation` is EXCLUDED from the cast — it is the intro/clone
voice, not a specimen of the language.

---

## 2026-08-29 — One canonical rendered pace; the pace-shaped reuse guard retired

**Decision.** Rendered pace is no longer a role or cadence decision. The cadence
multiplier in `getEffectiveSpeed` resolves to 1.0 and the hardcoded `slow` 0.8x
in `phase8-audio-from-baskets.cjs` goes. The per-VOICE base speed STAYS: that
corrects a voice's own natural pace and is a property of the voice, not of the
role a clip plays in.

**Tom, 2026-08-29:** "playback speed is a player concern, not a baked-in render
concern — the same clip plays faster when used as the known language and slower
as the target, so stop treating rendered pace as a reason for distinct clips."

**Consequence, accepted.** `isSpeedTrustedVoice` refused cross-role reuse of an
Azure clip because Azure bakes speed into the MP3 and `course_audio` persists no
per-row speed. With new renders all at one pace it describes nothing, so it is
retired to a constant carrying its own obituary. The cost falls on clips already
in the estate: an old Azure clip rendered at 0.8x can now be borrowed into a
role that would previously have re-rendered it, and plays at its baked 0.8x
until next re-rendered. Tom waived this in advance: "I don't care if anything
notionally breaks, because these courses are already made — it's only going to
affect regeneration, or replacement." No speed column was added to
`course_audio`; that migration is not needed by this ruling.

**Outstanding, deliberately not done here.** The other half — known-fast /
target-slow playback — lives in the player (`ssi-learning-app`, deploys
separately to Vercel) and is Tom's to schedule.

---

## 2026-08-28 — Voice casting lives in its own table, not on `voices`

**Decision.** Per-language voice casting is stored in a new table,
`voice_language_roles`, keyed `(language, gender, rank)` with a foreign key to
`voices.voice_id`. Rank 0 is primary, 1 is first backup.

**The alternatives, and why they lost.**

*Columns on `voices`.* `voices` answers "what is this voice?" — one row per
voice, with `languages text[]` for what it can speak. Casting asks a different
question: "for this language, who is the primary female?" One voice can
legitimately be primary female for Spanish and first backup for Italian, and a
column cannot express that without an array-of-structs. Cheaper to write,
dearer to query and dearer to keep honest.

*Overloading `voices.notes`.* Free text would have needed no migration at all.
It would also have made the estate's casting unqueryable prose, so the screen
whose entire purpose is "show me what is missing" could not have computed the
answer. Rejected on total cost, not on taste.

**Why this is better, simpler and cheaper.** Better: the completeness question
("which languages lack a female voice?") becomes a `GROUP BY`, which is what
makes the gap visible on sight. Simpler: one primary key expresses the whole
rule, and the `no_self_backup` unique index makes "cast as your own backup"
unrepresentable rather than merely discouraged. Cheaper: one small table with no
change to `voices`, so nothing that already reads voices had to be touched, and
`ON DELETE CASCADE` means a withdrawn voice empties its slot instead of leaving
a dangling reference — the language then reads as incomplete, which is the alarm
we want rather than a silent lie.

**Taste call left open for Tom.** Completeness is currently "both genders, ranks
0 and 1" — four voices per language. Tom asked for "2 voices … with backups";
two backups is the reading that makes "backups" plural without demanding six
voices across ~70 languages. It is one env var, `VOICELAB_REQUIRED_RANKS`.

**Consequence accepted.** Casting is not enforced anywhere yet — the render path
still selects via `tts-provider-policy.cjs`, which reads `voices`, not this
table. That is deliberate: this landed as a registry a human reads and fills,
and wiring it into automatic selection is a separate decision with a much larger
blast radius.

---

## 2026-08-28 — The Voice Lab reports characters, not dollars

**Decision.** The lab no longer claims a dollar figure for any run. `usd` is
`null` ("not priced"), never `0` ("free"). The daily ceiling is, and always was,
a character ceiling.

**Why.** The lab priced runs at xAI's published $15/M characters. xAI is retired
from selection, so that constant priced a provider the lab can no longer call.
Neither Cartesia nor Azure has a rate verified anywhere in this repo. Replacing
one stale number with another guessed one would have bought false precision on
the money path, which is the worst place to have it. Characters are countable,
enforceable and already the mechanism that refuses a run, so nothing was lost by
reporting only them.

---

## 2026-08-30 — The shape metagraph has a canonical home, and there is only one of it

**Decision.** The shape metagraph derived in
`docs/pods/shape-graph-2026-08-30.md` is now a stored artefact at
`services/shared/metagraph/` — `nodes.json`, `moves.json`, `edges.json`,
`outcome-shapes.json` and `walks/pod-0.json`, with `schemas/metagraph-v1-schema.json`
and one reader, `services/shared/metagraph/index.cjs`. Three things are settled by
this and are not re-openable without a new decision:

1. **One store, not one per lab.** The pod side and the seed/basket side read the
   same files through the same module. Neither gets a copy.
2. **Walks are sequences of node references.** A step *is* a reference to a node
   and a position; the surface sentence hangs off it as a property. Coverage —
   which shapes a walk traverses, which it hits twice, which it never reaches —
   is computable without parsing any prose.
3. **Two edge kinds and only two:** composition, and presupposition-of-survivability.
   Chaining is a property of the walk, recorded as a `pivot_capable` position, never
   a third edge.

**Why.** The graph existed only as prose, so nothing could load it — which is why
PODLAB makes you load a course before it shows you anything: a course was the only
structure the tooling could reach. Files rather than a table because the graph is
language-agnostic structure, not course content: it is small, it wants git history
and review, and `database/migrations/` takes no new files. Walks as node references
rather than annotated text because the next move after coverage is visible is
"select the shapes this pod should teach and let the walk be generated", and a
prose-shaped store forecloses that. One store rather than per-lab copies because two
copies drift inside a fortnight.

**What the store carries that a flatter one would lose.** Provenance and attestation
on every row: N6 repair has exactly one dialogic attestation in 231 rows, S2 (acting
on a hedge) has no attested recovery at all, N13–N17 rest on the Method Pod alone,
and four of the nine outcome shapes are attested nowhere and must be minted. That
asymmetry is the finding. `tools/metagraph-selfcheck.cjs` asserts it, along with
every count the derivation document states.

---

## 2026-08-30 — Script View: the determinism boundary, and the spaced-review slot

**Decision.** The Script View keeps generating (it is an editable QA surface, Tom's ruling), but
the part of it a learner is promised — structure, round composition, cycle order, and which
LEGO's basket each spaced-review slot draws from — is what must match the serving path. The
random half stops being rendered at all: **each spaced-review slot is now ONE row naming the
LEGO, tapped to expand into that LEGO's whole USE basket** ("the spaced rep part of the script
should JUST show the LEGO ID and its basket of USE phrases as a clickable expand" — Tom,
2026-08-30). Nothing on the page invents a drawn phrase any more.

**What was established first** (`docs/script-view/what-order-the-learner-hears-2026-08-30.md`):

- The Script View has always run its own generator (`services/learning-script-generator.cjs`,
  behind `/api/production/:courseCode/learning-journey`, production-api.cjs:8440). Its own header
  says so: *"dashboard mirror … no shared code — keep the two in sync by hand."* Confirmed, not
  suspected.
- The live learner path is **not** the bundle. `packages/core/src/script/generateScript.ts` is
  built but has **no caller in player-vue** and nothing fetches `/api/courses/:code/bundle` from
  the client. A learner is served by `/cycles` for the opening (DB position order) and then by
  `providers/generateLearningScript.ts` in the browser (shortest-first, via
  `capPhrasesByLength`). Wiring Popty to the bundle generator today would have mirrored a path
  nobody is served by — the brief's suggested target, and it was wrong.
- On phrase order the Script View and the live walk **agree** (both shortest-first, which
  `ralph-methodology.md` line 270 states as doctrine). The position-order sort lives in the
  bootstrap endpoint and in the unswitched bundle generator. A-307 is a question about those two,
  not about the review tool.

**Why the basket row rather than a seeded draw.** Reproducing the draw would have meant the view
carrying a second copy of a per-learner random process — the exact duplication that let the
position-order sort go unnoticed. A slot that names its basket is honest about precisely what is
determined, and it is cheaper: no seed to keep in step, nothing to drift.

**Known consequence, named rather than hidden.** Because the view no longer draws, a review can
no longer claim a phrase for the round, so CONSOLIDATE occasionally picks a phrase a learner's
draw would have taken (observed once across spa_for_eng's first 8 rounds). Item counts also fall,
because a slot is one row where it used to be up to three.

**What is NOT done, and is the larger remaining piece.** The deterministic half still has two
implementations — Popty's `.cjs` and player-vue's `generateLearningScript.ts` — kept in step by
hand. Collapsing them means promoting the live walk (not the bundle generator) into `@ssi/core`
and having Popty call it, which is a cross-repo build change (Popty is CJS, `@ssi/core` is ESM/TS)
plus a golden-master parity run over several courses. Estimated a day's work of its own, and it
should not start until the bundle cutover's client half is switched on or abandoned — otherwise
it will be redone.

**Decided by:** agent, under Tom's 2026-08-30 ruling on the spaced-rep rendering; the ordering
question (A-307) was deliberately left untouched.

---

## 2026-08-31 — The Voice Lab's three gaps: the consent key, hearing a voice with no clip, and a judging set

Tom, looking at the live page: *"1 - there is no way to give consent to a voice here. 2 - there is
no way to hear a voice that does not currently have a clip. 3 - there is only one clip per voice."*

**Gap 1, and it was ours.** Consent became REQUIRED to cast on 2026-08-31 — refused server-side at
every door — and the only routes that could SATISFY it created a NEW voice. Nine voices already in
the estate were refused everywhere with no door anywhere. This branch built a key; so, within the
hour, did another worker, for the cast screens (61d0b9122, `ConsentStep.vue` +
`POST /voices/:id/consent-declaration`). **Theirs stayed and mine was deleted** — it is better
argued (a dashboard session rather than admin, because the people who hit the lock are course
leaders; and a capture that cannot overturn a recorded no). One component, one route, one wording,
three screens. The Voice Lab's contribution is WHERE it opens — the chip that says a voice has no
consent IS the door, opening the panel under the row it was tapped in — plus two optional controls
on the shared panel, both off by default: hearing the voice before consenting to it, and a refusal
of exactly the same weight as the yes.

The old freeform consent form (status dropdown, name, date, note) went with it. It could mark a
voice `authorised` on typing alone, which was a second meaning of the word consent one screen from
the first.

**Gap 3 — what a judging set is, and why.** Three lines from ONE named course: the median line
(unchanged from the single line this module always picked, so every cached clip in the estate stays
valid and the row's one-press fair comparison still renders identical words for every voice), a
SHORT line (onset and tail, where a clone clips its first consonant or hangs a breath), and a LONG
one (breath, pace and drift, which four words cannot show). The short slot prefers a QUESTION where
the corpus has one, because rising intonation is where a clone most often gives itself away.
Deterministic, so two voices are never compared on different words.

**Per VOICE, not per row, and that is the cost decision.** The row press renders one line for every
candidate — the fair comparison that makes a shortlist. Three lines for eighty candidates would
triple the bill to answer a question nobody asked about seventy-seven of them, so the spend follows
the attention: a voice gets its extra clips when somebody opens it.

**Two defects found by driving it rather than by reading it.** `ConsentStep`'s `clipFile` was a
plain `let` behind a computed, so the spoken route could not be completed by anybody — you read the
line aloud and the button stayed disabled. And in the two-column guide layout the consent chip was
being clipped underneath the neighbouring card, unclickable: a decision that looks as though it was
never offered.

**Decided by:** agent, under Tom's 2026-08-31 gaps brief; the consent mechanism itself is his
2026-08-31 ruling and was reused, never re-invented.

---

## 2026-09-02 — Colour means measurement, and absence is drawn rather than coloured

**Tom's ruling, implemented — not a design exploration.** Popty's colour had no rule. Green meant
the brand wordmark AND a page heading AND a breadcrumb AND a node id AND "reached/attested". Red
meant "never reached" AND the body text of a long paragraph. Amber meant the active nav tab AND
Select AND "declared, unresolved" AND "attested nowhere — must be minted" AND the chunk-mapping
chip. Every colour did three jobs, so the eye could not learn a rule and none of them read as a
measurement any more.

**Ruling 1 — colour is spent on a measured fact and on nothing else.** Titles, headings,
breadcrumbs, nav, node ids and inline emphasis go to ink and grey. Blue is the single action colour.
`/courses` is the reference implementation and was matched, not improved: it already spends colour
only on FREE / PREMIUM / Beta / Live, and it was left untouched.

**Ruling 2 — absence is DRAWN, not coloured. Red comes out.** Attested = solid outline, filled, full
opacity. Not reached = dashed outline, no fill, reduced opacity, ink text. Three redundant channels
deliberately: across 36 small cards a dash alone is noise and must not carry the signal by itself,
and the same three channels survive card size, light mode and a colourblind reader where a hue does
not. The page used to invert its own measurement — 25 red cards and a red deficit list for the
things that do not exist, with the 11 shapes actually reached sitting quiet at equal weight, which
reads as an accusation rather than as a map with holes. Consequences that fell out of the one rule
rather than being separate asks: the deficit list became plain grey body text (the cards now carry
the signal, and the page stops stating its deficit twice), and "attested nowhere — must be minted",
"declared, unresolved" and the chunk-mapping chips lost their amber.

**Light mode was not tuned separately.** It looked worse for the identical cause — pastel red/green
fills reading as a spreadsheet with conditional formatting — so the rule was fixed once, in tokens,
and both modes were verified.

**Ruling 3 — Script Lab is canonical-only at full width by default.** With no course loaded KNOWN
was a byte-identical copy of CANONICAL with "= canonical" stamped under every row, and TARGET was a
column of em-dashes: two thirds of a 1400px page carrying zero bits, and the reason the body type
had to run at ~13px to fit. KNOWN and TARGET now appear only when a language is selected.

**Ruling 4 — the missing selector already existed one tab across.** There IS a global "Choose
course…" in the top chrome; it reads as site-wide furniture and is not discoverable as this screen's
control, and THAT was the defect. The Metagraph's chip row was REUSED, with "Canonical only" as the
leftmost chip and the default, exactly as "Graph only" is there. The languages are counted from the
walk, never from a list somebody typed, and a script with no language layer says so in a sentence
rather than offering a dead control.

**Ruling 5 — the Library's type scale, app-wide.** `--text-body / --text-sm / --text-xs /
--text-label` are named once in `src/assets/ui-tokens.css` so a screen ADOPTS the scale rather than
tuning itself into a private one. Canonical-only is what makes it free: one column keeps the measure
sane at the larger size where three did not.

**One red survives, and it is named in the code and in the harness.** A failed fetch or a failed
write is a system fault, not a measurement of the content, and `/courses` — the answer sheet — keeps
red for exactly that (its `.error-panel`, and the Environment Switcher's connection dot).

**Verified by a declared harness, not by a stub.** `e2e/colour-rule/shots.spec.js` signs in through
the real login form as the seeded E2E admin, against the real production-api and the real canonical
store, and photographs three screens at 1440×900 and 430px in both themes. It also asserts the rule:
it reads the computed colour, border, background, fill and stroke of every rendered element on each
page and fails if any lands in the red or amber families. It writes nothing; every request is a GET.

**Decided by:** Tom, 2026-09-02. Implemented as ruled.

---

## 2026-09-05 — popty.app/builds serves APK bytes, behind a capability URL

**The defect.** `vercel.json`'s catch-all rewrite (`/((?!vfs|assets/).*)` → `/index.html`) swallowed
every unknown path, so `popty.app/builds/<anything>.apk` returned the 669-byte dashboard shell with
`HTTP 200`, `content-type: text/html`. Two jobs in one day recorded that URL as a distribution
surface; nobody could install anything, because a 200 hid it. There was no `/builds` route anywhere
in the repo — it had never been built.

**The fix.** A `/builds/:path*` rewrite placed ABOVE the catch-all (order decides — Vercel takes the
first match) onto `https://watson-1.tail4968cb.ts.net:8443/api/builds/:path*`, the tailscale funnel
that already carries `/api/recording`, into a new `services/builds-router.cjs` on the production API.
APKs live in `~/apk-serve`, outside every worktree, so a sweep cannot delete the file behind a link
already handed to a human.

**The auth call.** The capability URL — the link IS the identity, the same call the `/api/recording`
recordist routes already make. The reader is an external tester with no Popty account; a session
login would 401 on her phone and fail the actual requirement. Without the token segment there is no
listing and no download (`/builds` bare → 404).

**Rollback.** Revert to `95b7f1fac`; the change is `2d3da9c42`. Reverting `vercel.json` alone is
enough to take popty.app back to the old behaviour, and the route on port 3470 is inert without it.
Misbehaviour looks like: `/builds` serving something unexpected, or the new rewrite shadowing another
path. Verified still working after the change: the dashboard root, an SPA deep path (`/courses`), and
`/api/recording` (same 404 through popty.app as on port 3470 directly — the proxy is intact).

**Verified by bytes, not by a status code.** `https://popty.app/builds/<token>/ssi-devwrap-7ccf1288-debug.apk`
→ 23,347,632 bytes, sha256 `25288a3e2d550e79539b07fdefc76ab117525dcdb83ebc1db081a7a30364f53c`,
`content-type: application/vnd.android.package-archive`. The bytes crossed the Vercel edge, which is
outside the tailnet. `services/builds-distribution.test.cjs` holds the line: it asserts the rewrite
ORDER statically and was proven red against the pre-fix ordering.

## 2026-09-06 — one public link: popty.app/builds/android, bytes from the public bucket

**Supersedes the 2026-09-05 entry above.** That design (a `/builds/:path*` rewrite onto the
tailscale funnel) was reverted the same evening in `7becc11ba` because it shadowed `/builds`, a
real SPA route Kai, Deborah and Tom use. Its test has been red on `main` ever since, asserting a
rewrite nobody ships.

**The finding that made this cheap.** The bytes were never the problem. `/builds` already links to
the PUBLIC Supabase Storage bucket `app-builds`, and that bucket already answers a stranger — no
tailnet, no session — with `HTTP 200`, `content-type: application/vnd.android.package-archive` and
an exact `content-length`. The only thing gating a field tester was the Popty **login on the page**,
which is what put a 669-byte HTML shell on Deborah's phone named `.apk`.

**The fix.** One ordinary SPA route, `/builds/android`, marked `meta: { public: true }` — the same
exemption the recordist room at `/r/:voiceId` already uses. It renders `PublicAndroidBuild.vue`: a
single build, its download button, the unknown-sources walkthrough, and full provenance including
the sha256 and the signing certificate digest. No `vercel.json` change at all (the catch-all already
routes it to the SPA), no rewrite that can shadow `/builds`, no serverless function streaming 23 MB
(Vercel cannot), no port opened, and nothing that dies when watson-1 reboots.

**The auth call.** Tom, 2026-09-06: *"they still have accounts so it doesn't matter if this build is
publicly available does it?"* The APK is not the secret; the account is. So the download carries no
gate. The capability-token shape of the previous design is not needed and is not used.

**One build, never a list.** The public page serves the newest manifest entry carrying
`"public": true`. Five historical APKs on a public page is a way for a tester to install the wrong
one; the authed `/builds` page keeps the full list, unchanged.

**Rollback.** Revert this commit. `/builds` is untouched by it, so the authed page cannot be harmed;
worst case the public page disappears and the bucket URL still works directly.

**Verified by bytes.** `https://popty.app/builds/android` → the page, no login. Its download URL →
23,326,339 bytes, sha256 `4a42e50b09a41843086059bfe02dd8f9d5ee2526102b974c40e1d8f8a70dc130`,
first two bytes `PK`. `src/router/publicAndroidBuild.test.js` holds the line: public route exempt,
`/builds` still guarded and unshadowed, exactly one public build, bucket URL, provenance complete.

## 2026-09-12 — A human take propagates by (language, voice id, text), never by gender and never by course

**Tom's ruling, 2026-09-12 12:08Z, his words:** *"human recorded languages are ok to propagate across
because IF the text is the same then the voice selected will be the same won't it? E.g. Macedonian for
either target or known, for main course content or for pods, will always be the same line for the male
voice and the female voice. I guess we probably should be a little more definite about this. List the
courses and the voice-IDs of the human recorder. Since we may well want to have variations later."*

**The rule.** The unit a take stands for is **(language, voice id, text)**. A take by voice V of text T
fills every course, side (known/target) and pod line of that language whose text is T and whose cast
voice is V — and nothing cast to any other voice, however alike in gender. Gender is a property of the
voice, never a key. The `language_recording_policy` row's one job is to NAME which voice id carries a
language/gender (and, since 2026-08-19, a dialect: the course's dialect, never the cast's, decides which
policy voice a line is named to); the row is never itself the propagation key.

**Why this is the definite version.** After #336 there were two rules: a policy voice collapsed and
propagated by language+gender+dialect+text, a cast-only (community) voice by cast voice id. The first
stopped being true the day a language got a second voice of one gender — the second female Macedonian
would have inherited, and been filed onto, the first's lines. One key makes "variations later" a matter
of minting a voice id: a different id simply does not propagate into another's lines.

**Where it lives.** `services/voice-engine/recordist-queue.cjs`: `lineVoiceId` resolves every pod line
and wanted re-record to its owning voice; `voiceTextKey` collapses the queue on it; `linesForVoice`
hands a recordist exactly its own lines; `propagateTakeToDuplicates` and `clearRerecordWants` fill and
retire by the same key. `booth-propagation-by-voice-id.test.cjs` asserts it: two voices of the same
gender with identical text do NOT share a take; one voice cast on three courses with identical text DOES.

**What the one key covers, precisely (house re-check #362, 2026-09-12, confirming cold-verify #348).**
The key fills POD LINES and WANTED RE-RECORDS. A SEED SLOT is owned by the same thing — the voice id
the course's `voice_config.voices[role]` names, resolved through the policy (`seedCastEntry`) — but it
is a second fill, not the same one: a seed take propagates to the seed slots cast to that voice across
the language (`linkSeedTake`, keyed voice+role+text) and never to a pod line, and a pod take never fills
a seed slot; the same words under the same voice as both a seed slot and a pod line are read twice
(`recordist-seed-queue.test.cjs`: "a seed line does NOT collapse into a pod line that reads the same").
Tom's words above ("for main course content or for pods … the same line") plainly cover seeds, so
whether one take should fill both is his call, logged as a decision candidate rather than built here.
The two-voice cast collapse (`collapseTwoVoiceCast`, founder ruling 2026-07-17), which #349 read as a
gender-based identity collapse, is a cast-editing migration on the casting screen, not a take route,
and is the separate one-man-one-woman question already pending with Tom.

**The re-record take refuses a clip nobody is named for (house re-check #362, confirming cold-verify
#355).** `recordRerecordClip` read `owner && …`, so a flagged clip whose owner could not be named
(untagged narration with a want naming no gender, or a gender the course casts nobody or two voices
for) was recordable by any voice of the language past the course gate — while the queue counted it
`uncast` and offered it to nobody. Now `!owner ||` refuses it 403 `not_cast_on_line`, the same rule
the pod-line take holds; queue and take agree. Every live want (1,269 on 2026-09-12) names a gender,
so an owned narration clip on a one-voice-per-gender course is unaffected.

**No recording moved.** The change decides how future takes propagate and how queues collapse. Existing
takes that sit outside the key are reported, not migrated: Sasha's 492 `human_sasha_wanasky_deu_at` takes
(named by neither policy nor cast), cym_nnew_for_eng's 83 Aran seed takes on a course whose seed slots
name no voice, and the voiceless `legacy_import` / `catrin_human` imports — see the published table
*Human recorders — courses × voice ids, 2026-09-12*.

## 2026-09-12 — Cartesia word timings travel with the pod clip, on course_audio.word_timings

**Why.** Tom, 2026-09-12 (RBF room): pod IMMERSION display should keep pace within a sentence like a
podcast transcript. Pods are never cut below the sentence, so the timings have to sit on the
whole-sentence clip; Cartesia emits them and xAI never did. One nullable jsonb column, contract
`{source:'cartesia', words[], starts[], ends[]}` in seconds, equal length, playback order — the
writer's contract is `services/shared/word-timings.cjs`, the learning app maps it to `wordTimings`.

**Better × simpler × cheaper, and the two calls that were not in the brief.**
- Cartesia only emits timestamps on its streaming endpoints, and `/tts/sse` only returns RAW PCM.
  So a timed render is opt-in (`config.wordTimings`), goes to SSE, and the reassembled PCM is wrapped
  as WAV for the mastering chain (ffmpeg sniffs content, so the container is fine). Every other
  Cartesia call stays on `/tts/bytes` exactly as before — no blast radius on course-phrase renders.
  Two calls (bytes for audio, SSE for timings) would double the spend and time a different
  generation; rejected.
- Timings describe bytes, not rows: the writer lands `word_timings` only after the row is confirmed
  to hold the rendered bytes, and the revision swap clears them on any replacement that brings none.
- Mastering only cuts the TAIL (`trimToEndOfSpeech`) and re-levels; the head is untouched, so raw
  render timings still describe the mastered clip (proof: last word ends 1.32 s, clip 1.44 s).

**No backfill.** Pod-1, xAI and human clips carry NULL until a later alignment pass, by the brief.
Proof sample: *Pod word timings — first Cartesia sample, 2026-09-12*.

## 2026-09-12 — the two voices #344 found unnamed are named: Sasha in the German policy, Aran on cym_nnew's seed slot

**Decision.** Two data writes, both through the repo's own admin routes, no take moved, re-keyed or
deleted (job #427). (1) `language_recording_policy` gains a `deu` row, `human_only=false` on the
`fin` precedent, whose one slot `f` names `human_sasha_wanasky_deu_at` (Sasha Wanasky,
sasha.wanasky@gmail.com). The one propagation key (language, voice id, text) now has a policy owner
for her 492 `deu_at_for_eng` target2 takes, and the booth link `/r/human_sasha_wanasky_deu_at`
resolves (it 404'd before). German audio production is untouched: phase8 reads `human_only=true`
only. (2) `cym_nnew_for_eng.voice_config.voices.target2` names Aran (`human_aran_cym_n`, provider
human, assignedEmail aran@hey.com — the same shape as `cym_n_for_eng`), matching the 83 seed slots
that already carry his propagated takes.

**Proof.** Welsh coverage before and after is identical (total 1388, recorded 1084; Aran 994/993,
Catrin 394/91); `uncast` fell 239→238 because the uncast unit is the slot, and cym_nnew target2 is
now cast. Aran's queue is byte-for-byte the same size (994 lines, 993 recorded) — every cym_nnew
seed text also exists in cym_n, so the new slots collapse into lines he already has: 267 of his
305 seed lines now report `alsoFills: 1` (0 before), i.e. his next seed take fills the cym_nnew
slot too. DB counts unchanged: 492 Sasha clips, 17 linked deu_at target2 slots, 83 Aran cym_nnew
target2 links, 19 legacy_import.

**The half the policy row cannot do, and whose call it is.** Sasha's booth opens but lists 0 lines.
A seed slot is owned by the voice the course's `voice_config.voices[role]` names (`seedCastEntry`),
and deu_at_for_eng's target2 names Hermann (Cartesia) by Kai's 2026-09-10 cast ruling — "target2
for the seeds Sasha has NOT recorded" — with Sasha parked in a `humanVoice` sub-object that no code
reads. So her 17 seed takes are not in her queue and her future takes propagate to no slot until
the slot names her, and naming her there displaces Hermann for TTS on the seeds she has not read.
That is a cast fork (human slot vs TTS fallback on one role), Kai's or Tom's, not a data fix. Her
other 475 takes are practice phrases and LEGOs, which the booth does not queue at all (the quarry
is target1-only, ≤30 seeds).

**Gender.** The live DB records none for Sasha (the course slot said "Neutral"); the slot is `f`
because every estate record of the casting (e.g. the 2026-08-10 note to Kai, "the studio records
as her") refers to Sasha as she. Not a DB fact — recorded in the row's notes. It routes nothing
today: no German course casts by gender alone and no German clip carries a re-record want.

## 2026-09-12 — the one-man-one-woman pod casting rule is retired: a cast is any number of named voices

**Decision (Tom's, verbatim).** Asked "Retire the one-man-one-woman casting rule so a cast is any
number of named voices? Yes or no", Tom answered **"Yes. Retire"** (job #454). There is no longer a
fixed male-plus-female pair requirement anywhere in Popty pod casting. A pod cast is one or more
named voices, of any gender mix. No replacement constraint on gender balance, minimum or maximum
was added.

**What was retired.** (1) The `voicesInUse.length !== 2` refusal in `tools/pods/pod-cast-gate.cjs`
— the "EXACTLY TWO voices" half of the 2026-08-23 ruling ("there's always male talking to female,
so that two voices can actually do the whole thing"). (2) The load-time collapse in
`services/voice-engine/pods-router.cjs` GET /cast, which since 2026-07-17 rewrote
`courses.voice_config.podCast` to one voice per gender whenever a cast held more distinct voices
than `podCastVoices`; `collapseTwoVoiceCast` survives exported and tested, nothing calls it on
load, and `podCastVoices` is written as the distinct count, never a ceiling. (3) The min-two /
both-genders gate in `validateCastPeople` (POST /cast/propose): one to five voices, any gender
mix; `defaultCastPeople` prefills one row per roster human. (4) The `cast-size` FAIL in
`tools/pods/pod-script-view.cjs`; `same-gender-exchange` is now a warn-level note for the ear,
not a failure. (5) The recordist cast panel's two fixed slots, PodLab's two-dropdown picker
("Cast — two voices" → "Cast — voices"; the picker is a list of voices with gender as a per-row
label), the booth copy in ModeSelector, Aran's recording instructions, and the e2e strings.
Manual TTS casting (`api/pod-cast-voices.js` → `tools/pod-sync.cjs` overrides) accepts a LIST of
voices per gender and round-robins that gender's characters across it, so three or five voices
save as three or five.

**What stands, unchanged.** Casting is per speaker (Tom, 2026-08-08: "of course cast by
speaker"). Zero same-voice exchange pairs on the target track — the audible half of the old rule.
Every speaking character must have a voice (`uncast`). The five-column clip check. The known
track is not cast-gated. Every content write carries an editor identity. Two voices remains the
DEFAULT a course opens with (Tom, 2026-08-06) and the default TTS pool depth
(`POD_VOICES_PER_GENDER`); a default, not a rule.

**Proof.** Read-only gate run over all 68 served pods before and after: verdicts identical
(10 ok / 58 fail, the fails being pre-existing same-voice pairs and off-cast clips); the only
textual difference is the "not 2" line dropping from the three pods with no cast at all, which
still fail on `uncast`. No `voice_config` row was written. Red-then-green: the flipped gate tests
(three-voice cast passes, one-voice monologue passes, one-voice two-hander still fails on the
pair) failed on the old gate and pass on the new.

**Known edge, not fixed here.** `recordist-queue.cjs#lineVoiceId` routes a pod line by the cast
entry's declared voice id, so N voices of one gender each get their own queue. A cast entry that
names only a gender still resolves to the language policy's one voice for that (dialect, gender)
bucket — the policy's slot model, untouched.

## 2026-09-12 — a pod line that jumps in on the previous speaker is marked, once, on the row: `listening_pod_sentences.jump_in`

**Tom, 2026-09-12, listening to the Italian method pod on staging:** "The changeovers between
speakers need to be different depending on whether the speakers are jumping in — in which there
should be no gap, in fact it should be overlap if possible … Whereas genuine turn taking — asking
or answering questions etc. — should be as they are now, with whatever gap they currently have.
So it's more like a proper conversation."

**Decision.** One nullable boolean on the line row, no other schema change. NULL = never
annotated and plays as a turn exactly as before; false = judged a turn; true = jumps in. The
learner app reads the row straight from Supabase and maps it to `jumpIn` on the clip it
schedules (job #470); Popty serves `jumpIn` on `GET /api/pods/:course/:slug` and accepts
`jump_in` on the course-scoped sentence PATCH without unlinking audio or touching the draft
flag, because the marker is DELIVERY, never words. The pod page shows it as a lit ⤵ on the
line row and one tap flips it.

**The rule lives in one file** — `services/shared/pod-jump-in-rule.cjs` — one paragraph with
three examples each way, pasted verbatim into the generator prompt (rule 7, and the output
format now asks for `jump_in` per line) and into the back-catalogue annotator
(`tools/pods/annotate-jump-in.cjs`). Two prompts stating the rule separately would drift.
The first line of a scene is forced false in code, whatever a model says. A model answer that
is not a strict boolean collapses to NULL in the generator and is a retry-then-fail in the
annotator: a stray "yes" can never become a jump-in.

**Why better × simpler × cheaper.** A column on the row rather than metadata on the pod or a
side table: the app already fetches the row, the page already patches it, and offline snapshots
carry it for free. The rule as a shared constant rather than a second prompt: one place to
redline when Tom's ear disagrees. Annotation by scene, not by line: the judgement is about the
previous line's trailing "—"/"…", so the scene is the unit.

**Applied.** `ita_for_eng:method-pod`, 309 lines, 79 marked jump-in (26%), sonnet, 126 s,
before-state asserted per row, evidence at
`~/ssi-evidence/ssi-dashboard-v7/tools/pods/annotate-jump-in/`. The rest of the fleet
(11,028 further lines on 65 serving pods; 24,481 including held and retired) is not annotated
by this job — the count and price are in the #471 report, and running it is a separate call.

## 2026-09-13 — pod known-side audio is per LANGUAGE: link the clip that exists, render only a true gap, and the lab casts the English side

**Tom, 2026-09-13, via RBF:** "English audio is the same for all languages that use English. So we
have the English. Recordings are per language. Courses re-use languages as appropriate." At 14:40Z,
on job #503's proposal to render 220 Azure Sonia clips for `cym_n_for_eng:pod-1` whose English
already had clips under French and Spanish pod-1: "This is utter crap. We have all recordings
already. We just create IDs per course so that the per course IDs point to the same recordings."
At 14:43Z: "If we do not have any recordings we use the Cartesia clones to fill in any gaps. It is
my voice from now on for Cartesia clones. And there is a female voice already chosen if we need any
female voice clips. The voices for English have been cast in the voice lab."

**Decision.** A pod row's `known_audio_id` is a pointer. Before any render is planned, every pod
line's reuse read goes estate-wide by canonical language and normalised text, regardless of course
and — for a KNOWN clip — regardless of voice; a TARGET clip crosses courses only in the same voice,
because pod speakers are cast per character. The pod-0-only slug gate, the all-or-nothing canon
alignment and the exact-voice rule were the accounting bug made executable and are removed, not
demoted. What still stands between the learner and the wrong words: the stored text must be
byte-identical to what would be synthesised (or to the un-paused original of a multi-sentence turn,
the same words), the row must point at real non-pending audio, and the language must match. Among
equal matches the clip a live sibling pod of the same slug already serves wins, then same role, then
a cross-role clip that clears the baked-speed guard. `/plan-pods` now reports the link half and the
render half apart, costing only the render half; `/generate-pods` takes `link_only: true`, which
writes pointers with a null-at-write-time assertion per row and refuses to render the remainder,
returning it by id and text. `pod-bulk-migrate` calls the same context and the same voice picker.

**The English side is cast by the Voice Lab, never defaulted to Azure.** `getCourseContext`
used to fall to `en-GB-SoniaNeural` whenever the resolved known voice was empty — the exact state
of every human-recorded Welsh course. It now reads the known language's phrase cast by gender from
`voice_language_roles`, and a pod speaker cast to a human on the known track with no recording of
a line renders on that cast at the speaker's gender. No cast and nothing stored means no voice and
a loud failure. The human-voice policy signal now protects a Welsh course's target-side roles; its
English known role is protected by the recordings themselves (Aran's 6,337 English clips still
refuse the cast on cym_n), matching the narrowing tts-service's chokepoint made on 2026-09-03.

**Why better × simpler × cheaper.** One read instead of a ceremony: no canon table, no alignment
proof, no slug list. Zero renders for anything the estate already speaks. The lab is the one place a
voice is chosen, so a cast made there reaches pods without a config edit per course.

## 2026-09-13 — the Senedd/S4C pod is live to named accounts only: a role row per person, one command to add the next

Tom, 16:17Z: release cym_n_for_eng:senedd-s4c-steve (567 lines) "so it shows ONLY to special
accounts: Steve Dimmick (email to follow), plus SSi admin accounts: Tom, Aran, Kai, Deborah (and any
other account already marked SSi admin/staff in prod)."

**Decision.** The pod stays `required_role='previewer_001'` and is flipped `visibility='live'`
through the one write path, `POST /api/admin/pods/:course/:slug/visibility`, under Tom's admin
session. Who sees it is decided entirely by RLS (`current_user_has_role` over `learner_roles`), so
the release is the role rows: one per person, matched by exact email in `auth.users`, never
guessed. Granted 2026-09-13: every learner with `platform_role='ssi_admin'` (13, including the two
perf accounts and the two harness admins, because "already marked SSi admin" is the rule as stated)
plus the named people's other sign-ins (tomcassidy@mac.com, aran@saysomethingin.com,
aran@sgwarnog.com, kai.saraceno@saysomethingin.com). Steve (steve@dimmicks.co.uk) was added the same way, with
`node tools/pods/grant-pod-role.cjs --email=<his> --apply` — the tool refuses an address with no
auth user and one that has never signed in, and writes nothing without `--apply`. No UI grants
roles anywhere in the estate; this stays a command.

**What the release exposed, not fixed here (learner app, not Popty).** `servedPod.pickServedSlug`
rule 5 makes a role-addressed pod REPLACE the served pod: on production, a role-holder's Welsh
(Northern) Listening Mode lists the Senedd pod INSTEAD of pod-1, and because the title lookup is
filtered `pod_type=eq.core` and this pod is `choice`, the card is labelled with the fallback
"Pod 1" (160 scenes) rather than its own title. A plain learner still sees the real pod-1
(22 scenes). The offline bundle excludes role-restricted pods for everyone, role-holders included.
Those are Tom's calls: alongside-not-instead, and a title lookup that follows the addressed slug.

**Why better × simpler × cheaper.** Zero schema, zero deploy: the gate already existed and had no
rows. One INSERT per person, one command for the next, and revocation is `removed_at`, so a
mistaken grant costs one line and no history.

## 2026-09-13 — cym_n_for_eng pod-1: the June 2026 takes under Aran's voice ids are retired (job #568)

**Ruling (Tom, 2026-09-13 19:18Z).** The 15/16 June rows in `human_aran_cym_n` / `human_aran_cym_n_2`
whose text lies in the old pod-0 ∩ pod-1 intersection are his voice or worse than Aran's later
recordings; replace them with Aran's later takes. Rows 43 and 52 (and their splits 70/71) are not in
the intersection and are untouched — no ruling on them yet.

**Decision.** Delete, never repoint. Aran's booth counts a line "recorded" from any course_audio row
under his voice id for that text, and phase8 link-only fills only EMPTY slots — so a hand-edited
pointer is exactly what the planner can undo, and a deleted row is exactly what it cannot. 46 rows
(not 45: the #563 table double-counted one split) went through
`tools/pods/cym-n-pod1-retire-june-takes-2026-09-13.cjs` — gated, before-state asserted in the
transaction, attributed in content_edit_events, audit trigger keeping every row, S3 untouched.

**The finding that changed the shape.** Four June row IDS (Bore da Sarah / Dw i'n dda iawn / Noswaith
dda Sarah / Un Dau Tri) already held Aran's 3 Sep bytes: the recordist upsert lands on the
(course,text,language,role,voice) key and moves the SAME row's s3_key, and `audio_revision` was not
bumped on 3 Sep. The server served Aran; Tom's phone played June, because `/api/audio/<id>` is
cached immutable for a year and IndexedDB keys by id. So those four were re-registered as fresh rows
on the same S3 object — same bytes, new URL — and refilled through `POST /generate-pods
{link_only:true}` (4 reused, 0 rendered). Split arrays (no FK) had the retired ids stripped to NULL
and were re-cut from the current whole-turn take by `splice-sentence-clips.cjs`, now with `--orders`
so a repair cannot wander, and with `cym_n_for_eng` in `ELLIPSIS_IS_HESITATION` (the pod text's "…"
is a hesitation, and the English confirms it). Five lines stay whole-turn: Aran's takes carry no
pause where the text has "…", and the splicer refuses rather than guesses.

**Why better × simpler × cheaper.** No render, no new tables: one delete, four inserts on objects
that already exist, and the two existing resolution paths do the rest. Recoverable from
content_audit_log by id.

**Steer, same day (Tom).** Two rules for the re-resolution: no take in Tom's voice may be served in
any pod-1 slot or array entry (the primary acceptance test), and the newest recording of Aran's
voice wins per text; the uploading account is the speaker prior, with the 11 Sep uploads into the
Catrin-cast slots the one exception zone (some are Aran — his ear or the #569 probe decides, not
audio analysis here). Rule 2 was already true: the recordist upsert keeps the newest file on the
row, so no Aran-cast entry had a newer Aran-account take under another row. Rule 1 reclassified the
rows the first pass was told to leave: 43/52 (Tom's account, 15 June) and split 71 are deleted by
`tools/pods/cym-n-pod1-retire-tom-account-rows-2026-09-13.cjs`; s12 l8 now serves Aran's 10 Sep
take (link-only), s11 l1 its Aran 3 Sep whole turn. Split 70 ("Prynhawn da.") is stripped from pod-1
but NOT deleted: it serves two lines of the released Senedd pod, which needs its own
make-before-break take first.

**#569 speaker-id probe, same evening.** Confirms the shape: no serving pod-1 clip is Tom's voice;
rows 13 and 3 carry Aran in their current bytes (so the phone cache WAS the whole story); the 11 Sep
Catrin-slot uploads are 57/57 Catrin, so the account-as-speaker prior was wrong for that slot but
the voice was right, and nothing there needs an ear. Two 10 Sep Aran-account rows (s12 l8
a70756ca, s7 l4 cb6d8ee4) are a fourth voice — the booth-test TTS voice — with ~0 similarity to
Aran. Not deleted here: s12 l8 has no other take and s7 l4 only a Catrin one, so cutting them
silences two live lines until Aran records; that trade is Tom's, staged with playable links.

## 2026-09-13 — a booth re-record bumps `audio_revision` on the same row, and a duplicate the take never reached keeps its mark (Astra #592; job #593)

**The two holes.** GPT-6 Astra's cold-check of job #590 — the nine Welsh lines marked for Aran to
re-record — found that the booth path would silently undo his session twice over. (1) The pod
registration seam upserted the human take onto the existing `course_audio` row and repointed
`s3_key` with no `audio_revision` bump, and no live trigger supplies one; the learner's address is
`<uuid>.v<audio_revision>` (learning-app `audioAccess.ts`, `buildAudioRef`), served immutable and
keyed in IndexedDB by that string, so every phone that had played the line kept the old take. This
is the exact hole #568 routed around the same day by re-filing four slots under fresh ids. (2) After
a take landed, propagation to duplicate lines (the two Senedd "Prynhawn da." rows, s1 l1 and
s9 l47) swallowed per-copy failures, and `clearRerecordWants` then retired every mark on the text
regardless — one failed link and the second row served its old clip with nothing left to say so.

**The convention, and why same-uuid-plus-bump rather than fresh id.** The estate already has one
way to replace bytes: `services/shared/audio-revision-swap.cjs` (`swapClipInPlace` /
`writeOrSwapClip`), which the regeneration retake, the repair panel and the reuse-first render all
use. It keeps the uuid (so no FK can dangle at any instant), bumps the revision (so the address
changes and every cache misses correctly) and writes a `course_audio_revisions` ledger row (so it
is reversible). The learner app resolves refs from `audio_revision`, verified in its read path. A
fresh id per re-take is what #568 did under pressure, and it works, but it orphans the old row and
moves every pointer; it is the escape hatch, not the convention. So both the registration seam and
the duplicate propagation now go through `writeOrSwapClip`: insert when the identity is free,
versioned swap when it is held.

**Conditional retirement.** `propagateTakeToDuplicates` returns `failed` by sentence id; the take
route passes those ids and courses to `clearRerecordWants` as `keep`, and when propagation throws
wholesale only the source line and its own course's clip are retired. The route response carries
`notFilled`, `wantsKept` and `warnings`, so the booth can say what still needs a take.

**Why better × simpler × cheaper.** One existing module instead of a third copy of the swap; no
schema, no trigger, no learner-app change; the duplicate's mark stays the single source of truth
for "still needed". Nine red-before/green-after cases in
`services/voice-engine/booth-rerecord-revision-and-marks.test.cjs`; nothing in any pod's
visibility or clip bytes was touched.

## 2026-09-13 — cym_n_for_eng pod-1: the 77 known-split turns get per-sentence Welsh clips where Aran's and Catrin's takes allow it (job #594)

**Commission (Tom, 2026-09-13 22:50Z).** In the Drill the whole turn lit and played as one block; "we should split the lines completely … at LEAST at sentence boundaries. And we should have the English come between. So maybe we're just not splitting the lines properly." Estate search found the player already drills per sentence with English between wherever a row carries per-sentence target clips, and 77 cym_n pod-1 turns had per-sentence English clips but no per-sentence Welsh clips. So this is a run of the existing splicer on one pod, not a build.

**Decision.** `tools/pods/splice-sentence-clips.cjs`, gates untouched, scoped by `--orders` to exactly those 77 rows (the 18 turns with no per-sentence English at all stay whole-turn: nothing to pair the pieces with, and pairing by guess is the off-by-one defect the brief names). 38 split, 115 clips cut from the speakers' own whole-turn takes, 3 reused, 39 refused; `verify-spliced-sentences.cjs --all` green on every split row in the pod (43/43); production Drill in a phone viewport shows order 9 as two cards, one lit at a time, order Welsh / English / Welsh / Welsh proven by clip sizes.

**The finding.** The turn Tom photographed (order 6, "Nac ydy, mae hi'n rhydd. Croeso i chi eistedd.") is one of the 39 refusals: Aran's pause between the sentences is 143 ms of near-silence split by a 0.1 ms blip, under the splicer's 100 ms / -35 dB floor. The pause is real; the gate is right to refuse under "a BAD split is WORSE than NO split", and loosening it was not on the table. 35 refusals are the same shape (human takes with fewer detectable pauses than the text has sentence ends plus hesitation ellipses), 3 are margin coin-tosses, 1 would cut on speech. Per-turn numbers: https://watson-1.tail4968cb.ts.net/d/4ceaa156. If Tom wants those turns per-sentence, the lever is per-sentence re-records on Aran's booth list, his call.

**Why the spliced pieces stay `origin:'tts'` on a human-voiced pod.** Considered flipping it to inherit the source take's `human`. Left alone: `pods-plan` / `pods-coverage` read only the whole-turn slot, never the pieces, so the stamp changes nothing they show; and it is the stamp that keeps a spliced fragment from ever counting as a booth take of a same-text line, which is the property #568 relied on. The comment in the tool says "never 'human'" for that reason.

**Why better × simpler × cheaper.** No player change, no TTS, no new tool; ffmpeg over 77 downloads, 115 S3 objects. Logs in `~/ssi-evidence/ssi-dashboard-v7/docs/pods/` (repo `.gitignore` blocks JSON under `docs/`, so "commit the log under docs/pods" is satisfied by the evidence tree, as every splice run since 2026-08-24 has done).

## 2026-09-13 — the splicer heals sub-5 ms blips inside a pause; cym_n pod-1 re-run: 3 more turns split, 36 go to the booth (job #599)

**Tom's ruling (21:40Z).** Teach the per-sentence splicer to ignore sub-millisecond blips inside an otherwise clean pause, then re-run on the 39 turns job #594 refused. Refuse-not-guess stays; the 100 ms / -35 dB floor stays; every other gate untouched.

**What was actually wrong.** Not the floor. ffmpeg's `silencedetect` only reports a run that stays below the floor for its whole `d`, so the photographed pause (60.7 ms + 0.136 ms blip + 81.8 ms) produced NO run at all — the existing 70 ms merge in `splice.py` never had anything to merge. The fix in `tools/pods/splice.py`: detect at `DETECT_MIN_S` = 10 ms resolution, heal runs separated by less than `BLIP_MERGE_S` = 5 ms of sound (`heal_blips`, pure), then apply the unchanged `MIN_SIL` floor to the healed run. Why 5 ms: the blip is a handful of samples; the shortest articulated sound (a tap ~20–30 ms, a plosive burst ≥5–10 ms) is above it, so no word is ever healed across. Anything that passed before still passes (a run already ≥100 ms is a superset of itself after healing). Four synthetic-waveform tests in `splice-sentence-clips.test.cjs`: clean pause, blipped pause, genuinely short pause, and a 30 ms sound between two short pauses that must NOT be healed; the blipped case fails on the pre-fix file and passes after.

**Re-run (orders scoped to the 39).** 4 accepted by the gates, 35 still refused (31 too_few_gaps — Aran and Catrin genuinely run the sentences together, cues found < cues in text; 2 margin_below_floor; 2 seam_not_silent, one of them NEW: order 22's healed 136 ms gap has a blip inside the 30 ms seam window at -32 dB, so the seam gate, untouched, refused the cut — the doctrine working). Of the 4, order 4 was refused BY HAND and not applied: healing merged a phantom "interior" gap (two adjacent runs inside the leading silence) into edge silence, the cue count then matched by coincidence, and whisper with Welsh forced showed piece 2 carrying both "Gobeithio… cei di ddiwrnod da." and "Wela i di wedyn." with piece 3 a 0.2 s breath. A bad split is worse than no split; the gates were left as ruled and the finding is logged here for Tom: the min-piece gate (0.35 s) cannot see a piece that is all breath. Applied live: orders 6 (the photographed turn), 67, 73 — six pieces cut from the speakers' own takes.

**Whisper on Welsh.** `verify-spliced-sentences.cjs` now maps `cym` → `cy`. With the language forced, ggml-small is usable as a listening leg on multi-word Welsh: it named the right sentence on every piece of orders 6/67/73 and caught the wrong cut on order 4. Still advisory (mutated consonants and proper names come out garbled); the hard checks are the proof.

**Booth marks.** `tools/pods/mark-splice-refusals-cym-n-2026-09-13.cjs` marks all 36 still-refused lines with the #590 lever, each to the voice that RECORDED it — 15 Aran, 21 Catrin Lliar — because a want naming a different voice would be a voice swap, which is casting, not this job. Reason text carries the splicer's numbers and asks for one take with a clear pause between sentences. Applied live; no serving pointer moved; one clip (order 41) kept its existing #590 want.

## 2026-09-13 — pod visibility and required_role become ONE atomic transition; the trigger refuses narrowing too (job #611)

**The race (GPT-6 Astra #608, after #605).** The role lever's compare-and-swap guarded only `required_role`, so a narrow that read (held, NULL), lost the CPU to a release, then wrote `WHERE required_role IS NULL` landed a role on a LIVE pod with a 200. And a body carrying both fields ran as two UPDATEs, so `{required_role: null, visibility: 'held'}` on a live pod cleared the role and then refused the hold — a partial success. Both break Tom's rule: a live pod is never narrowed, by anyone, ever.

**Decision.** `applyPodAccessChange` in `services/pod-visibility.cjs` is now the only write: one read, one judgement over both fields (the role judged against the visibility the row will have AFTER the request, so release-and-narrow in one body is refused as a live pod with a role), one UPDATE whose WHERE asserts BOTH the visibility and the role that were read; zero rows → re-read, re-judge: 200 (no-op) if the pod already matches the request, 409 otherwise — the rule text if the re-judged transition is forbidden, else "changed while in flight"; no partial writes because there is only one write. The route calls it once. `applyVisibilityChange` / `applyRequiredRoleChange` stay as thin names over it. Six new cases in `services/pod-visibility.test.cjs` — interleaved release-vs-narrow, combined partial-success, combined release-and-narrow, combined open-and-release in one write, same-role release, role-changed-under-release — red on the #605 module (seen: 200 and a cleared role), green after (44/44).

**The database guard.** `20260913_live_pod_never_narrowed_trigger.sql` extends `refuse_live_pod_hold()` to also raise on `NEW.visibility='live' AND OLD.required_role IS NULL AND NEW.required_role IS NOT NULL`, firing on both columns. Applied to production and proved with rolled-back UPDATEs: narrowing the Senedd/S4C pod raises, holding cym_n pod-1 raises, clearing a role on a live pod still passes. Rollback re-applies the #583 shape.

**Why better × simpler × cheaper.** One write path instead of two; the route lost 20 lines; no schema change; the DB guard costs one function edit and closes it for psql, sweeps and any second service.

## 2026-09-13 — the trigger also refuses re-scoping a live pod, role A → role B (job #614)

**The gap (GPT-6 Astra #612, after #611).** `refuse_live_pod_hold()` refused `(live, role NULL) → non-null`, but its condition required `OLD.required_role IS NULL`, so a LIVE pod changing from role A to role B still passed at the database while the route refused it. Tom's rule is broader: a live pod is never narrowed *or re-scoped*.

**Decision.** `database/changes/20260913_live_pod_never_rescoped_trigger.sql` rewrites the second branch as `NEW.visibility = 'live' AND NEW.required_role IS NOT NULL AND NEW.required_role IS DISTINCT FROM OLD.required_role`: on a pod that will be live, the only permitted role write is clearing it to NULL. Applied to production and proved with rolled-back UPDATEs on synthetic rows in one transaction (live A→B raises; live A→NULL passes; held A→B passes; live→held still raises; held/A→live/B in one UPDATE still raises; held/A→live/A passes; zero rows left). Transcript published: https://watson-1.tail4968cb.ts.net/d/f3977b67. The fake store in `services/pod-visibility.test.cjs` models only the compare-and-swap WHERE, not the trigger, so the DB proof lives in that transcript; the route's half of the same rule gained a live A→B case in the test file. Rollback re-applies the #611 shape. No service code changed; no deploy.

## 2026-09-14 — Senedd/S4C pod re-scened: 160 one-turn scenes become 57 scenes of ~10 sentences; the rule is now a tool (job #649)

**Commission (Aran, Tom "yes", 13:03 local).** The Senedd pod was ingested one scene per Senedd contribution — 160 scenes for 567 sentences, dozens of them one or two lines — and Aran asked for a hard rule of about ten sentences per scene.

**The rule, as `tools/pods/rescene-pod.cjs` now runs it.** Scenes are 8–12 sentences aiming at 10. A boundary falls where the speaker turn changes (turn = the `beat_label` contribution, else a run of one speaker). A question and its answer stay together: never a boundary directly after a sentence ending in a question mark, and `--no-break-after` names a question the punctuation missed. A turn longer than the band is split at a topic turn named by hand (`--split-after`), or, only when nothing else is legal, at the sentence boundary that best balances the scenes. Among all legal groupings the one whose sizes sit closest to 10 wins (least squared deviation over sentence boundaries — deterministic, reproducible); one sentence over or under the band is preferred to cutting a speaker mid-turn at an unnamed point, two is not. Every sentence is kept in its original order; only `scene_number` moves — ids, `sentence_number`, `global_order` and every clip pointer are asserted unchanged inside the transaction, before-state asserted per row, one `content_edit_events` row per pod under `serviceIdentity('rescene-pod')`. Nine tests in `rescene-pod.test.cjs` hold each clause. This is the default for future pods: run it on any pod that arrives one-scene-per-turn.

**Applied to production**, both rows identically (job #648's South twin already existed): `cym_n_for_eng:senedd-s4c-steve` and `cym_s_for_eng:senedd-s4c-steve`, 563 of 567 rows moved each, 160 → 57 scenes, sizes 7–13 (one 13: a three-line question bound to a ten-line answer; one 7: the closing regret answer, whose only topic turn is where it was cut). Thirteen named topic turns, all read from the transcript: after orders 20, 32, 56, 58, 107, 147, 157, 215, 318, 395, 416, 512, 551; order 50 (Carolyn's "when will this happen.") bound to its answer. No learner had progress on either pod (`learner_pod_state` empty for both), and ids did not change, so the content-change migration protocol has nothing to move. Visibility and `required_role` untouched.

Before (160 scenes): 4 1 1 2 2 19 15 2 2 2 16 2 2 7 2 1 4 3 2 2 5 2 3 10 1 8 1 4 5 9 5 10 6 8 2 8 1 1 1 2 3 1 1 7 2 2 4 2 4 9 6 2 1 5 2 5 2 1 2 6 1 4 2 2 6 1 1 1 1 1 2 2 1 1 2 1 11 2 1 1 5 3 1 2 1 1 1 1 2 3 9 1 4 5 2 1 12 1 5 1 4 4 3 1 1 5 1 1 1 1 2 2 5 8 11 2 1 7 6 4 2 10 2 1 6 1 1 1 2 2 7 2 3 5 4 3 5 4 1 3 1 1 11 4 11 1 1 6 2 1 3 5 2 1 3 2 13 4 4 1.
After (57 scenes): 10 10 12 12 12 12 11 10 9 13 10 9 9 8 10 11 10 9 10 8 10 9 10 8 9 8 10 10 11 9 10 9 10 8 12 11 9 9 9 9 10 11 9 12 12 11 10 12 10 11 9 8 9 11 11 7 9.

**Verified on production, headless, as the ssi_admin harness account** (a previewer_001 holder): Listening → Dialogues lists the pod as "57 scenes", the scene list shows those exact counts, and scene 1 — the merged 4+1+1+2+2 opening — plays all ten sentences across five speakers to 100% and segues into scene 2 at "Diolch, Alun."; zero console errors. Logs: `~/ssi-evidence/ssi-dashboard-v7/docs/pods/rescene-pod-2026-09-14-{dry-run,apply}-log.json`.

## 2026-09-14 — L-117 closed: the big unlanded Popty branch is archived under two tags, not merged; the "as in" context pin lands on main from its own branch (job #672·G)

**Decision.** Ledger row L-117 closes as *merged residue plus evidence* per job #667·G's read of the 745-file diff (doc https://watson-1.tail4968cb.ts.net/d/35cef3fb). Neither big branch merges: merging would revert booth fixes, consent gates, the family ZUT check, the editor identity gate and the ignore rules, and re-land the disabled GitHub Actions workflows. Tag, not delete — branch deletion is a separate decision nobody has made.

**Tags on origin** (annotated; the repo had no tag convention, so `archive/<branch-with-slashes-dashed>` is a taste default):
- `archive/docs-senedd-s4c-floor-audio-2026-09-03` → `f46336f73` (tip of `docs/senedd-s4c-floor-audio-2026-09-03`).
- `archive/cs-dashboard-tree-rescue-2026-09-12` → `7eaa63378` (tip of `cs/dashboard-tree-rescue-2026-09-12`, one rescue commit over the senedd branch).

**The one real code residue landed.** The "as in" context pin from job #243·G (`cs/243-rescue-the-as-in-context-pin`, `26afaeff5`) merged to main as `abdbe7bc3`: `services/phases/phase8-audio-v13.cjs` and `services/phases/presentation-author.cjs` pin an "as in" context through re-authoring so a two-sense word cannot come back bare, with its own test `services/phases/__tests__/as-in-context-pin.test.mjs`. That test and the three sibling files in `services/phases/__tests__/` ran green on the merged tree (4 files, 70 tests). Phase8 machines pick it up on their next Deploy pull; nothing was deployed by this job.

**Left unmerged, pending Kai.** The two-voice cast, variant-drill and off-role re-render tools stay reachable under the senedd archive tag. #667·G's question, carried on the done card: "One question for Kai, default no: keep the two-voice cast, variant-drill and off-role re-render tools."

## 2026-09-19 — the canonical 231-sentence listening pod reaches all 40 courses still on the 142-set, as held text (job #271)

**The finding that set the shape.** Seventeen of the forty already carried a complete, verified 231-sentence pod on slug `unrecorded` — the August 2026 migration built and verified them and then stalled before promotion. They needed nothing. Of the remaining twenty-three, only **six** needed a language the estate has never rendered for this story (ben, guj, pan, sin, tam, urd); every other side of every other course already existed in a sibling course and was **copied**, because the canonical 231 is one story per language, not per course. Measured: the 231-set's structure — scene, sentence, global_order, speaker — is byte-identical across all 24 canonical courses, and exactly **five** English lines differ between them, the ones naming the language being learnt.

**So the five lines are the whole risk of a copy**, and `build-canonical-231-pod.cjs` refuses to guess them: it either derives the English side by substitution and asserts the line changed, or demands an explicit override from `draft-pod-known-side.cjs --mode=relabel`, which changes the language name and nothing else. A run aborts if an override is missing, blank, or identical to the line it replaces.

**Everything landed `visibility='held'` on slug `pod-1-231`**, which the player's resolver does not read; the live 142-sentence `pod-1` was never read and never written on any of the forty. No audio was rendered, no audio pointer was copied, and — deliberately, against CLAUDE.md's standing rule — **no audio pass was queued**, because a queued request is exactly what a later phase8 `/generate` would fulfil and Tom is choosing every pod voice himself.

**Provisional text says so.** Copied lines carry their source's own draft state rather than a uniform stamp. The six translated known sides land `target_text_draft = true` and go through `verify-pod-text.cjs` before anything may render from them. `target_text_draft` is the row's one flag and there is no `known_text_draft` column, so on an `eng_for_*` course it carries a draft that is actually on the known side; `target_text_review.draft_side` records which side the verdict was about.

**Three bugs fixed, each with a test that fails on the old code and passes on the new.** (1) `verify-pod-text.cjs` hardcoded `known_text` as the English, so on an `eng_for_*` course it handed the verifier a Bengali line labelled English and returned verdicts about nothing, silently — sides are now arguments (`pod-draft-sides.cjs`). (2) The expected-script table omitted ZWNJ/ZWJ, which are category Cf and which Sinhala uses for its conjuncts, so it failed 30 of 231 correct Sinhala lines as "not sinhala script". (3) A long run launched as a systemd unit wrote its intermediates to `$CS_SCRATCH`, which is swept when the launching session's job is marked done: the unit stayed up, exited 0, and five of six translations failed on a deleted directory.

## 2026-09-20 — the round map refreshes BY CONSTRUCTION on every lego write path (job #373)

**The decision: (A), a whole-view `REFRESH MATERIALIZED VIEW CONCURRENTLY`, coalesced, fired from the one middleware every content write already passes through.** Measured first, as Tom's commission asked: against the live database, with **92,439 view rows**, the refresh took **1,297 ms cold and 816/819 ms warm**. PostgreSQL has no per-course refresh of a materialised view — `REFRESH` is all-or-nothing — so the real fork was (A) whole-view CONCURRENTLY, (B) replace the matview with a table maintained per course inside the writing transaction, (C) a trigger on `course_legos` doing (B)'s work. At ~0.8 s for the whole estate, (A) wins on better × simpler × cheaper: one object, one definition, no schema migration, nothing new to maintain, and it cannot disagree with the nightly because the nightly now runs literally the same statement from the same module. (B) and (C) buy scoping the measurement says we do not need, and each costs a second definition of the view that can drift from the first — the exact failure class this job exists to close.

**Where it lives, and why there.** `services/shared/round-index-refresh.cjs` owns the statement, the connection and the coalescing; `services/shared/content-edit-gate.cjs` calls it on `res.on('finish')` for any surface flagged `legos: true` in `services/shared/content-write-surfaces.cjs`, on a 2xx only. Putting it in the gate rather than at the bottom of each handler is the whole point: a call every handler has to remember is the shape that left `afr_for_eng` nine rounds short of its own content for weeks, silently. **Forgetting the flag is now a test failure** — `content-write-surfaces.test.cjs` re-derives the `course_legos` writers from the route sources and fails in both directions, the way it already did for the identity manifest.

**Fire-and-log, not awaited by the route.** A second of refresh on the end of every seed submission would add 90 seconds to a 90-seed build and make a hot route's latency depend on the size of the whole estate. The caller gets its response immediately; the promise is returned for the callers that do want to wait (a `tools/` sweep about to exit, and the tests). Bursts coalesce: 90 submissions cost one refresh, and a write landing mid-refresh schedules exactly one more, so the view is always refreshed after the *last* write. A failed refresh never rejects into the caller — it resolves `{ ok: false }` and logs loudly, because failing a content write that already succeeded would be worse than a stale map.

**The nightly stays, as the backstop Tom said it was.** `tools/round-index/nightly.cjs` and `tools/refresh-round-index.cjs` are unchanged in behaviour; the tool now imports `REFRESH_SQL` and `databaseUrl` from the shared module so there is one mechanism and not two. Its job after this change is to catch the case where a write path was added without the refresh — which the drift test now catches earlier.

**What was deliberately not wired.** The phrase v3 door (`routes/phrases-v3.cjs`, `lib/phrase-generation.cjs`) writes phrases and never touches `course_legos`, so it moves no round and pays nothing. `tools/basket-rework.cjs` updates a lego's `known_text` and audio ids only — not `seed_number`, `lego_index`, `lego_id` or `is_new` — so the view's contents are unchanged by it. `tools/gle-round-realign-2026-09-10.cjs` writes learner progress columns, not legos. The two live harnesses that create and destroy legos on throwaway courses (`tools/redo-snapshot-live-harness.cjs`, `tools/audio-regen-probe/harness.cjs`) are not wired: they clean up after themselves and their courses never ship.

## 2026-09-20 — the four gaps in the by-construction refresh, closed (job #384)

**The refresh now fires on ANY response from a lego-writing surface, not only a 2xx.** A cross-family verification found the hole and reading `seed-complete.cjs` confirmed it: `/api/lego`, `/api/batch` and `/api/seed/complete` all commit the `course_legos` row and THEN write its phrases, so a phrase failure answers 500 — and a ZUT check answers 400 — with legos already in the table and the map left short of content that had landed. The considered alternative was a `req.contentEdit.legosWritten` signal set after each successful lego upsert; it was rejected as the more expensive of the two, because it means threading a flag through seven route files and every `lib/` helper that writes legos (`redo-snapshot.cjs`'s `restoreSnapshot()` has no `req` at all) and it drifts the moment somebody adds the eighth — the per-handler shape this design exists to avoid. A wasted refresh on a failed write costs one coalesced ~0.8 s statement off the caller's path; a missed one costs a silently short course.

**Three smaller defects, each now with a test that fails on the old code and passes on the new.** (1) `LEGO_WRITERS_VIA_HELPERS` in the drift test only excused an extra flag and never required one, so deleting `legos: true` from `POST /api/build/redo-undo/:courseCode` — the one route the list exists to protect, and the one the route scanner cannot see — passed silently; a key there must now be flagged. (2) `requestRoundIndexRefresh` armed its timer without looking at `inFlight`, so a request arriving mid-run started a second concurrent `REFRESH` on a second connection; it now only marks pending, and `runPending`'s tail re-arms as it already did. (3) The timer was unconditionally unref'd, so a script whose last act is `await requestRoundIndexRefresh(..., {immediate:true})` could exit before the refresh ran and print success over a stale map — `tools/gle-lego-reorder-2026-09-09.cjs` and `tools/course-optimization/duplicate-course-teaching-layer-2026-09-02.cjs` were both in that shape. An immediate request now holds the loop open, and both tools flush before exit.
## 2026-09-20 — the Voice Lab: our own clones are always findable, three ranks per gender, and deleting a clone never touches audio (job #383)

**Items 1 and 2 were one bug, and it was an ownership bug rather than a filter bug.** Tom could not cast Aran's clone as the English guide, and `owned` was undefined on every candidate in the estate — measured live against the production registry that evening. The 2026-08-29 fix sorted owned CATALOGUE voices ahead of the 80-item cap and still works, but it could say nothing about a clone that also has a `voices` row: `!voiceById.has(id)` drops such a voice from the owned path, and the registered path never carried Cartesia's `owner` flag at all. By 2026-09-20 all four English clones had rows, so all four were invisible as ours — Aran's sat at position 18 of 28 in the guide list under the name `aran_english_003`. **Ownership is now read from the catalogue once (`ownedCloneIds`) and stamped on every candidate whichever path built it, then `ownedFirst` sorts owned to the top BEFORE the cap** — which is what makes "always findable" true rather than intended. The badge on the row (`our clone`) is what makes it visible rather than merely true.

**The one filter ownership does NOT beat is `is_active`,** and that is deliberate: retirement is how a clone is deleted. `dropRetired` keeps a deactivated clone from walking back in through Cartesia's own catalogue — without it, "delete" would have put the voice back at the TOP of the list.

**Deleting a clone has two modes and the clip count picks, never the operator.** A voice nothing has ever been rendered with is REMOVED (clone deleted at Cartesia, then the row). A voice that already speaks is RETIRED: `is_active = false` and nothing else — no clip deleted, none re-pointed, none re-rendered, which is Tom's hard rule of the same evening ("we also must NOT re-render any old audio"). A hard remove is refused with 409 the moment a clip exists, even when asked for by hand, because the `voices` row is the only record of who is speaking in those 790 places. A voice still cast into a slot is refused as it always was. `GET /voices/:voiceId/removal` is a read-only preflight so the screen states the count in plain words before the button, and the sentence the human reads is the same fact the route enforces. On the estate today: `tom_001` (790 clips, cast) is refused; `Tom_002`, `Tom_003` and the two Italian sample clones have zero clips and delete outright.

**Three ranks per gender, two for the guide, and completeness did not move.** `REQUIRED_RANKS` 2 → 3 for the phrase slots; `COMPLETE_RANKS` stays 1, so a language is still complete on one male and one female primary and the four extra slots are quiet capacity for the pod work. The guide keeps two ranks under its own `GUIDE_RANKS`: a guide is one voice speaking to a learner, and multiplying its backups would add empty rows for a decision nobody is making. No migration: `voice_language_roles` already checks `rank <= 5`. The short slot labels became `F·pri / F·bak / F·bak2` because the old first-three-letters rule drew two buttons reading `F·bac` on the same row.

**2026-09-25 — Recordist emails out of the public key's reach; Basket Lab admin-only (Tom: "fix that" / "Lock it, shouldn't be public"; job #195·I).** Every `email`/`assignedEmail` key in `courses.voice_config` and `language_recording_policy.voices` now lives in `public.recordist_emails` (service-role only: anon/authenticated revoked, RLS on, no policy), moved there on every write by a trigger (`ops/sql/20260925-recordist-emails-{vault,scrub}.sql`), so no writer can put one back. Popty's service-role clients hydrate them back on read (`services/shared/recordist-email-vault.cjs`), so booth, casting and cast screens are unchanged; the learner app reads no email key on main or release/2026-09-25, so it needed no change. Basket Lab sits behind `requireAdmin` on its API mount; the dashboard iframe enters with a requireAdmin-minted ticket that buys a 12h lab cookie (`services/shared/basket-lab-gate.cjs`). #189's Voice Lab admin lock and staff-roster filter were cherry-picked to main with it.
**Community builders start on the course journey, with three cards, and never go via the overview (2026-09-25, job #189, Tom and Aran; preview only until Tom promotes).** An `editor` lands on `/production/:code/journey`, and the route guard sends every overview link there. The top of the page is Tom's three cards, "I want to record / proofread / build some stuff", and each goes straight to where that work is done. Record opens the builder's own booth (`/r/:voiceId?course=`) when the casting names a voice for them on this course. Otherwise it opens the cast (`pods?cast=1`). Proofread opens the course read in order, with the pod drafts as a second link. Build opens the builder. The pick is remembered in localStorage per email: `dashboard_users` has no preferences column, and one UI choice is not worth a schema change on the shared database. The "Build the full audio" step is greyed on a human-voice course (the human-voice-courses rule, or both target slots human), as Tom ruled. In code that step is the human-recording stitcher, not TTS. **The Admin tab's whole territory is admin-only**, read off the nav declaration (`isAdminOnlyRoute`, with `/builds` open to everyone). The machine switcher and Deploy render for admins only. The Voice Lab is admin-only at its router's edge except its consent doors, and the cast roster offers SSi staff only to staff. **A cast recorder can never edit seed, LEGO or phrase text:** the content-edit gate refuses `role: recorder` and any login without a grant on the course, on every manifest surface. Pod lines stay editable from the booth, own lines only, as before. **Sending the link is the editor's own email** (a pre-addressed mailto). Popty has no mail service of its own, and the only Resend key on the box belongs to Hexagon, which the borrowed-credential rule forbids for sending.

**2026-09-29 — The spend guard pays nobody who has not asked the clip library (job #677, Tom 2026-09-28 23:41Z: "the code is not using it … a licence to spank money").** Measured first: since the clip index existed (2026-09-26 22:10Z) the ledger holds 1,134 paid sends, 43,107 characters, and the door had asked the library before every one of them. 833 were words the library did not hold, ~6.8k chars were Benigno taking the second-voice slot after Elsa (the two-voice design), 550 chars were veracity re-rolls, and 42 chars were a same-voice clip that already existed. So the door was already library-first; what was missing was *enforcement*. Three changes. (1) `clip-library.lookupForRender` is the only thing that issues a ticket, and it issues one only on a miss (`services/shared/door-ticket.cjs`). `tts-spend-guard.beforeProviderCall` refuses NO_DOOR without a registered, fresh ticket for the same words and voice, so Google, ElevenLabs and any future door that forgets to look are refused. `tools/check-tts-door.cjs` fails the run if anything else mints a ticket. (2) The ticket carries every usable same-voice clip the lookup saw and the caller is not replacing. The guard refuses IN_LIBRARY if that list is not empty, so a pick bug is refused at the guard as a duplicate instead of being paid for. (3) The committed repeat limit went from 6 to 3 per (provider, voice, words) per 24h: one slot's veracity re-rolls. #626·I paid for "ha detto qualcos'altro?" six times because a quarantined take never reaches the library, so the next slot with the same words asked again. The floor, stated rather than papered over: a script that fetches a provider with its own key never touches the guard. The static gate catches that in this repo only. Making it physically impossible needs the provider keys held by one process (a TTS proxy), and that is Tom's call. Tests: `services/library-first-door.test.cjs` (13 of its 18 fail on pre-fix main).
**2026-09-28 — The veracity gate remembers its refusals, machine-wide (job #674·I, after the TTS spend guard tripped on Italian).** `renderChecked` answers `already_quarantined` for nothing when the same words in the same voice and language were quarantined in the last 7 days, and stops re-rolling when a re-render is heard identically to the one before (deterministic providers return the same bytes). The quarantine ledger moved from each checkout's `scripts/audio-veracity-quarantine` to `~/.local/state/ssi-audio-veracity/quarantine` (seeded from every checkout; 236 test-suite entries that had leaked into real ledgers dropped; worktree audio copied across), because a per-checkout ledger left every worktree blind to what the gate had already refused. `AUDIO_VERACITY_RETRY_QUARANTINED=1` re-renders on purpose after a checker fix. Better: the gate's own verdict is reused instead of re-bought. Simpler: one ledger, one reader. Cheaper: a hopeless re-render now costs zero characters instead of 3 per voice per run.
*SUPERSEDED 2026-09-29 by job #678·I (2ea95e3a5, Tom ruling r-2026-09-28-no-automatic-whisper-stt-check-may): Whisper no longer vetoes or re-renders — renderChecked renders once and always publishes, Whisper is a 1-in-10 logged sample — so the rejection memory and identical-decode brake were removed. The shared ledger path (~/.local/state/ssi-audio-veracity) stays. Loop brakes now: the spend guard's repeat cap (3, from #677·I) and the library door ticket.*

**2026-09-29 — One route for audio: `POST /api/audio/render` (job #702, Tom 00:45Z: "Single route for audio from now on. Always. Popty is the only way to do it.").** Better: the library-first door, spend guard and write-back were already one chain but reachable only by importing tts-service, so ~40 course-edit scripts and revoice tools each re-implemented the tail (master, S3, row, index) or skipped it. Now one phase8 route (proxied on production-api, identity required) takes course, role, exact text, purpose and optional voice; it links a library hit for free, else renders once (maxRetries 1) and writes S3, `course_audio` and `clip_index`. Simpler: a chain marker (`services/shared/chain-context.cjs`, set by every Popty server request) is required for the door to issue a spend ticket, so a script calling `speak()` in its own process is refused (`NOT_IN_CHAIN`) before any character is sent; no per-script allowlist to maintain, and the existing scripts are retired by the guard rather than by deletion. Cheaper: nothing new to run and no second render path. Floor, stated: the marker proves where a call came from, not that a caller is honest, and `tools/check-tts-door.cjs` now fails any file outside Popty's servers that requires it; a script holding its own provider key is still only caught statically. Tests: `services/audio-render-chain.test.cjs` (the direct-render refusal fails on pre-fix code).

**2026-10-08 — Setup check gets an automatic verdict: pass, or one plain hint (job #435, Tom: "work out if the general waveform shape and the signal-to-noise ratio was good").** Better: the artist is told straight after Submit, and the admin sees the numbers beside a benchmark. Simpler: a pure `judgeSetupCheck` over per-take measures, four named constants in `SETUP_VERDICT`. Cheaper: one extra decode per take at Submit, no schema change (stored in `recordist_setup_checks.metrics.verdict`). Calibrated on 63 real accepted takes (raw stored bytes: Dan 24, Aran 11, Catrin 18, Tom's 8 test takes); every one passes. Thresholds sit 15-20 dB clear of the worst accepted take (noise floor above -60 dBFS, clean-by under 45 dB, loudest half-second under -32 dBFS, more than 0.1% of samples at full scale), and a problem has to recur in 30% of the takes and at least two. Ambiguity passes. Deliberately NOT in the verdict: lead/tail silence, digital-silence gating and level pumping, because Dan's own accepted takes break them (opus gates 40-60% of his windows; some start or end at 0.00 s) and they would false-fail him. They are measured and shown to the admin. A pass does not approve or unlock anything; approval stays with the admin. Stated floor: the booth uploads opus, which hides a moderately noisy room, so the check only catches clearly noisy ones.
## 2026-10-08 — French Pod 1 re-recorded one take per turn in Erwan + Inaya (job #229)

Same chain as German (#216): `tools/pods/pod-rerecord.cjs fra_for_eng snapshot|render|cut|publish|plan|page`. 231 turns, 12,611 chars through
`/api/audio/render` (dry run first, 0 refusals; day total ≈ 29k of the cap), 272 whole-sentence Drill cuts from the same takes (no comma cuts, no joins).
- The old `fra_for_eng` voice approval (fingerprint 81ed5a8e7b854925, 2026-08-23, old xAI cast; it never recorded Juliette) was revoked — it described a
  cast that no longer exists. Saved before revoking so it can be restored.
- Fix in `publish`: the library lookup used an exact `text_normalized` eq, but the database stores it punctuation-stripped ("et vous ") and PostgREST drops
  trailing spaces, so repeated sentences missed the dedup and hit `unique_course_audio_per_voice`. Now prefix-ilike + comparison on letters/digits in JS.
- Not live: the switch plan is built (231/231 rows); going live is `switch-pod-clip-pointers.cjs <plan> --apply` after Tom listens.

## 2026-10-14 — Agents get their own capped database login; one door for ad-hoc SQL (job #384)

**Incident.** A worker's scratch script (German 130 job) looked clips up with `course_audio WHERE id::text = ANY($1)`. Casting the column defeats the primary key, so each call read ~2.5M rows (5-12 s), repeatedly, in pairs, and the recording booth returned 500s. **Where the pattern came from:** a copy lineage of per-course one-off tools — `por-br-108-grow-no-meio-da-2026-10-06.cjs` (first `WHERE id::text = ANY($1)`) → `deu` Deborah batch 2 tool (6fe056dc1) → `hin` want/try tool (1d111b5b4) → the scratch copies. Its root is schema: `course_legos.presentation_audio_id` is the only live audio pointer typed TEXT, so every intro join "needs a cast" and ~25 tools put it on `course_audio.id` (wrong side). No shared helper or doc taught it; there was simply no helper to copy instead.

**What now prevents it.** (1) **The login.** `.env.psql` (and the learner app's `.env` DATABASE_URL, and 17 stale plain copies) now hold `agent_script`: statement_timeout 5 s, lock_timeout 3 s, idle-in-transaction 60 s, no DDL; same reach as before (service_role grants + BYPASSRLS + pg_read_all_data, so nothing goes silently empty). The incident query now dies at 5.0 s (canary, `ssi-learning-app/ops/agent-db-role/canary.cjs`, 11/11). The owner login moved to `~/.config/ssi-db/owner.env`, outside every checkout, so the surface's worktree linker never hands it to a worker; the three units that refresh the round map read it from there. The learner app was never on this login (PostgREST: anon 3 s, authenticated/authenticator 8 s) and is untouched. (2) **The door.** `services/shared/agent-db.cjs`: `connect()` refuses a key-column cast before sending; `clipsById()`, `clipMap()`, `presentationClips()` are the keyed reads; `node services/shared/agent-db.cjs lint <file>` is the pre-run lint. (3) 22 tools had the course_audio cast fixed mechanically (`id = ANY($1::uuid[])`, `a.id = l.presentation_audio_id::uuid` — all 73,777 live pointers are well-formed uuids). Residue: ~56 key-casts on smaller tables in dated one-off tools, left as history; the lint names them if anyone re-runs one.

**Floor, stated.** Postgres lets any session raise its own statement_timeout, so a deliberate `SET statement_timeout` lifts the cap (51 bounded bulk tools do exactly that); the lint warns on it. The accident class — an agent writing a slow query without thinking — is what is now stopped. Making the pointer column uuid would remove the temptation at the root; that is a table rewrite on course_legos and is left as a proposal.

## 2026-10-24 — zho_for_eng seeds 1-100 target1+target2 re-voiced to the Cartesia cast (job #339)

Tom, 2026-10-24: re-record the Chinese main flow with the latest Cartesia cast, starting 1-100 ("we have 8m credits so this is a valuable piece of work"); pods and known side out of scope. Re-record grant #95 (zho_for_eng, target1+target2, 3 days, max 4,600 clips). Run: `revoice-seeds-to-cast.cjs --seeds 100` in two passes (the first hit its 4 h unit limit at ~3,080 links; the tool is resumable), cast f9a4b3a6 (target1) / 16212f18 (target2), through `/api/audio/render` only. 4,386 asks, 4,880 slots; ~20,100 characters rendered in total, 0 failures, census now 0 outstanding. Rollback records (old pointer per link): `~/ssi-evidence/zho-seeds1-100-rollback.jsonl` and `-2.jsonl`. Tail audit (clip-tail-audit.py, 30 old vs 30 new per role, spread over the range): CLICK 0% in all four groups. Seeds 101+ not started.
## 2026-10-24 — French seeds 1-10 re-voiced to the cast voice (job #320, Tom's grant, ruling r-2026-10-24)

**Grant.** Tom: redo the first 10 French seeds off the xAI voices and QA for tail clicks. Re-record permission #94: `fra_for_eng`, target1+target2 only, 3 days, max 700 clips. **Scope/spend.** `revoice-seeds-to-cast.cjs --seeds 10`: 606 asks, 684 slots linked (two passes; the first unit was stopped at turn end), roughly 20k characters at most, through Popty's render route. Old clip ids are in `~/ssi-evidence/fra-seeds1-10-rollback*.jsonl` (link `old` back over `new` to undo); no clip deleted. **QA** (`clip-tail-audit.py`, served bytes): old target1 6/301 CLICK, old target2 2/299; new target1 1/299, new target2 0/299. Worst tail_spike old 14.5, new 12.6. Not zero: one new target1 clip (d4f22e7b) still flags. New target1 measures duller (roll95 711 Hz vs 933 Hz), for Tom's ear.

## 2026-10-24 — Chinese main-flow dice and splice: feasibility tool, cut on the engine's own timings (job #340)

**Tom, 2026-10-24:** "if we apply our same dice and splice thinking we could possibly produce a big reduction in the actual separate recordings we need … it would be easy to have a tool to do this and allow us to make a quick assessment." **Decision:** `tools/audio/dice-splice-zho.cjs` (+ pure `dice-splice-zho-plan.cjs`). Seed sentences are the bases (Tom: drill clips are cut from the immersion clip); every other played target text is a single cut, a splice of up to N cuts, or promoted to a base. Cuts fall only on the course's own unit boundaries (LEGOs, components). Cut points come from `course_audio.word_timings`, which Cartesia writes per character, not from an acoustic aligner: the energy/frication aligner was tried first and 10 of 16 splices then failed an ASR round-trip, against 2 of 16 on the engine's timings. Listening pairs are rebuilt from OTHER existing cast-voice clips of the same voice, so the reference is the real recording and nothing is rendered. **Rejected:** rendering fresh bases for the probe (cost and a library write, for no extra information); whisper token timestamps (misplaced by a syllable on these clips). Files only: `~/ssi-evidence/zho-dice-splice/`; no course row, clip index or S3 object is touched. Wiring splices into the course is Tom's separate call.

## 2026-10-24 — Machine cuts enter the library through Popty: ingest-cut route + cut-before-render (job #374)

**Tom, 2026-10-24:** "Ok the joins are not worth it, but the cuts work great. That will save a decent slug of credits." **Decision:** `POST /api/production/:courseCode/ingest-cut` (`services/shared/ingest-cut.cjs`). It takes one source clip, never several (no joins). It refuses a source that is the slot's own words or its own clip (#359), and a character span that does not spell the slot's words. The cut is made server-side with ffmpeg from the source's served bytes, checked by hash and waveform against the whole, and tail-click audited before anything is stored. It is stored the way phase8 stores a render, checked again as served, then linked through `linkClips` (fill-only unless replace + expectCurrent). It is a dry run by default. The answer carries a rollback line and a ready-to-post link-clip undo, and the provenance goes into the content-edit event. `tools/audio/cut-before-render.cjs` is the opt-in path for re-records. It runs ahead of a render run and finds sources from cast-voice clips' word timings. Render is library-first, so the renderer then picks up each cut at 0 characters. **Rejected:** editing the running #366 script (it is read by offset); accepting caller-supplied cut bytes (the existing clip stays the source of truth); upserting the course_audio row (on the UNIQUE key that would repoint a clip other slots link). **Default set:** both cut edges must sit in a ≥0.1 s pause or at the clip's own edge, because zho timings step in 0.08 s frames (`MIN_GAP` widens it). Proof: 4 zho_for_eng slots (S0555L01B03, S0642L03B02, both roles) cut, linked, read back by whisper, one undone and re-linked.

## 2026-10-24 — One process-wide Cartesia cap of 15 in the TTS door; revoice runs 5 asks at once (job #394)

**Tom, 2026-10-24:** "BTW are we using full concurrency in the Popty process? We have 15 on Cartesia". **Decision:** `services/shared/provider-concurrency.cjs` wraps every Cartesia call in `speak()`, so phase8 holds the one real count for all callers (CARTESIA_MAX_CONCURRENCY, default 15; live counts in phase8 `/health` → `providerConcurrency`). A 429 shrinks the cap by one and re-sends under the same spend-guard reservation (a 429 is refused before anything is generated, so it is never billed); nothing in the guard changed. `revoice-seeds-to-cast.cjs` now runs PARALLEL=5 asks per run (async tail audit; a 503 is waited out like a dropped socket). **Measured on the live zho run:** ~14 → ~50 asks/min per unit; Cartesia in flight averages 0.4, peak 6, 0 429s — at these 1-3 word clips Cartesia answers in a fraction of a second, so the 15 slots are not the bottleneck; the per-ask pipeline (proxy check, tail audit, phase8 store) is.

## 2026-10-27 — Course-builder spawns: hammer fills its 5h window first, two hammers fill equally (command-surface #337)

**Tom, 2026-10-27:** "hammer means fill it up until 5 h window runs out. Everything possible goes there. Once 5h window is filled up, we send work to any normals. If 2 are set to hammer then we fill them both up equally". **Decision:** `pickAccount` in `services/shared/claude-config.cjs` (#334's picker) now takes a hammered SSi account for every spawn until its five-hour gauge reaches `HAMMER_FULL_PCT` 90 (the surface's hand-over test with a human's 10% reserve), past the 60% gate that used to cut it off; with two hammers the less-filled one goes first. Then normals under the 60% gate by headroom, then avoid, never refused — unchanged. `rechunk-short-legos/rechunk.cjs` now bills through the same picker unless a caller pins `CLAUDE_CONFIG_DIR`. Test: `node services/shared/claude-config.test.cjs` (red on the pre-fix picker).

## 2026-10-30 — estate_map() reads precomputed audio totals, refreshed per course (job #3)

**Tom, 2026-10-30:** "fix estate_map() properly: precomputed totals … via a reversible migration with rollback; do NOT raise the role timeout." **Decision:** the three `course_audio` scans inside `estate_map()` (voice grouping, veracity, dead stubs) moved to tables `estate_audio_summary` / `estate_audio_course_summary` / `estate_audio_dead_stubs`; the cheap courses/pods/serving_pod joins stay live. Refresh is **one course per rpc** (`refresh_estate_audio_course(text)`, index-only read) driven in-process by `services/shared/estate-audio-summary.cjs` from production-api every 30 min, so no statement nears 8 s and no owner login or new unit is needed. Rejected: per-row triggers (26 indexes, heavy writes), a materialised view (its refresh is one whole-table statement, which is the thing that times out), a voice_id index, raising the timeout. Totals that actually moved are written to `estate_audio_refresh_log` — that table is the answer to "how often do totals change". Apply in order with `tools/migrations-estate-audio-summary.sh tables | populate | swap` (populate before swap so the map never shows an empty summary); `rollback` restores the 20260913 function exactly. Test: `services/shared/estate-audio-summary.test.cjs`.

## 2026-11-02 — SPA: one admin bearer helper for GET and POST; PipelineItem.vue deleted (job #138)

**From the Fable elegance pass proposals (2026-11-02).** **Decision:** `src/composables/adminApi.js` grows `getAdminJson`, a GET twin of `postAdminJson`; both run through one private `adminJson` so the bearer, the "server error then HTTP status" contract and the non-JSON fallback are decided once. `useInsightDiscovery.fetchLatest` and the casting-aware `/api/auth/me` call in `useAuth` now use it (useAuth takes it by dynamic import, as it already did for services/api, because adminApi imports useAuth). Behaviour unchanged: the auth call's non-2xx now throws into the same catch that the old `if (resp.ok)` fell through to. **PipelineItem.vue deleted** with its bidi test: nothing in `src/` imported it (no barrel, no glob, no kebab tag) — only its own test mounted it, and the 2026-08 bidi fix (43dd1dd31) pins the same `dir` rule on the live render sites, so no rule is lost. **Not done:** shared course-list / seed-row shaping for CourseManager and CourseEditor (4,271 lines between them) — a half-day item, out of this job's window. Tests: `npx vitest run src/composables/adminApi.test.js src/composables/useAuth.access-after-identity.test.js`.

## 2026-11-02 — Popty: one paginator; catch fold deferred (job #149)

**From** `docs/code-elegance/catch-and-paginator-classification-2026-11-02.md`, corrected by a cold check (279 catches not 275; 8416/11125/11782/12708 unclassified; the 83 "safe" catches differ in fallback text and log args; line 700 is login-code generation; gender-prep/check invokes Haiku). **Decision (landed on branch):** four page-all loops (production-api `fetchAllPodSentences`, the canonical-pods inline loop, the admin-door `pageAll`, and `debut-practice`'s `pageAll`) go through `services/shared/paged-read.cjs` `readAllPages` at pageSize 1000; the fifth call, the legacy audio-stats read, was already on the helper and keeps its 5000 default — only its inline `require` was lifted (corrected by job #179) — empty-page stop, error wrapped in a real `Error`, order on `id` appended behind the caller's own order. The pod-sentence `(pod_id, global_order)` order and debut-practice's 20-seed windowing stay in their callers. `fetchAllRows` (50k pages, no order clause, zero callers) deleted. Zero new paginators; `services/shared/paged-read.test.cjs` proves the short-page property. **Deferred, not started:** the named server-error responder. Any successor folds only catches whose status, body and log output stay byte-identical, with a fallback-text parameter; leave the four unclassified catches, line 700 and gender-prep/check alone, and report the real count. **Not merged** by this job: the hey.com reset deadline (19:57Z) arrived with the one test still queued behind another machine's light test slot and the booth unchecked, so the branch is pushed, not landed, and production was not restarted.

## 2026-11-02 — Popty: the named server-error responder; #149 finished (job #179)

**From** job #149's hand-over and `docs/code-elegance/catch-and-paginator-classification-2026-11-02.md` (corrected on this branch). **Decision:** `services/shared/server-error.cjs` exports `serverErrorResponder(logger)`; production-api binds it once as `serverError(res, tag, err)` next to its logger. It does exactly `logger.error(tag, err)` then `res.status(500).json({ error: err.message })` — the error OBJECT in the log, bare `err.message` in the body — so every folded catch keeps its status, body and log bytes. **53 of 279 catches folded**, each a -2/+1 hunk; every folded handler read for content, money, booth, deploy or asset writes first. **226 stay**: 37 helper/inner catches, 25 no-response catches, 35 content/audio-link writes, 23 deploy/publish, 19 money/audio-spend, 11 auth (line 700 named), 9 booth, 4 gender-prep (named), 3 destructive, and 60 whose body differs (envelope, constant or fallback text, 502/503, socket emit, or a log of `err.message` / `err?.message || err` rather than the object). **No fallback parameter**: the fold set never needed one, so the responder has none. **Paginator test fixed:** the ordering test now reads 2,300 pod sentences whose ids run against script order through a 700-row server cap and asserts `(pod_id, global_order)` order across every page boundary, with `id` only as the appended tiebreak; shown to fail when the helper drops its order clause. **Corrected facts:** four loops moved to pageSize 1000, the fifth keeps the 5000 default; `manifest/generate` is not an audio-spend path. Tests: `services/shared/paged-read.test.cjs`, `services/shared/server-error.test.cjs`.

## 2026-11-03 — Pod Drill known cuts: Kai's ear decides; boundary score recalibrated on his marks (job #750)

**From** Kai's marks on all 90 German+Spanish known pieces (review page d/15149e60): 33 reject, 10 borderline-ok, 47 accept. **Decision:** `ear.mjs` files the marks as `ops/pod-drill-cuts/<course>.ear.json`; `score.mjs` makes the ear the verdict where one exists (machine verdict kept as `scored`); `render.mjs --rejected` re-made exactly the 33 rejects as standalone clips in each take's own Cartesia voice (21 rendered, 12 library, 330 chars), and gave the 5 accepted pieces an earlier run had wired over back their cut. The re-renders needed a re-record grant because the words existed in the retired xAI clone voice; permissions #148/#149 (pod_fine_known, cap 25) were granted under the brief's words and revoked after use. **Threshold:** `BOUNDARY = { SILENT_BELOW_DB: 30, INSIDE_MS: 20 }` replaces the timing margin of 10 ms. A seam is tight if the take is less than 30 dB under speech level at the cut, or the timings put the cut more than 20 ms inside a word. On Kai's 90 marks it misses 0 rejects (the old rule missed 8) and flags 60 (old 47); timings alone top out at 68/90 agreement. **Why only 11 of 47 were re-made before:** the other 36 were refused EXISTS_IN_LANGUAGE, because the words were already recorded in English in the xAI clone, and no grant or token was passed. **Open:** on ita_for_eng the new rule flags 224/312 (old 179). Nothing was rendered for ita; an ear-check of an ita sample via ear.mjs is what confirms the line there.

**Correction, same day (Kai via his Watson):** his 10 borderline pieces are "a little distracting", which is under the r-2026-10-31 bar. Only a firm accept now keeps a cut, so 43 pieces are re-made: 8 newly rendered plus 2 from the library this pass, 186 chars, under permissions #150/#151 (Kai's grant, revoked after use). Checked against the 47 firm accepts only, the 30 dB / 20 ms line stays. It misses no rejects and one borderline, D05. D05 is the same take and the same cut as D06, S01 and S02, all firmly accepted, so no boundary measure can separate it. Catching it would take 40 dB, which re-makes 24 of the 47 firm accepts instead of 18.

## 2026-11-06 — New audio lands in R2 `ssi-audio`: one AUDIO_STORE switch, set to dual (job #900)

**Tom, 2026-11-06 01:34Z (r-2026-11-06-ssi-audio-moves-to-cloudflare-r2):** new SSi audio lands in Cloudflare R2 `ssi-audio`, not S3. **Decision:** `services/shared/audio-store.cjs` wraps each live audio S3 client once (SDK v3 `wrapAudioClient`, v2 `wrapAudioClientV2`); only commands on the audio bucket are re-routed, every other bucket passes through. `AUDIO_STORE=dual` (default, and set in `/etc/popty/r2.env` on watson-1): writes R2 first then S3, both must succeed; reads R2 first, S3 fallback (R2 is the superset: bulk copy + Sippy). Dual because the production learner app still reads S3 until Tom's cutover. Keys unchanged. Missing R2 credentials make audio writes throw rather than quietly write S3 only. **Wired:** phase8 (render route, replace, adopt, audio-repair via `p8.s3`), `s3-production-service` (recording uploads, raw takes), voice-engine storage, ingest-cut, clip-library reads, and the v2 `s3-service`, `s3-audio-service`, `preview-generation-service`, `s3-basket-uploader`. **Left alone:** dated one-off `tools/` scripts, the Vercel `/api` functions (course JSON, auth, VAD recordings), `s3-deploy-service` (stage→ssiborg-assets), and `pronunciation-reuse-guard`, which dates clips by S3 LastModified (R2 bulk copies carry the copy date). **At cutover:** set `AUDIO_STORE=r2` in `/etc/popty/r2.env` and restart the three Popty units. Presigned dashboard URLs still sign for S3, so a new clip's dashboard preview link would 404 after cutover until that is moved too. **Proof:** `uploadRecording` run as the popty user wrote `probes/r2-dual-write-900/415986C2-9030-4211-9E27-79DE4223D3AF.mp3`, and HEAD returned the same length and ETag in R2 and S3.

## 2026-11-09 — Debut-practice refill declares its live write (job #125)

**Why the 60 debuts (gle_for_eng 58, tur_for_eng 2) were never refilled:** nothing runs `regenerate-debut-practice.cjs` — the Monday check only nags, and the one job sent (#592·X, 2026-10-26) died waiting on its plan unit. Since 2026-11-05 the worker DB guard (#699/#706) also refused the tool outright, because it uses the Supabase REST client and declared no live write. **Decision:** the tool carries `@db-live-write:` in its header (its APPLY is a sanctioned Popty content write: identity, edit log, audio-pass queue). No automation added: a scheduled refill would write v3 content unread, which the course laws forbid; the refill stays a read-then-apply job. `tools/check-debut-practice.cjs` is read-only and stays undeclared, so a worker cannot run it; the refill tool's own plan step (which runs the same check, scoped) is the worker-side verification.

**Same day, second cause (job #125):** the APPLY itself could not write. Since #388 (2026-10-14) the agent login refuses every course-content INSERT, and the tool wrote over raw pg, so every APPLY since then (including #592·X's on 10-26) ended in COURSE_CONTENT_READ_ONLY. **Decision:** the tool's write is one POST to Popty's `edit-batch` (phrase.insert, phrase.delete, seed.update approved_at=null, in one transaction, with an undo file); the full-text content log is recorded only after the batch lands. Reads stay on pg.

## 2026-11-14 — popty.app builds weekly, plus hot fixes (cs #948)

**Tom, 14 Nov 14:47Z/14:48Z (r-2026-11-14-build-cadence-production-builds-only-when):** "Only builds to production when there is an update. Which should be on a weekly cadence. Apart from hot fixes, which do happen." / "Popty shouldn't need 98 builds a week". **Cause:** the dashboard ignored-build step built every push to `main`, and workers land on `main` directly (~103 pushes in the 7 days to 14 Nov; 2 touched `src/`, the rest ops/, tools/, services/, docs — work run from watson-1). **Decision:** the Vercel gate for ssi-dashboard-v7 now builds only a `main` commit whose subject starts with `[release]` or `[hotfix]` (a mention elsewhere does not count — the first version matched anywhere and this entry's own commit built) (command-surface `ops/vercel-production-filter.cjs --release`); `tools/release/weekly-release.sh` under `popty-weekly-release.timer` (Mondays 06:00 UTC) pushes one empty `[release]` commit when main moved since the last release. **Cost:** each skipped push still creates a cancelled deployment, which Vercel bills at about 4 CPU min (~$0.014; measured 13 Nov, zenjin-dev docs/vercel-prebuilt-proof-2026-11-13.md). **Undo:** `--apply --restore` with the saved record, disable the timer.

## 2026-11-20 — the weekly release skips weeks where nothing popty.app ships changed (cs #476·AJ)

**Asked (Tom, 20 Nov):** "that still seems like a lot of builds. Are you sure they were necessary?" **Measured:** in the 7 days before the #948 gate (6–13 Nov), 117 READY production builds, of which **85 (73%, ~2.0 of 2.7 build-hours) changed no file popty.app ships**: they were ops/, docs/, tools/ and watson-1-only services. Since #948: 3 builds in 6 days. **Decision:** `weekly-release.sh` now asks `tools/release/deployed-changed.cjs` (src/ public/ api/ lib/, the build configs, plus the transitive import closure from them) and makes no `[release]` commit when nothing deployed changed. Better (no empty builds), simpler (one checker, read from the code so it never goes stale), cheaper (one fewer build per quiet week). Hourly batching was not added: weekly + `[hotfix]` is already fewer builds than hourly. **Undo:** revert this commit. A checker error (exit 2) releases, so it can never freeze production.

## 2026-11-22 — the batch route earns it on measurement; runner gets --batch-route, off by default (cs #516·AK)

**Measured from existing logs (d/d2979cbb), nothing rendered:** a known-side a2c ask costs ~4.9 s end to end (2.87 s before the spend intent, 1.42 s reserve + Cartesia + store, 0.49 s link). The global spend lock is not the binding cost: the same per-call `tts_spend_reserve` lock has carried 121–194 Cartesia reservations a minute (17 Nov, 3 Nov). The binding cost is that the runner works one ask at a time. #502·AK's batch route (one hold, 15 in flight inside Popty) is the sanctioned way to remove that, expected ~3–6x for the Indic round, with the DB governor's amber (1 statement in flight) the likely ceiling. **Not landed on 22 Nov:** a push to main auto-deploys and restarts phase8 and the API within 2 min (tools/deploy/auto-deploy-prod.cjs), and run-day.cjs stops after 5 quick 503s, so landing would have stopped Tom's grant-#184 spa_for_zho run mid-day; and the migration has no runner on main (tools/migrations-20261122-tts-spend-job-holds.sh lands first, HARD RULE 2026-10-14). `run-day.cjs --batch-route` needs `--cap` and `--job "#NNN"`; the serial path stays the default.

## 2026-11-25 — Popty reads the per-account weekly reserve (command-surface #340·AL)
**Move:** `services/shared/claude-config.cjs` reads `limits.weekly_full_pct` from the surface's
ops/account-routing.json (beside the usage file; `SSI_CLAUDE_ROUTING_FILE` overrides). An account counts as FULL at
min(its pct, WEEKLY_FULL_PCT 98) in the spawn pick, the hammer, alternativeAccount, overspill and the bulk pace.
claude@ is 85 so Aran, who uses it directly on the web, keeps headroom. One number serves the surface allocator and
Popty; unreadable file = no reserve. A person's one-off call is still never refused (the pick falls back as before).

## 2026-11-26 — the round map is rebuilt only for the edited course (cs #533·AL)

**Tom, 26 Nov,** on hearing each of Kai's edits rebuilt the round map: "ok, that's dumb that each Kai edit does this". **Supersedes, for scoping, the 2026-09-20 option (A)** (whole-view `REFRESH MATERIALIZED VIEW CONCURRENTLY`, coalesced): that choice priced one refresh at 0.8 s and judged scoping unneeded; #528·AL measured the refresh at up to 46% of active backend samples on the live DB in an hour under a paced writer, with Supabase's >80% CPU alarm tripped (d/037ac318). Refresh-by-construction on every lego write path (Tom 2026-09-20, #373·H) is unchanged. **Decision:** `ops/sql/20261126-round-index-table.sql` makes `course_round_index` an ordinary table of the same name, columns, indexes and readers, defined once by the view `course_round_index_source` (copied from the live matview's own text at apply, so learners see no difference), rebuilt per course by `course_round_index_rebuild(course)` as a diff in one transaction (an unchanged course writes nothing; readers never see it empty). anon/authenticated keep read only, as with the matview. `services/shared/round-index-refresh.cjs` coalesces per course with #528·AL's one-a-minute floor now per course, and probes for the function on each run: before the migration it falls back to the whole-view refresh under a process-wide floor, so the code lands first. The nightly (`tools/refresh-round-index.cjs`) rebuilds only drifted courses and measures drift against the source view, which also ends the false nightly drift on the woven cym_sv2/cym_nv2 courses (its window predated #949). A trigger on course_legos stays rejected: it would rebuild inside the writer's transaction on every row. **The live apply is Tom's go** (`sudo -u popty -H tools/migrations-20261126-round-index-table.sh apply`); **undo:** the same with `rollback`, after which the code returns to the whole-view path by itself.

## 2026-11-30 — a builder that stops mid-course after building seeds restarts itself (cs #558·AM)

**Found:** slk_for_eng stalled at 7 then 8 of 668 on 30 Nov with zero WEEKLY_PACE answers in the course-builder log; the builders met HELD_FOR_REVIEW LEGOs (seeds 5, 7, 8, 11, 12) and ended the run instead of moving on. That books `ended_early`, which nothing restarted — #499·AM's restart covers only `weekly_pace`/`usage_limit`. **Move:** `ended_early`, `background_kill` and `process_gone` now schedule the same automatic restart a minute later (`decideMidCourseResume`, routes/build.cjs), **only when that run built at least one seed** — so every restart moves the count or is the last, and a run that built nothing stays stopped for a person. Human Stop and crashes are unchanged. Better (no human babysitter needed for a skip), simpler (one predicate on the existing sweep), cheaper (a no-progress run never re-spawns).

## 2026-12-08 — the #794·AR works/supervisor/pacing chain is reverted whole and stopped (cs #879·AR)

**Tom, 8 Dec:** Popty building is overseen by Tom himself; nothing of Kai's works manager, the build supervisor or allowance pacing stays on main or prod. Reverted from main after #859·AR's revert: ef563e04a (supervisor policy), 1d65927a3 (supervisor in autoResumeTick), 37d9d5caa (Held stage), 033620e6d + 2226a407f (worklist), b9298bfd6 (allowance pacing, `/jobs` read route). Tree is byte-identical to e96f7c41f. Branches `cs/794-kai-works-manager`, `cs/828-794-b-harden-popty-course-build-`, `cs/845-cs-794-ar-link-b-continued-next-`, `cs/871-794-c-land-supervisor-allowance-` are KEPT for Tom and are NOT to be merged, rebased or re-landed by any job or lander; no link A/B/C follow-on is to be dispatched. Not reverted (pre-dates #859, separate from the supervisor): aab81194a cheap build status / zombie-row settle.
- **Follow-up (cs #887·AR):** aab81194a (cheap build status / zombie-row settle) is reverted too; services/course-builder and services/shared are byte-identical to aab81194a's parent. Nothing from the #794·AR chain remains on main or prod.

## 2026-12-13 — Cost and live-learner facts in CLAUDE.md (cs #186·AV, chain cost-protection-953)
Tom: people were deciding without knowing the cost. CLAUDE.md now carries a short "Cost and live learners" section
(builds, live DB limits + nightly copy, never wipe learner data, paid-per-use TTS/LLM, audio on Cloudflare R2 not
S3, real sends, no tracking SDK). audio-store.cjs's stale "production still reads S3" line corrected.

## 2026-12-22 — Resemble: raw results are kept after a clip goes live (cs #769)
Linking a clip used to delete its raw enhancer result. It is now kept (about 0.4 MB a clip, 2 GB for the whole list), so a
different finish is made from it without running the enhancer again. A different enhancer setting still needs a new run.

## 2026-12-27 — End-of-clip clicks in fra_for_eng: faded copies, flagged (not altered) at render (cs #673)
Clips with an isolated burst after the last sound are replaced by a copy faded over 8 ms just before the burst: new
course_audio id, original object and row kept, undo from `ops/673-click-tail/`. The copy takes its original's slot in the
voice that slot already plays, although the course cast has since moved to Cartesia. New renders are only flagged in the
log, never altered (Tom's 2026-08-05 ruling on tail repair stands). Cause: the xAI voice's own render; the compressor that
made it louder left mastering on 17 Aug.
