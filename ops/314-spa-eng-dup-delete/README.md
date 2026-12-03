# ops/314-spa-eng-dup-delete — spa_for_eng: delete duplicate S0076L03B04 (cs #314, the row #313 held)

Kai said yes. S0076L03B04 "I have already learned | Ya he aprendido" was word for word the same as S0076L04B03, with the same three clip ids, and sat one LEGO before "ya" is taught. Deleted through Popty's admin edit door (`batch.json`: one `phrase.delete` with expect = texts + lego_index). 0 characters; no clip touched.

Checked live first: texts and clips identical; S0076L03 keeps B01, B03, B05 (BUILD) and has 9 B/U rows after (floor 5). Gate `../313-spa-eng-same-seed-moves/gate.cjs` open (1 writer, load ok).
Dry run `dry.json`; applied `applied/apply.applied.json` — event **7f045b7c-2bbb-44df-9ba3-f97c7292ff46**. Read-back `readback.txt`: B04 gone, S0076L04B03 present with clips, S0076L03 9 rows, 0 silent in seed 76.

## Undo
`node tools/agent-admin/call.cjs --key kai --agent kai-314-spa-eng-dup-delete POST /api/admin/course-edit/spa_for_eng/edit-batch '{"undo_file":"2026-12-03T10-37-38-645Z-7f045b7c-2bbb-44df-9ba3-f97c7292ff46.json","apply":true}'`
(`dry.json` undo_ops holds the full row.)
