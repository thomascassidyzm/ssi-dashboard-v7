# ops/305-spa-eng-missing-legos — spa_for_eng card 2: L27 missing LEGOs at seeds 76/111/123/138 (cs #305·AO)

Kai YES 3 Dec 10:04Z to card 2 of the cs #301·AO decision cards (d/4555de7f): teach mucho / ya / nuevo / buena / nosotros
at the seed whose own sentence carries them (canon L27), no edits to later rows.

## What the live course actually held (pre-check, 3 Dec ~10:10Z)
Four of the five LEGOs already existed as the seeds' own **draft, not-new, phraseless** LEGO slots (invisible to
script-view, the seed-baskets route and the nightly scanner; #509 on 22 Oct listed three of them as the never-played
"earlier twin" of S0245L02 / S0145L01 / S0227L02). So they were **activated in place** (is_new true, status released,
basket + intro), not inserted. Inserting was impossible anyway (EXISTS).

| LEGO | was | now | how | why this index |
|---|---|---|---|---|
| S0076L02 | how much \| lo mucho que, draft, not-new, comps it/lo+much/mucho+that/que | how much \| lo mucho que, NEW, comps how much\|lo mucho que (S0245L02 shape) | activate; kept its intro 871a8547 (S0245L02's hand-authored line) | L02 < L03 "he aprendido": L03's mucho rows become legal |
| S0076L04 | already \| ya, draft, not-new, no intro | NEW, intro 60c0d597 (S0145L01's) | activate | ya = ALREADY (seed: "he aprendido ya"); L04 follows the seed order |
| S0111L03 | something new \| algo nuevo, draft, not-new, no intro | NEW, intro 54f654ce (S0227L02's) | activate | L03 < L04 "cuando aprendemos" |
| S0123L01 | good \| buena, draft, not-new, own clips + intro a4a6c662 | a good idea \| una buena idea, NEW, M a good\|una buena + idea\|idea, S0189L01's clips + intro b22b5048 | re-texture (never played; old clips unlinked, not deleted) | L01 < L02 "idea": all ten L02 buena rows become legal |
| S0138L03 | — | with us \| con nosotros, NEW, M with\|con + us\|nosotros; LEGO clips = S0271L01C02's; intro rendered | insert | L01/L02 taken; seed order |

GROW was rejected at every seed: each neighbouring LEGO's basket has rows without the missing words, so O12 would
have forced edits Kai's scope excludes. Pairs are identical to the later LEGOs (S0245L02, S0145L01, S0227L02,
S0189L01; S0271L01's component), so ZUT is unchanged; those later LEGOs stay new (P25: never flipped) — they are now
second debuts of a taught pair, listed for Kai, not changed.

Baskets: 33 rows (6–8 per LEGO), every word taught by that (seed, LEGO index) — checked against the 3 Dec QA-copy dump
in running order. 19 rows reuse an existing row's exact text and clips (linked, 0 chars); 14 rows + 1 intro rendered.

## Files
- `plan.json` — the decision per LEGO (texts, rows, why). `clip-index.json` — exact-text → clip ids read from Popty script-view.
- `build.cjs` — pure: `needs` → `needs.json`; `rows` → `rows-<LEGO>.batch.json` (LEGO op + rows + links to EXISTING clips);
  `links <renders.json>` → `links.batch.json` (fresh clips only, after the rows existed).
- `rows-*.dry.json` dry runs; `applied/` the applied responses (event ids, undo files); `renders.jsonl` every render answer.

## Events
Rows (Kai-signed admin edit door, agent kai-305-spa-eng-missing-legos): S0076L02 46fce432, S0076L04 538dc71e,
S0111L03 f8ab0d2e, S0123L01 f32160d0, S0138L03 66329100. Fresh-clip links: 66954039 (12 slots; the render route had
already linked the other 22). Renders: 34 answers, 31 rendered + 3 library, **1,102 chars**, 0 refused (`renders.jsonl`).
Readback (`readback.txt`): 5 LEGOs new, 33 rows, 0 silent, every intro linked.

## Untaught-before count (mucho/buena/nosotros/nuevo/ya, nightly scanner unchanged, QA copy 3 Dec 03:30Z)
Before: **253 rows** (262 word hits: mucho 120, buena 52, nosotros 43, nuevo 28, ya 19). Predicted after, by re-reading
those hits with the five LEGOs in running order: **12 rows** (the same-seed rows below). Measured after = the 4 Dec
night copy, not yet built.

## Listening page (UNHEARD)
https://watson.saysomethingin.app/k/zlsLG8X4DPaO4p8oJT2Vnp/d/34100440 — the 31 fresh clips (`listen-spec.json`).

## Undo
Replay Popty's undo file per event, newest first:
`POST :3470/api/admin/course-edit/spa_for_eng/edit-batch {"undo_file":"<name>","apply":true}` (signed, --key kai).
Undo files: `applied/*.applied.json` → `undo_file`. Clips are never deleted.

NOTE: `run-renders.sh` is the loop that ran; the first attempt (inline in systemd-run) failed on every call before reaching
Popty (systemd expanded ${args[@]}), spending nothing.

## Left as found (reported, not edited)
Rows inside the same seed that sit under an EARLIER LEGO than the new one stay one LEGO early: S0076L03 B04/U01/U04/U08
(ya), S0111L02U05 (nuevo), S0138L01U09 + S0138L02 B04/U01/U02/U03/U05/U08 (nosotros). Fix would be moving them under
the new LEGO (0 chars) — Kai's call.
