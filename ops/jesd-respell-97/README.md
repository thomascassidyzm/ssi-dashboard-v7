# jyst to jesd (cs #97): the before copies

Each file in `before/` is the edit-batch ops with `expect` = the words and clip ids before the change, so the change can
be put back (same op with from/to swapped; `canon:true` for `s_pod1`). `yor-rows.json` holds the Yoruba-course rows as read.
Taken read-only through Popty's API on 2026-12-29, before anything was applied.

`undo-planned/` holds the undo ops the door itself returned for each dry run (the 8 `sv2_pod1` rows can only be dry-run
once `s_pod1` is applied, as they share its clips). No batch is applied without #528's explicit go.
