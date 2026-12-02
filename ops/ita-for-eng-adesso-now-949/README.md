# ita_for_eng adesso: "right now" -> "now" (cs #953, Kai YES 2 Dec 13:06Z, audit d/db923b9c Q19)

Data-only apply record. English side only; Italian and its clips untouched.

- `rows.json`: the 18 rows to change, from a live script-view read on 2 Dec, with the ZUT check against the whole live course (663 seeds, 14,879 rows read live): no clash for any row.
- Held: `ita_for_eng:S0652L01B02` and `ita_for_eng:S0652L01U02`. Both are in the che cosa job's plan (#920·AN, running: `ops/920-ita-che-cosa/pilot/plan.json` "Q9 (di cosa)"), which changes their Italian.
- Not in scope: `S0626L02B03` "no, I'm not thirsty right now | ... in questo momento" (no adesso).
- `audio-dry-run.jsonl`: 18 known lines, 331 chars planned (7 from the library).
- `renders.jsonl`: clips made (library or rendered).
- `changeset.jsonl` + `.applied.jsonl`: the edit (phrase.update with expect = live text, plus audio.link of the known slot), and its undo file name.
