cs #209 (Aran 2026-12-16; Deborah accepted all 79, page d/8d6a77b5): South Orange full build, ONE edit event a69bc47d-ff29-43bb-a4e9-f0623e5827ce (95 ops): 78 applied, 1 refused.
S0036L01M2 NOT applied: S0046L01U06 "ddwedest ti be’ dw i’n moyn dweud" does not contain the LEGO "be’ ddwedest ti" as a unit (the word order differs), so the decomposer cannot tile it. The tool now refuses such moves instead of stopping. S0036L01 is 6 build + 4 use (one use short).
Marks copied from watson-1 ~/.tmpbig/sv2-fullbuild-marks/orange.json; drafts from origin/cs/197-north-shortfall-count-south-full 80809f038.
Pins (booth-pins-sv2-fullbuild.json belt Orange): Dan 47, Eleri 47, Aran 48.
Undo: POST /api/production/cym_sv2_for_eng/edit-batch {"undo_file":"2026-12-16T09-54-00-766Z-a69bc47d-ff29-43bb-a4e9-f0623e5827ce.json","apply":true} (copy: cym_sv2_for_eng.undo.json); then delete belts.Orange from the pins file.
