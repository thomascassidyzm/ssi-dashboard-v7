# ops/318-deu-card7-baskets — deu_for_eng card 7: fix 8 baskets + bring every kept basket to ≥50% full-LEGO rows (cs #318)

Kai said YES to card 7 (the German part of the #310·AO plan, d/1e29786c) at 10:41Z on 3 Dec. Then at 10:47Z and 10:48Z he set the bar for
every kept basket: at least 50% of its played rows must say the whole LEGO. That is reached by adding rows and by deleting the weakest
drills (one-word swaps, near-twins, they/she drift in the formal-Sie baskets), never going below the 5-row floor. Kai also raised the cap to
about 10,000 characters.

## Result (read-back `readback.txt`, through Popty)
- **21 rows rewritten** (Part A: diese Person ×9, rufe dich … zurück ×4, dieses Handtuch ×4, glücklich gewesen ×2, weil wir … gebraucht haben, dass ich dir helfe).
- **111 rows deleted**: 7 from Part A, 98 weak drills from Part C, and 6 more from Part E to reach 50% after some adds were held.
- **79 full-LEGO rows added** (Parts B, C and D).
- **All 28 touched baskets are now at ≥50% full-LEGO rows and ≥5 played rows.** None of this job's rows is silent. The silent slots that remain were
  silent before this job: #304·AO's S0171L02U11 and S0263L01B01/B02, #306·AO's S0110L02U10, and the target clips of S0643L01U01 and S0659L01U01.
- **Renders: 9,992 chars** through POST /api/audio/render, in the course voices (Tom-006 / Viktoria / Nico). 686 of those chars are German
  clips for rows that were then held because their English clip was refused; those clips are not linked to any row.
- Listening page: https://watson.saysomethingin.app/k/Vw5qoFRjdb0uzGutQdqwdo/d/33ce6f40 — 298 clips, **UNHEARD**.

## Held (not written; the old row stays where there was one)
- **EXISTS_IN_LANGUAGE on the English clip.** The line exists only in other courses' voices, never in Tom-006. Each refusal was taken as the answer and not retried:
  S0605L01U01 (the rewrite; the old "sie will Hilfe" row was then deleted in E), S0110L02U11, U12, S0117L03U10, U11, S0171L02U15, U16,
  S0103L01U08, U09, S0374L01U09, S0521L05U11, S0569L04U10, S0603L03U10, S0605L01U10, S0659L01U09.
  Re-recording them in Tom-006 needs Kai's re-record grant.
- **Job cap ~10,000:** S0374L01U11, S0521L05U12, S0569L04U13. The baskets reached 50% through the Part E deletes instead.
- S0388L02B02 "ich kenne diese Person": its German was refused EXISTS_IN_LANGUAGE, so it was linked to this course's OWN existing Ara/Leo
  clips (`linked-existing.json`, 0 chars) rather than held on its old wrong bare "diese".
- Not touched: #306·AO rows (S0110L02U10, all of S0313L01, S0463L01) and #304·AO rows (S0171L02U11, S0263L01B01/B02). S0504L01 (darüber)
  is a detector false positive, so nothing was added there.

## Plan text changed from #310·AO (twins)
- S0388L02B01: "that person / diese Person" is an exact twin of the LEGO debut, so it became "yes, that person / ja, diese Person".
- S0524L01B02: "ich rufe dich zurück" is an exact twin of S0524L05B01, so it became "I'll call you back soon / ich rufe dich bald zurück".

## Events (Kai-signed admin edit door, agent kai-318-deu-card7). Each row's text and its three audio.link ops ran in one transaction.
A cb0d684c · B 1255a38e · C/D 8f26ce30, a3e74662, be463667 · E 0deb700f · B-rest/C/D-rest d65864d7.
Undo files are in `~/ssi-evidence/ssi-dashboard-v7/ops/course-edit-undo/deu_for_eng/` (named `<ts>-<event>.json`). To undo, replay them newest first:
`node tools/agent-admin/call.cjs --key kai --agent kai-318-deu-card7 POST /api/admin/course-edit/deu_for_eng/edit-batch '{"undo_file":"<name>","apply":true}'`.
The response for the 8f26ce30 apply was cut off in transit, so `applied/` has no file for it. Its undo file is
`2026-12-03T11-33-51-353Z-8f26ce30-79fa-444c-955f-822dfbe50348.json`.

## Files
`plan.json` (every op, parts A–E) · `check.py` (pure checker for taught words, ZUT and twins; `check.txt`) · `show.py` / `live-before.txt` · `apply.cjs`
(precheck / render / batch / dry / apply / readback) · `gate.cjs` (3-writer cap + load gate) · `renders.jsonl`, `clips.json`, `renders-*-refused.json`
· `batch/`, `dry/`, `applied/` · `listen.cjs`, `listen-spec.json`. No tests were run (tests are off estate-wide).
