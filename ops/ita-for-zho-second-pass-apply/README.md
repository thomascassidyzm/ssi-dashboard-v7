# ops/ita-for-zho-second-pass-apply — cs #201·AO, APPLY of #954's plan families Q1–Q4 (Kai "2. Yes", 3 Dec 00:24Z)

The plan is `../ita-for-zho-second-pass/plan.json` (#954·AN, read live 2 Dec 13:14Z). Family 5 and H1/H2/H3 are NOT applied.

Order (rows first, then audio — the record-after-rows rule, cs #56):
1. `drift.py <plan> <live.json> drift.json` — every op's `expect` against a fresh `GET :3470/api/production/ita_for_zho/seeds`.
   3 Dec 00:30Z: 77/77 items match, 0 drift.
2. `build_ops.py <plan> <live.json>` → `batch-q3.json`, `batch-q1.json`, `batch-q2q4.json` (Popty edit ops, each guarded by
   `expect`) + `intros.json`. Translation rules are in its docstring. Held at apply: **1.l03** (S0203L01 → cosa faresti) —
   the database's debut-practice guard refuses it (its only practice row left would be the bare echo); held whole, not forced.
3. `edit.py <batch> [--apply]` → Popty edit-batch, Kai key, agent `kai-201-ao`. Answers (with `undo_ops`) in `undo/`.
   Q3 ev 862341bb, Q1 ev d7877f6a (both via /api/production/…), Q2+Q4 ev 25d1804a (via /api/admin/course-edit/…, the signed
   door that reads the Kai key, needed for kai_go on the new LEGO S0278L02).
4. `plan_renders.py <live-after.json>` → `items.json`: an intro per intro.rerecord LEGO (course template, plan's context
   note after 意大利语里。) + every written row's EMPTY known/target slot.
5. `render.py dry|real` → `dryrun.jsonl` / `renders.jsonl` (POST :3470/api/audio/render; intros name Cartesia f9a4b3a6,
   the voice of all 564 ita_for_zho intros since #392 — the resolver still answers Azure for role presentation).
   `dryrun-1-azure-intro-refused.jsonl`: the first dry run (VOICE_NOT_CAST, then Popty restarted mid-run).
6. `link.py dry|real` → /link-clip fill-only for known/target clips; intros bind themselves (legoId).
Undo: post `undo_ops` from `undo/batch-*.apply.json` back to the same door; a link's undo is the same link with audioId null.
7. `deliver.py table results.md` (published for Kai: d/8191145d) and `deliver.py listen <clipdir> <spec>` → `listening-spec.json`
   → `clip-page.cjs` (d/8f2e5409, 38 rendered clips, UNHEARD). Plain page, not review mode: clip-page's review mode is refused
   by /api/review-page since signed file urls start /k/… (3 Dec).
Result 3 Dec: 941 chars, 38 recorded + 11 library, 29 intros bound, 20 slots linked (ev 36c1f932). The 2 refused known
slots (S0041L01 我感觉, S0254L01 从早上; EXISTS_IN_LANGUAGE) got the existing Azure Xiaochen takes, ev 90b2e90c (undo/link-silent2.*). Live read-back: 0 silent.
