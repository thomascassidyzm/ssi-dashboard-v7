# Welsh v2 debut practice gap — drafts (job #820, step 1 of 2)

DRAFT ONLY, not applied. BUILD/USE practice lines (3 BUILD + 5 USE each, the phrase floor for seed > 3)
for the debut LEGOs with no practice in seeds 55-99: North `cym_nv2_for_eng` 55 LEGOs, South `cym_sv2_for_eng` 53.

- `north.tsv`, `south.tsv` — the hand-drafted source (L = LEGO, B = BUILD, U = USE; English, Welsh).
- `drafts.json` — the same, per course, for step 2 to apply through Popty's edit route after Aran's OK.
- `review-items-*.json` — what was posted to the review pages (North /d/b8fd5040, South /d/bf50e0c1).
- `build.cjs` — rebuilds drafts.json and review items from the TSVs (no database access).

Hand-drafted because `tools/course-optimization/regenerate-debut-practice.cjs` (plan mode) was refused by the
worker DB guard (UNGOVERNED_DRIVER: it loads supabase-js while declaring @db-live-write).
Step 2 must re-check each LEGO still has 0 BUILD/USE before appending, and re-check vocabulary against the
real played order (only the flow pages were available here).
