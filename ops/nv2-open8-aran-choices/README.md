# cs #384·AO — Aran's 3 Dec choices on the 8 open nv2 proof flags

Course cym_nv2_for_eng (launch Wed 9 Dec). The open rows came from #364's review page (ops/nv2-proof-flags-364/review-page-open8.json).

- `row18-rewrites.json`: the 10 S1573L02 phrase rewrites round 'gwneud' (Welsh by the agent, so Aran should listen to them).
- `ops.json` → `dryrun-request.json`/`dryrun.json` → `apply-body.json`/`applied.json`: one edit-batch, event
  5e7d2b8e-1a21-4c31-9786-4db120b0ba3b, undo file `~/ssi-evidence/ssi-dashboard-v7/ops/course-edit-undo/cym_nv2_for_eng/2026-12-03T14-27-38-612Z-5e7d2b8e-….json`.
  - row 8: S0123L03 → 'yn nes ymlaen', target slots audio.linked to S0123L03U07's clips.
  - row 18: S1573L02 → 'gwneud y gwyliau’n arbennig iawn' / 'to make the holidays very special' + components, 10 phrases re-worded.
  - row 19: S0224L01 known → 'to give it to him' (Welsh takes kept).
  - rows 21-24: S0115L02B03, S0116L02B04, S0123L02B02, S0127L01B07 deleted.
  - row 20 (S0226L01 'tasech chdi’n arafu'): no content change.
- `flags-resolved.jsonl`: the 4 LEGO flags PUT flagged:false, note kept + resolution suffix; the 4 deleted phrases answer
  "not a phrase" (their flags no longer show). `*-proof.open-before.json` / `*-proof.open-after.json`: 4 LEGO + 1 phrase
  open before; 0 LEGO + S1070L01B01 (left alone by choice) after.
- Pins: services/voice-engine/booth-wanted-phrases.cjs NV2_384_PINS (30 phrase slots) + 3 PINNED_INTRO_LINES.
- `booth-readback.jsonl`: GET /api/recording/voice/<id> after Popty served f93b4ca0d (2026-12-03 ~14:36Z): the pinned 'Record these first' lines per voice.
