# ops/911-going-to-will — ita_for_eng English "going to" over an Italian future → "will" (cs #911, Kai YES 2 Dec)

`decisions.cjs` classifies every live row whose English says "going to": change (Italian future), keep (stare per,
#849), keep (K33: was going to over sarebbe), keep (motion: andare), hold (present tense, ha intenzione di, volevo…).
`tools/g2w.cjs plan|render [--dry]|batch [--apply]|readback|listen` — Popty HTTP routes and tools/audio/render.cjs only.
Regenerates: `plan.json` (live), `readback.json`, `listen.json`. Keep: `renders.jsonl` (the clips), `applied/*.json`
(request + response incl. the undo: POST :3470/api/production/ita_for_eng/edit-batch with the undo ops, "apply": true).
