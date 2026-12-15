cs #922 (Aran 2026-12-15): applied #919's draft for sv2 S0079L01 "he said that he | ddwedodd e fod e", Deborah approved all 9 verbatim (15 Dec 19:45Z), plus #1130 moved.
ONE edit event a7c8a994-35d5-4b47-9feb-2b17f6abc4ba (the door refuses leaving S0079L01 with no practice between a move and the adds):
  - S0079L01U01 "he didn't tell me anything else | ddwedodd e ddim unrhyw beth arall wrtha i" -> S0265L01U06 (use); its three clips carried (known d0340c46, t1 8fca15d5, t2 1b669972); status stays draft as before; it had no pins.
  - added S0079L01B01-B03 + U02-U07 (U01 id not reused), status released. Phrase gate (tools/phrase-gate/check-generated.cjs) PASS 3 build + 6 use before applying.
Undo: POST /api/production/cym_sv2_for_eng/edit-batch {"undo_file":"2026-12-15T19-49-41-164Z-a7c8a994-35d5-4b47-9feb-2b17f6abc4ba.json","apply":true} (copy: cym_sv2_for_eng.undo.json).
Tool: tools/course-optimization/sv2-922-s0079l01-2026-12-15.cjs (mode both). Pins: services/voice-engine/booth-pins-sv2-922.json (Dan t1, Eleri t2, Aran known; 9 each). No library clip held any of the 18 lines.
Audit (tools/audit-linked-clip-text.cjs, after apply): 0 mismatches on the 10 touched rows (507 course-wide, none ours).
