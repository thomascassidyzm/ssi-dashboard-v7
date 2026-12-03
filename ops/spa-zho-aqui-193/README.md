# spa_for_zho stray aquí: fix PLAN (cs #193, 3 Dec 2026)

This is a plan only. Nothing here writes to the database or renders audio.

- `aqui-fix-plan.md`: the per-row table Kai rules on (the same text is published).
- `aqui-rows-plan.json`: all 379 aquí rows (phrase ids included). Each has its class, proposed Spanish (`new_es`), proposed Chinese (`new_zh`) and duplicate flags. This is the input for the later apply job.
- `plan.py`: classifies the rows, holds the hand-read overrides, and runs the duplicate check.
  Run it as `python3 -I plan.py <dump.json> <out.json>`.
- `render.py`: builds the markdown from that output.

The dump came from `tools/course-optimization/course-dump-readonly-2026-10-14.cjs spa_for_zho <file>`, run once and unchanged against the nightly QA copy `ssi_copy_20261202t033000z`.

The apply job must write the rows first and render the audio after (record-after-rows).
