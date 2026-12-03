# ops/316-ara-untaught-apply — ara_for_eng card 6: untaught Arabic words fixed (cs #316, plan cs #309·AO)

Kai said YES on 3 Dec at 10:40Z. The plan is `plan-309.md`, copied from commit b0dda3a39 (published as d/c919d35c). All of it was applied; no row was held.

## Pre-check (live, through Popty)
`live/S*.json` is the script-view for the 17 seeds. `compare.cjs` checks it against #309's 03:30Z texts (`flags-309.json`) and writes `live-compare.json`: all 21 rows MATCH (texts, LEGO, all 3 clips present). The basket counts match the plan.
`donors.dry.json` and `creads.dry.json` hold the edit door's delete dry runs, used only to read the full rows. `build.cjs` is pure and writes `A/B/C.batch.json` and `needs.json`. Every batch was dry-run (`*.dry.json`). `gate.cjs` (the 3-writer cap and load gate) was open before each apply.

## Applied (Kai-signed admin edit door, agent kai-316-ara-untaught-apply)
| step | what | event |
|---|---|---|
| A | 5 rehomes by phrase.delete + phrase.insert, clips reused: S0025L02U06→S0025L03U06, S0268L01U06→S0268L02U06, S0277L01U06→S0277L02U06, S0521L02U06→S0521L03U06, S0603L01U07→S0603L02U07 | 1b48bf8b |
| C | 15 rewordings (exact plan texts). The changed sides' clips were unlinked in the same op. The new target_text_roman is hand-read in the course's style (the door refuses ROMAN_STALE). S0664L01U05 keeps its English clip. | 3be504cc |
| B | S0228L02 is_new false→true; S0228L01U05→S0228L02U05 (clips reused); new S0228L01U06 "that man has just started here" | e11dd14f |
| renders | `run-renders.sh` → `renders.jsonl`: 48 slots, 43 rendered + 4 library, **1,565 chars**, 1 refused | per-render events |
| intro | S0228L02 presentation "The Arabic for: 'he practises', is:" came from the library as 632afa6c and was bound by the route | 19fc1ae0 |
| links | `links.cjs` → 47 audio.link | 3951583e |
| tiles | recompute-decompositions force on the 16 new-text rows: 13 rewritten, 3 skipped (SKIP_PARENT_UNLOCATABLE: S0211L01U07, S0664L01U05, S0228L01U06) | d0f7118d |

**Refused:** S0228L01U06 known got EXISTS_IN_LANGUAGE. As the brief says, it is linked to the library clip the refusal named: 3124fc17, **Azure en-GB Ryan (eng_for_spa)**, not the course's Tom-006. A Tom-006 take needs a Kai re-record grant.

## Read-back (`readback.txt`, `readback.cjs`)
All 22 row ids sit in their new places with plan texts and clips, and the 6 old ids are gone. S0228L02 is_new=true with B3 U5. Every touched LEGO has **0 silent**. USE counts: S0025L02 5, S0268L01 5, S0277L01 5, S0521L02 5, S0603L01 6, S0228L01 5. S0211L01 and S0410L01 stay at U4 (already below floor before this job; reworded, not deleted).
Listening page (UNHEARD, 47 clips): see `listen-page.url`.

## Gaps
- S0211L01U07, S0664L01U05 and S0228L01U06 have tiles the recompute door could not place (their LEGO text is not found in the sentence: S0211L01 «أخبرونا أنهم» is unvowelled, and S0664L01 is a question form). The first two keep their old tiles.
- The romanisations are best-effort, hand-read; no reader checked them.

## Undo (newest first)
`node tools/agent-admin/call.cjs --key kai --agent kai-316-ara-untaught-apply POST /api/admin/course-edit/ara_for_eng/edit-batch '{"undo_file":"<file>","apply":true}'`
using the `undo_file` in `applied/*.applied.json`, in this order: decomp d0f7118d, links 3951583e, B e11dd14f, C 3be504cc, A 1b48bf8b. The intro bind 19fc1ae0 is undone by audio.link presentation null on S0228L02. Clips are never deleted.
