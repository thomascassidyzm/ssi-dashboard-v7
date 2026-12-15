# tam_for_eng text drafts — check fixes (cs #661)

The drafts' only home was the 24 published batch pages (B1–B23 + rulebook); nothing is in Popty yet.
`seeds-2026-12-14-before.json` = those pages parsed (check job #641). `edits.py` = the hand plan per seed
(family, LEGOs, note). `python3 apply.py` writes `seeds-2026-12-15-after.json` + `changes.json` and prints the
audit (tags left, LEGOs over 8 syllables, ZUT clashes). Text only; no Popty, DB or audio.
Kinship seeds 233,284,332,594,234,316,462 are refused by apply.py.
