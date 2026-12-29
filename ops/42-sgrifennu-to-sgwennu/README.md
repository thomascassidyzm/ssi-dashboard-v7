cs #42 (Aran 2026-12-29, Y to the list d/42b5aba5): 41 South practice phrases (cym_sv2_for_eng), sgrifennu -> sgwennu.

QUEUED IN CODE, no database write: services/voice-engine/phrase-text-swaps-sgwennu.json lists them. Learners keep the old
words and old clips; Dan (target1) and Eleri (target2) are asked for the new words under "Record these first".

SWITCH: automatic, per phrase, when the second of the two takes is filed (services/voice-engine/phrase-text-swaps.cjs):
dry run, then words + tiles + both clips in one transaction. Old clips are kept. Each switch writes its own undo file
in the course-edit-undo directory for cym_sv2_for_eng; its name is in the "[PhraseSwap]" log line.
FALLBACK (admin): GET /api/admin/phrase-text-swaps shows each phrase; POST {"apply":true} switches any that have both takes.

UNDO: before a switch, remove the phrase from the JSON. After it, remove it from the JSON, land that, then
POST /api/production/cym_sv2_for_eng/edit-batch {"undo_file":"<name>","apply":true}.

Seed 1310 is separate (ops/580-ffeithiau-nad-ydan) and its switch is manual.

READ BACK 2026-12-29 12:24Z on 26da4ecf7 (readback.json): Dan 41 lines, Eleri 41, none already recorded; all 41 live rows
still say sgrifennu with their old clips. S1444L01U05 had no Eleri clip before this job (its words changed 24 Dec, aran-892).
