# cs #562: hin_for_eng, remaining approved fix families

Row list only, nothing applied. `ops.json` is the exact list (published as d/9f68d6c1): id, old and new text, audio state, characters, romanisation.
`spec.txt` is the hand-read input, `gen.py` checks and prices it, `doc.py` writes the page. They read `live.json`, a dump of the course
from the 26 Dec 2026 nightly copy that is not committed; `gen.py` also needs `live_seeds.json`. Re-check every row live before applying.
