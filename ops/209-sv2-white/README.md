cs #209 (Aran 2026-12-16; Deborah accepted all 48 at 09:22Z): South White full build applied to cym_sv2_for_eng, ONE edit event 8579c642-026f-4c82-a2af-6b09c8fe20a2 (60 ops).
36 new phrases (B/U) + 12 moves (M: recorded phrases re-basketed as use, clips kept, old ids deleted). Drafts: drafts/ (copied from cs/197 branch); marks: marks-white.json; plan/result: plan.json, apply.result.json.
Pins: services/voice-engine/booth-pins-sv2-fullbuild.json belt White — Dan 21, Eleri 21, Aran 20 (Welsh skipped where the words already had a clip; English only where no North/South clip).
S0002L02M1-M3 English ("I want to try…") does not contain the LEGO English "I’m trying"; the Welsh does (live gate); reviewer accepted.
Floor after: S0002L01-S0007L02 (10 LEGOs) meet 3 build + 5 use; S0001L01 1+1, S0001L02 2+1, S0001L03 1+1 cannot (seed 1).
Undo: POST /api/production/cym_sv2_for_eng/edit-batch {"undo_file":"2026-12-16T09-28-14-338Z-8579c642-026f-4c82-a2af-6b09c8fe20a2.json","apply":true} (copy: cym_sv2_for_eng.undo.json); then delete belts.White from the pins file.
Tool: tools/course-optimization/sv2-fullbuild-apply.cjs.
