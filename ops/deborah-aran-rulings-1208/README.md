Aran's rulings (8 Dec, review page d/9efdfe1c) on Deborah's 5 open Welsh v2 North (cym_nv2_for_eng) proof flags, cs #485·AR. Tool `rulings.cjs` (copy of ../deborah-4807-comma-1208/commas.cjs, editor `deborah-watson-aran-rulings-1208`): word changes through Popty's edit-batch door; the text-change trigger nulls each slot whose words change, so the old take becomes an orphan on that voice's computed re-record card. Nothing rendered, no clip deleted. Run: `node rulings.cjs [--apply|--verify]`; tiles read through Popty's seeds route into cym_nv2_for_eng.tiles-before.json / tiles-after.json.

Rulings:
- S1211L01U02 (#4558) ACCEPT: 'ia, ddudon nhw fod o’n beth da' -> 'do, ddudon nhw …'; English unchanged. Welsh takes re-recorded; English take kept. Row stores no tiles.
- S1183L02B01 (#4141) ACCEPT: English 'I haven’t seen them yet' -> 'that I haven’t seen them yet'; Welsh unchanged, Welsh takes and tiles kept; English take re-recorded.
- S1146L03B01 (#3653) ACCEPT: 'achos i ni drio’i drwsio fo' / 'because …' -> 'ar ôl i ni drio’i drwsio fo' / 'after …'; first tile relinked 'achos' S0031L01 -> 'ar ôl' S0277L02, LEGO tile S1146L03 kept. All three slots re-recorded.
- S1070L01B01 (#2559) "Keep both forms: no change": no edit; flag closed as no change per Aran.
- S1151L02 (#3781–3783) APPLIED in round 2 (byddai.cjs, Aran Y 12-08, event a3937ff6): "B01–B03" meant the page's B02–B04. LEGO
  'fyddai’n digwydd' -> radical 'byddai’n digwydd' (components too), and every line carrying it: seed S1151, C01, B01, U01–U06.
  B02–B04 also gain leading "be’" (ghost tile, course convention) and 'what' in the English. No LEGO intro exists. 27 slots
  nulled for re-record (target1 12, target2 12, known 3); flag S1151L02B02 closed.
