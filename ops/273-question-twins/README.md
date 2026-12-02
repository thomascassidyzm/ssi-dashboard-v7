# cs #273 — practice phrases that differ only by a trailing "?" (Tom, Easy-mode testing, 1 Dec 2026)

Regenerates (nightly QA copy, read-only):
1. `node tools/paid-cleanup-717/snapshot.cjs <course> <snapdir>/<course>.json` for every beta/live course (env from ~/ssi-restore/qa-copy-fresh.env).
2. `node ops/273-question-twins/census.cjs <snapdir> ops/273-question-twins/census.json` — groups of BUILD/USE rows in one LEGO whose
   texts match apart from a leading "¿" / trailing "?" (and the space before it); verdict question / statement / unclear.
3. `node ops/273-question-twins/plan.cjs ops/273-question-twins/census.json ops/273-question-twins/changesets` — one changeset per course
   plus `plan-log.json` (deleted, kept slots, unclear, no-audio).

Rule: a QUESTION group keeps one row with its "?" (USE before BUILD). Every other row is deleted if the LEGO stays at the floor
(4 BUILD / 5 USE; 1/1 for seeds 1-3), else its slot is kept and given the survivor's exact words and clips, and logged as a slot
that wants a fresh phrase. Unclear groups (declarative questions like "you don't mind?", fragments) are logged only.

Does NOT regenerate once applied: `changesets/*.applied.jsonl` (ledgers, undo files). Never edit a changeset after its first night.
Apply (22:00-07:00 UK): `node tools/changeset/apply-changeset.cjs ops/273-question-twins/changesets/<course>.changeset.jsonl --agent cs-273`.

Verify after the night run: snapshot the same 21 courses from the NEXT nightly copy and re-run census.cjs. Expected residue:
the 5 unclear groups only; every other group gone, because a
kept slot now holds the survivor's exact words, which is no longer a "?"-twin. The 21-course rerun of 1 Dec 15:10Z dry-ran
all 107 ops through the live edit door (rolled back): all passed (drift, QUESTION_TWIN end state, ROMAN_STALE).

Kai's 67 question slots (cs #472, list https://watson.saysomethingin.app/k/4lwI7XYSzrwnm7M4pvBGqH/d/0c36538e), cross-checked 1 Dec
before the night run: none of the 107 ops deletes or re-points any of those slots (known, target1 or target2), and no op points
any slot at a statement clip Kai moved a question off. Only kor_for_eng is in both lists. eng_for_spa (S0278L01B02, held and
silent) is not in this job at all. Nothing held, so the changesets are unchanged.

Correction, 1 Dec (Astra): the 2 jpn groups (S0067L01, S0281L02) were held as "no target clips"; wrong. Both survivors
have two target clips but NO KNOWN clip. `known-clips.json` names the library's existing known clip for each survivor's
exact words (Popty render route, dryRun, source "library", 0 characters); plan.cjs links it to the survivor, then
merges the twin as usual. 4 more jpn ops (111 in all), dry-run clean on live. Residue to expect after the night run: 5.

STRICT FILTER, 1 Dec before the first night (Tom's room): merge only when BOTH sides are the survivor's exact words once a
trailing "?" (and the space before it) is removed. 88 of the 109 merge ops pass (the original 107 plus the 2 jpn ones);
21 are held in plan-log.json `held_not_strict`: 13 leading "¿", 7 capitals only, 1 both. None has different words.
Tonight: 90 ops in 13 courses (88 merges + 2 jpn known-clip links), all dry-run clean on live. Residue to expect after the
night run: the 5 unclear groups plus the groups still holding a held_not_strict row.

NIGHT 2 (Kai, 1 Dec: the 21 pairs differing by a leading "¿" or capitals ARE the same phrase). Only after night 1 checks
clean, on the next nightly copy: snapshot the courses, `census.cjs`, then `plan-night2.cjs <census> <snapdir>
ops/273-question-twins/night2`. The survivor keeps its question clip and is spelled the course's way: an opening "¿" where
that side's questions open with one, and the first letter cased as 80% of that side is ("I" never counts, never lowered;
spa_for_eng is mixed, so its survivors keep their own casing). Live pre-check: dry-run every night2 batch through the edit
door, then `night-run.sh ops/273-question-twins/night2` at 22:35 behind the same gate. Rehearsed on the 1 Dec copy: 27 ops
in 10 courses (6 survivors re-spelled, 3 twins deleted, 18 slots given the survivor's words and clips), all dry-run clean.

NIGHT 1 VERIFIED, 2 Dec (2 Dec 03:30Z copy, snapshots of the 21 courses): census = exactly 26 groups — the 5 unclear, the
2 French groups Kai holds (S0150L02, S0160L01: space before "?"), and the 19 night-2 groups. NIGHT 2 built on that copy:
27 ops in 10 courses (6 re-spelled, 3 deleted, 18 slots), `--check` OK, and every batch dry-run clean on live through
/api/production/<course>/edit-batch with apply false (rolled back). The shared agent key is refused (403, no admin:all) even
for `--dry-run`, so night 2 is Kai's to run, French first, 22:00-07:00 UK:
`node tools/changeset/apply-changeset.cjs ops/273-question-twins/night2/<course>.changeset.jsonl --key kai --agent kai-273`.
Residue to expect after it: 7 (the 5 unclear + the 2 French held).
