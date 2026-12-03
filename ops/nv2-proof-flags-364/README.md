# cs #364·AO: 16 nv2 proof fixes Aran accepted on 3 Dec

Course: cym_nv2_for_eng (North v2). Source: #75·AO page d/7dc926d0, rows 1–7 and 9–17 ("north-flags" = ACCEPT).
Not applied: open rows 8, 18–24 (review page d/c04a1a8a) and the seed 197 be'/beth note.

Edit door: POST /api/production/cym_nv2_for_eng/edit-batch, x-agent-id
`aran-watson-364AO-nv2-proof-fixes-aran-accepted-3dec`.

- `ops.dryrun-request.json` / `dryrun.json`: the 23-op dry run (ok).
- `apply-body.json` / `applied.json`: the 19 ops applied. The 4 audio.update comma ops were dropped because
  tonight's opener-comma sweep had already put the commas on rows and clips (changed:false in the dry run).
  event_id `9655255e-a5e4-4632-864e-47a1b63dba2e`,
  undo_file `2026-12-03T14-13-17-262Z-9655255e-a5e4-4632-864e-47a1b63dba2e.json`.
- `verify.json`: live read-back after the apply (seeds?status=all).
- `flags-resolved.jsonl`: PUT lego-proof/flag and phrase-proof/flag, flagged:false with the note kept and a
  resolution suffix. 3 LEGO + 12 phrase flags unticked. S0054L02U10 could not be: the phrase is deleted (the
  route answers "not a phrase"), so it no longer shows on the proof page.
- `*-proof.before-open.json` / `*-proof.after-open.json`: open flags before and after. After: 4 LEGO (rows 8, 18,
  19, 20) and 5 phrase (rows 21–24 + S1070L01B01, a new flag not on the #75 page, left alone).
- `review-page-open8.json`: the items published as review page d/c04a1a8a.

Rows by outcome:
- 1–3, 5–7: no row change (commas were already live); untick only. Takes kept.
- 4: S0054L02U10 deleted; its clips stay in course_audio.
- 9: S1615L02 English → "that you were very brave"; Welsh takes kept; English intro is on Aran's English
  Re-record card (text_changed).
- 10: LEGO S0030L02 'diddorol' = 'interesting' inserted (is_new) and linked to the existing S1051L03 'diddorol'
  clips (target1 e487d3c2, target2 2c7f84f2). No known/presentation clip yet.
- 11–16: the Welsh words changed. The text-change trigger nulled the target1 and target2 slots (and the known
  slot where the English changed too). Old takes are no longer linked; no route keeps them serving while the new
  words wait for a take.
- 17: S1063L02B01/B02 English only; Welsh takes kept, known slot nulled.
