# cs #658·AR — North v2 (cym_nv2_for_eng): "that" on bo’/bod/fo’/fod English; S0097L01 "yes, I had"

Aran 2026-12-08: "Add "that" to all 32 … do it now, not after launch". Source list: Deborah's doc d/321e83bb; the live rows won.

- `that.cjs` — reads Popty's seeds route, builds the edit ops, posts them to `POST /api/production/cym_nv2_for_eng/edit-batch`
  (editor `aran-that-bo-fod-1208`) in batches of ≤100 (whole LEGO+carrier groups per batch). Modes: none = dry run,
  `--apply`, `--verify`. Applied 2026-12-08 12:38Z: events 1d6238b7 (100 ops) + ca90b581 (79 ops) = 12 LEGOs, 160 phrases,
  7 seeds. Verify: all 179 rows say the new words, Welsh text and Welsh clips unchanged, every English known slot emptied.
- Held, NOT changed (for Aran): infinitive bod/fod rows ("to be quiet" etc., 6 LEGOs + 7 phrases), where "that" is
  not English; 5 carriers where "that" would follow although/because; 2 carriers whose English does not contain the
  tile gloss. Listed in `cym_nv2_for_eng.plan.json` (`held`, `infinitive`).
- `fill-plan.cjs` — turns the applied rows into `plan.json` / `only-legos.json` for `tools/audio/aran-clone-english-fill.cjs`,
  run unchanged with `ARAN_FILL_DIR=~/ssi-evidence/ssi-dashboard-v7/ops/658-that-bo-fod-1208` (its own `plan` is refused
  by the worker bulk-read guard). Render/link logs live there.
- Booth: `services/voice-engine/booth-wanted-phrases.cjs` NV2_658_PINS (160 phrase lines) + 2 PINNED_INTRO_LINES put the
  changed lines on Aran's English booth 'Record these first'.
- Clone fill (2026-12-08): 147 rows clipped (142 rendered, 5 library), 6,134 characters; 32 rows left silent on
  EXISTS_IN_LANGUAGE (already recorded in English in another voice). The 9 silent LEGO known slots get no booth take.
  `doc.cjs` writes the before/after doc (published d/f3c186c6).
