# ops/ita-for-zho-second-pass — cs #954, ita_for_zho second pass: PLAN ONLY (nothing applied, 0 characters)

- `plan.json` — the plan the apply job consumes: five families (ZUT clashes, never-taught not-new LEGOs, wrong tiles,
  gapped "…" prompts, seeds 174/265), each item's ops in Popty edit-op terms with `expect` = the live text read at
  2026-12-02T13:14:03Z, character estimates (Chinese once, Italian twice), and `held_for_kai` (H1–H3).
- Regenerate: fetch `GET :3470/api/production/ita_for_zho/seeds` to a file, then
  `LIVE_JSON=<file> python3 -I build_plan.py plan.json`. Detectors (read the same dump): `f1b.py` (ZUT, tiered cold /
  BUILD-only), `k23.py` (marked-sense context audit), `f2.py` (not-new LEGOs whose exact form no new LEGO teaches),
  `f3.py` (component tiles not part of their LEGO). No database access: the dump is Popty's GET route.
- Intro (`intro.rerecord`) texts are drafts for the estimate; the apply job writes the final line (O13, K23b).
- The apply job must re-read the course live first: other Italian jobs were applying on 2 Dec.
