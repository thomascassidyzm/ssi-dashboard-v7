# ops/315-card10-component-tiles — card 10: spa_mx echo tiles + spa_for_eng creo que tiles (cs #315)

Kai YES 3 Dec 10:38Z to card 10 of the cs #301·AO decision cards (d/4555de7f).

## Live read (3 Dec ~10:40Z, Popty script-view + seed baskets; `mx-comps.json`, `es-comps.json`, `live/`)
- **spa_mx_for_eng**: 84 component rows whose English equalled their Spanish. 74 of them were in seeds 600-667 and were all fixed.
  The 10 before seed 600 were kept as they are, because English really uses that word: bar (S0118L05), no (S0145L01), me ×5 (S0011L01,
  S0032L01, S0161L04, S0183L04, S0205L01), idea (S0259L01, S0541L01) and ideas (S0335L02).
  Six more echoes were only in the LEGO `components` JSON (porque, necesita, cosas, bolsa, te, …), where the row already had English. The JSON
  of all 35 affected LEGOs was rebuilt so that it matches the rows.
- **spa_for_eng**: the components JSON of every creo LEGO already said creo. The stale text was in the component ROWS (`…C01`/`C02`).
  There were **7, not 6**: S0047L01, S0163L03, S0256L01 ("I think I'll be ready | Pienso que estaré listo"), S0303L02, S0304L03, S0328L01
  and S0636L01. All 7 now say creo / creo que / Creo que estaré listo. Their English is unchanged.

## Files
`english.json` holds the English for each tile, with a `best` note where it is best effort. `build.cjs` is pure and writes
`mx1/mx2/es.batch.json` (every op expects the live read). `tiles.json` is the was→now table. `*.dry.json` are the dry runs.
`applied/` holds the responses and undo files. `needs.json` + `run-renders.sh` → `renders.jsonl`. `links.batch.json` is the known-slot links.
`readback.json` is the final read.

## Events (Kai-signed admin edit door, agent kai-315-card10-tiles)
es 22913185 (7 rows; the trigger re-pointed 6 to the existing creo / creo que clips) · mx1 c7514eb3 (44 ops) · mx2 233274c4 (65 ops)
· known-slot links c064d31f (66). Renders: 57 answers, **all library, 0 chars**. That is 55 English texts plus "Creo que estaré listo" in
both voices; the render route linked the Spanish pair, and the English needed the links batch.

## Read-back
81/81 rows have the planned text, and 0 have a silent slot. All 85 component rows in spa_mx seeds 600-667 now have 0 echoes and 0 silent English.
The components JSON of 35/35 LEGOs is as planned.

## Best effort (ambiguous; the LEGO's own English or the course convention was used)
S0603L02 donde vivir→"to live" · S0604L01 se→"herself" · S0606L02 lo/que→"that"/"which" · S0611L03 lado→"place" ·
S0618L01 mucho→"a long" · S0621L01 me→"myself" · S0653L01 le→"to her" (the LEGO says "does it matter to her", but seed 653 is
usted, "Do you mind madam?", so the LEGO English itself may be wrong) · S0657L01 se→"themselves".

## Listening page (UNHEARD)
https://watson.saysomethingin.app/k/23vPmghUDp6eMF4PVNeMYq/d/52a62921

## Undo
Replay newest first: `POST :3470/api/admin/course-edit/<course>/edit-batch {"undo_file":"<name>","apply":true}` (`tools/agent-admin/call.cjs --key kai`).
Order: c064d31f, 233274c4, c7514eb3 (spa_mx_for_eng), then 22913185 (spa_for_eng). Clips are never deleted.
