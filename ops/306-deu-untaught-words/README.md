# ops/306-deu-untaught-words — deu_for_eng: practice rows using untaught German words (cs #306·AO, 3 Dec 2026)

Card 3 of d/4555de7f, Kai YES 10:08Z. Rules applied: K15 (never a LEGO to license phrases), Kai 10:14Z (a word in an
earlier seed sentence → LEGO at that seed, L27), Kai 10:20Z (reword into taught words; delete only as a last resort),
Kai's 21 Sept split-verb ruling (split separable verbs after seed 92 are allowed and left alone).

## Result
- Untaught-word hits (committed `tools/nightly-course-scan/analyse.cjs`, run unchanged on a live route dump): **257 → 91**;
  all 91 are allowed split separable verbs (`classify.cjs`), real hits **174 → 0**.
- 160 rows reworded (138 from the plan + 22 in `replan2`), 4 LEGOs added or played (S0613L03 dort, S0098L03 etwas anderes,
  S0657L03 wie fühlt ihr euch, S0083L03 ich stimme dem zu), 5 seed rows moved under the LEGO that teaches their word,
  2 rows deleted (seed 525, Kai 11:25Z/11:30Z), 0 held.
- Audio 20,886 chars (renders.jsonl: main 15,555 · replan2 2,960 · follow-up 1,505 · seed 83 866), Cartesia course voices,
  intros voiced by Popty's resolved narrator; every clip linked; read-backs show no silent row. UNHEARD.
- Table: https://watson.saysomethingin.app/k/kVMfP9GMywLY7bWCXjymIC/d/3524c277 (`table.md`, built by `table.cjs`).
- Listening pages (562 clips, UNHEARD): https://watson.saysomethingin.app/k/0QyvkTpl9EWPlN5drDxKNj/d/ab1f8f61 and https://watson.saysomethingin.app/k/omYudIvwYTgX8UpXMj84Xu/d/1111996c (`listen.cjs`; review pages cap at 500 items, so two plain pages).

## History worth knowing
- The first 167-op plan predated Kai's 10:14Z/10:20Z rules and was reverted (event 0b6acd3b). The replan still carried
  11 deletes; 9 had gone live in batch 1 before the parent's hold arrived. They were restored as rewords (`replan2`), and
  batch 2's 2 deletes were pulled before it ran (`batch-2-ops-checked.with-deletes.json` is the original).
- `classify.cjs` credits a word that appears in an earlier seed sentence; that over-credits a different word with the same
  spelling (plain *lernt* vs kennenlernen, preposition *aus* vs ausmachen, *kennen*). Those 11 rows are in `replan2.tsv`.
- Seed 83: the 11:21Z "with that | dem" plan never wrote (unit stopped); 11:28Z replaced it with the split LEGO.
- The `dort` intro was refused 403 VOICE_POLICY (hand-picked narrator); `apply.cjs` now leaves the presentation voice to Popty.

## Files
`plan.data.cjs` → `build-plan.cjs` → `plan.json` + `batch-N-ops/undo.json`; `apply.cjs` (precheck | dry | text | audio | readback;
`PLAN_FILE` / `PFX` / `CHAR_CAP` knobs); `replan2.*`, `fu-*` (seeds 98/195/657), `s83-*`, `s525-*`; `run.sh`…`run6.sh` the
systemd-unit drivers; `writer-check.sh` the 3-writer cap + load gate; `listen.cjs` the listening page.

## Undo (newest first, Kai-signed admin door)
`node tools/agent-admin/call.cjs --key kai --agent kai-306-deu-untaught POST /api/admin/course-edit/deu_for_eng/edit-batch --body-file <{"undo_file":"…","apply":true}>`
using each event's `undo_file` in its `*-apply-result.json`: 3f2a1045 (525), ef04cc3d (83), 7ca2556e (98/195/657),
239c9229 (replan2), 1cf9fad8, 1082f07b, 806cbcf4 (batches 3–1). Clip links are undone by the same files.
