# tam_for_eng text drafts — check fixes (cs #661)

The drafts' only home was the 24 published batch pages (B1–B23 + rulebook); nothing is in Popty yet.
`seeds-2026-12-14-before.json` = those pages parsed (check job #641). `edits.py` = the hand plan per seed
(family, LEGOs, note). `python3 apply.py` writes `seeds-2026-12-15-after.json` + `changes.json` and prints the
audit (tags left, LEGOs over 8 syllables, ZUT clashes). Text only; no Popty, DB or audio.
Kinship seeds 233,284,332,594,234,316,462 are refused by apply.py.

## Pass 2 (cs #673, 2026-12-15): ZUT clashes cut without tags

`python3 apply2.py` re-runs pass 1, applies `edits2.py` to it and writes `seeds-2026-12-15-pass2-after.json`
and `changes2.json` (66 seeds). `clashes.py` is the detector (one English gloss → more than one Tamil form).
It refuses kinship seeds (233, 234, 284, 316, 332, 462, 594), brackets or slashes, and anything over 8 syllables.
ZUT clashes go from 57 to 12. The 12 left are listed in `ACCEPTED` in `edits2.py`: want-someone-to (B-pattern),
case on a noun, works (gender), and interesting.

## Pass 3 — kinship (cs #684, Kai 15 Dec)
`python3 apply3.py` reads the pass-2 file and writes `seeds-2026-12-15-pass3-after.json` + `changes3.json`:
sister = தங்கச்சி thangachchi (younger sister) in 233/284/332/594 (was அக்கா); brother = அண்ணன் annan (234/316)
and grandfather = அப்பப்பா appappaa (462) unchanged. English stays plain; no seed implies an older sister.
`presentations.json` holds the first-appearance notes for the builder. 519 "baby" = பிள்ளை (same as "child")
is left as is: two known words on one target is harmless (canon K3, Kai 2026-08-06), and 519 is late so K24 does not bite.

## Pass 5 — pass-4 plan applied, text only (cs #927, Kai GO 17 Dec 11:13Z)
`python3 apply3.py && python3 apply4.py && python3 apply5.py` writes `seeds-2026-12-17-pass5-after.json` (the
current drafts) and `changes5.json` (80 applied with a citation each, 4 held with a reason). Pre-check: apply4
re-run on today's pass-3 file reproduced the plan's 84 changes exactly. Held: 510, 517 (D dialect, no source),
620, 34 (fix drops "very"/"other"). G stays N. No Popty course exists for tam_for_eng, so nothing was written there.
