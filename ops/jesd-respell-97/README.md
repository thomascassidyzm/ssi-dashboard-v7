# jyst to jesd (cs #97): the before copies

Each file in `before/` is the edit-batch ops with `expect` = the words and clip ids before the change, so the change can
be put back (same op with from/to swapped; `canon:true` for `s_pod1`). `yor-rows.json` holds the Yoruba-course rows as read.
Taken read-only through Popty's API on 2026-12-29, before anything was applied.

`undo-planned/` holds the undo ops the door itself returned for each dry run (the 8 `sv2_pod1` rows can only be dry-run
once `s_pod1` is applied, as they share its clips). No batch is applied without #528's explicit go.

Applied: `s_pod1` (4 rows), 2026-12-29 20:26:42Z, event 404d98b1-60c4-450f-9a17-89c201e2619d; undo dry run passes. The 8
`sv2_pod1` rows then dry-ran clean (8 of 8) and their undo ops are saved; not applied.
Applied: `sv2_pod1` (8 rows), 2026-12-29 21:04:54Z, event 1f25cce2-a684-4ee0-90f4-8dc17710b79d; undo dry run passes 8 of 8.
Applied 2026-12-30: `nv2` (22 rows) 00:26:55Z, event a8b3c422-7911-4335-acd4-c690b304cd02; `sv2` (27 rows) 00:27:39Z, event
cdc8b00d-017c-4d0c-bf94-aff2e2154200. Both read back exactly, undo dry runs pass. `yor` (15) stopped at the dry run, not
applied: the door adds a 16th result, a `tiles.refresh` note for S0106L03, which the runner had counted as a row.
Applied 2026-12-30: `yor` (15 rows) 00:28:57Z, event 546295a4-41e1-4960-945c-67260dbe6d6f; read back exactly, undo dry run
passes, no tiles named S0106L03 so none were rewritten. All 76 rows are done.
