# ops/194-ita-not-able-to — ita_for_eng non riesco a → "I'm not able to" (cs #200, brief #194)

Kai "1. Yes" (3 Dec 00:24Z): block A of #980's read-only check (d/01044645), English (known side) only, no "as in" in intros.

- `source-980.txt` — #980's published page as text; `plan.py <GET /seeds>` → `plan.json` (54 to change, 1 held: S0486L01U07).
- `rows-batch.json` / `rows-dry.json` / `rows-apply-result.json` — text edits, APPLIED 3 Dec 00:32Z, event c3bdbf43-649f-492b-b25f-da54fb53399e
  (undo on Popty: 2026-12-03T00-32-44-292Z-c3bdbf43-….json). Seeds 57/113/140, LEGOs S0057L01 + S0113L01 (with parts), 47 phrases.
- `render.py` → `renders.jsonl` — 45 English lines + 2 intros through tools/audio/render.cjs, 1,885 chars (46 rendered, 1 library), 0 refused.
  Intros bound by the render route (events 703cfc63, 41a81d11).
- `links-batch.json` / `links-dry.json` / `links-apply-result.json` — 52 known-clip links, event 23b9a645-37bc-444b-b605-d65c3df9da55 (undo 2026-12-03T00-51-17-598Z-23b9a645-….json).
- `readback.py` → `readback.json` — 56 applied, 1 held, 0 silent, 0 mismatched.
- Audio pass joined (c63b4205). `table.py` → `table.md` (d/04b7f7d3); `listen.py` → `listen-spec.json` (d/5123bc9e, UNHEARD).
- `gate.cjs` — #973's writer-cap test, copied unchanged.
- First two apply attempts got POPTY_RESTARTING (deploy 28f6946f1 drain); nothing written then.
