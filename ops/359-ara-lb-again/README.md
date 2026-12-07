# cs #359·AQ / #390·AQ — ara_lb_for_eng again/تاني (Kai YES 7 Dec 11:30Z, plan d/0a5cf499)

Tools, all through Popty's doors (edit-batch door + the one audio route; no DB code):

- `build.cjs` → `plan.json`, `batches/*.json`; `gate.cjs` load/writer gate; `edit.sh <batch> dry|apply` → `results/`.
- `readback.py <seeds dump> [out]` — checks planned text on every updated row, null slots on them + LEGO S0490L04, course-wide silent slots; writes `needs.json`.
- `render.cjs <needs-file|intro> [--dry-run]` — one route, library first, 6,700-char budget stop (`CHARS_USED` env), waits out a Popty drain without calling the route.
- `links.py` — from `renders-real*.jsonl` builds `batches/12-links-N.json` (audio.link), EXISTS_IN_LANGUAGE known slots linked to the existing eng clip; `links-held.json` = budget-stopped slots.

Outcome (7 Dec): 212 updated / 356 deleted / 3 rehomed / 103 kept / 0 held text. Batch 11 event b9b93f71; links events
c6410f65 8e8f9f38 c0da7406 6c4420d2 11113dc9. Cartesia chars 6,697 + intro 12 (spliced from Charlotte pieces —
the intro text must be the bare `The Arabic for: 'again', is:`; a `<break>` tag stops the splice parse and the route refuses it).
Final readback (`readback-final.json`): 212/212 text, 0 deleted rows live, 46 silent slots = exactly `links-held.json`
(679 chars, over budget, Kai Y/N). The other 64 course-silent slots pre-date this job and sit outside its rows.
- Listen (UNHEARD, cs #423): `listen_spec.py` → `listen-spec.json` → clip-page; 474 clips (434 rendered, 26 library, 13 existing eng EXISTS_IN_LANGUAGE, 1 spliced intro), url in `listen-page.url`.
