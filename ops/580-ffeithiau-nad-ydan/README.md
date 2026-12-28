cs #580 (Aran 2026-12-28). Undo of any event: POST /api/production/<course>/edit-batch {"undo_file":"<name>","apply":true}.

NORTH cym_nv2_for_eng, applied: S1472L02 "nad ydan ni ddim" and S1472L04 "ffeithiau" is_new false -> true.
Event d473a4b5, undo 2026-12-28T11-15-53-770Z-d473a4b5-f12c-4270-9d66-0f84bb15de10.json

SOUTH cym_sv2_for_eng S1310 sgrifennu -> sgwennu, QUEUED, not switched. The old text and clips stay live together.
- Five new S1310L04 rows (B05, U07-U10) say sgwennu; no Welsh clip yet, so the app skips each until its take links.
  Event f2bc58ff, undo 2026-12-28T11-17-14-694Z-f2bc58ff-f2df-4105-a0c0-5d56bc764344.json (then delete belt Sgwennu580 from booth-pins-sv2-fullbuild.json).
- Seed text grants (new words in the booth) on clips 3316fbcc (Dan) and 8597ed61 (Eleri).
  Event 452e7145, undo 2026-12-28T11-17-15-705Z-452e7145-c810-43aa-b072-9182d092d076.json

SWITCH, when Dan and Eleri have both read the seed and the five phrases, and Eleri has read "sgwennu" (S1052L02):
a two-voice seed grant refuses to switch on either take alone (OTHER_SLOT_SILENCED), so this is a manual step.
Fill the three <...> clip ids in south.switch.template.json, dry-run it through edit-batch, then apply. It changes
the seed and S1310L02, links the takes, clears both grants and removes the five old phrase rows (clips kept).
