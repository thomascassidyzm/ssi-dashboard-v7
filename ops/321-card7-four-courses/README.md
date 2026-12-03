# cs #321: APPLY card 7 for ara / spa_mx / fra / zho _for_eng (Kai YES 3 Dec 10:48Z) + Kai's 50% full-form rule

Source plan: #310·AO d/1e29786c (`ops/310-p17-baskets/`, copied from 0945d2bd1). German is #318·AO, not here.

- `plan/<course>.py` — the ops per row: #310·AO's settled ops first, then the 50% top-ups (weakest drill rows replaced, rows added).
  `plan/<course>.json` — the same, exported against a live read (`export.py`), insert ids assigned, `expect` = live text.
- `check.py <course> <live.json> <lids…>` — per basket full-form share before → after, floor, ZUT clash, twins course-wide, untaught tokens.
- `ff.py` — the full-form matcher (Arabic: vowels/ case endings / leading هل أنت ف; French elision; Spanish enclitics; Chinese substring).
- `apply.cjs precheck|render|batch|dry|apply|readback <course>` — Popty only (render route; edit door). Clips first; text + links in one
  transaction; a row without its clips is not written. Known clips in the course voice under Kai's token (see header).
- `voices.json` — each course's resolved cast (GET /api/courses/<c>/voice-config/resolved, 3 Dec).
- `renders.jsonl`, `applied/`, `readback-<course>.txt` — what happened. Undo: the `undo_file` named in `applied/<course>.json`.
Ownership held: #316·AO ara S0034L02×6 + S0451L01U01; #311·AO fra S0527L04B03/U04. Nothing regenerates; re-read live before reuse.
