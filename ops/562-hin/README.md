# cs #562: hin_for_eng, remaining approved fix families

Row list only, nothing applied. `ops.json` is the exact list (published as d/9f68d6c1): id, old and new text, audio state, characters, romanisation.
`spec.txt` is the hand-read input, `gen.py` checks and prices it, `doc.py` writes the page. They read `live.json`, a dump of the course
from the 26 Dec 2026 nightly copy that is not committed; `gen.py` also needs `live_seeds.json`. Re-check every row live before applying.

## Applied 26 Dec 2026, 20:08:38Z to 20:56:57Z

`scope.py` cut the list to Kai's GO (`ops-go.json`, held rows in `held-go.json`); `batch.py` made the 17 batches, link ops and undo in `batches/`.
`run.py` applied them, `render.py` asked the one render route, `readback.py` checked every row live. `results/` holds each reply (event id, undo ops) and render answer.
New rows are not linked by the text-change trigger, so their clips are linked by a second ask of the render route (free).
