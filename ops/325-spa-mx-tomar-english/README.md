# ops/325-spa-mx-tomar-english — spa_mx_for_eng: keep varied tomar English, fix only rows pointing to another verb (cs #325, Kai YES 3 Dec 11:27Z)

1. `list.py <GET /seeds dump>` → `live-tomar-rows.json`: 54 live rows with a tomar form (all seed ≥116).
2. `plan.json`: 7 fixes, each with a reason citing the taught LEGO that would pull to another verb (tuve S0178L01, tener algo, tardar S0027L02). 47 kept. Table: `table.md`, published at d/855d16b8.
3. `edit.sh batch.json apply` → text event **b9bdbddd** (agent kai-325). Tiles: S0155L02U04 forced recompute via `/api/admin/recompute-decompositions` (tools/agent-admin/call.cjs --key kai) → event **79f11c7a** (`tiles-*.json`). The S0217 rows changed known side only; S0630 rows had no tiles (like their siblings), so they were left untiled.
4. `render.cjs dry|real` (tools/audio/render.cjs, course voice, no voiceId) → 14 slots, 13 rendered + 1 library, **371 chars** (`renders-real.jsonl`). `edit.sh links.json apply` → links event **9a78c607**.
5. `readback.py` → `readback.json`: 7/7 text as planned, 0 silent across seeds 155/217/630, 0 unlinked.
6. Listen page (UNHEARD): `listen-page.url`.
Gate: `gate.cjs` (copied from #307·AO; self-filter -325-). Twice blocked on the 3-writer cap; the cs-long-325-render / cs-long-325-link units waited then ran.
Undo: replay the undo files on Popty, newest first: 9a78c607, 79f11c7a, b9bdbddd. Clips are never deleted.
Gap: the render answer names no voice (voiceId null), so Tom-006 is not confirmed; Kai's ear decides.
