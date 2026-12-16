cs #175 (Aran Y 16 Dec, Deborah): four South edits to cym_sv2_for_eng, edit event 9086fd31-4ad8-4947-8c09-db7c18687106.
Deleted S0090L02B03 "joies i'r ffilm 'na’n fawr iawn" and S0108L01B04 "gwneud yn eitha’ clou". S0090L01U05 watch -> read (both sides).
S0114L01B03 / S0115L01B06 dropped the "y" (Welsh clips unlinked, English clips kept). Pins: services/voice-engine/booth-wanted-phrases.cjs SV2_175.
Floor after (phrase-structure checkBuildUsePhrases): S0090L02 2 build + 5 use (BELOW, caused by this delete); S0108L01 6 + 1 use (BELOW, was already 1 use);
S0114L01 0 counted build (BELOW, existed before: its rows do not contain "ddylen i ddim"); S0090L01 and S0115L01 ok.
Undo: POST /api/production/cym_sv2_for_eng/edit-batch {"undo_file":"2026-12-16T08-20-09-979Z-9086fd31-4ad8-4947-8c09-db7c18687106.json","apply":true}. Tool: tools/course-optimization/sv2-175-four-south-edits-2026-12-16.cjs.
