# ops/313-spa-eng-same-seed-moves — spa_for_eng: move same-seed rows under the new LEGOs (cs #313, follow-up to cs #305·AO)

Kai said YES to card 2 on 3 Dec. Then #305·AO activated S0076L04 (ya), S0111L03 (algo nuevo) and S0138L03 (con nosotros). Twelve rows
in the same seeds still sat under an EARLIER LEGO, so learners met ya / nuevo / nosotros one LEGO before it was taught.
This job moves those rows under the new LEGO. Texts and clips are unchanged: **0 characters, no render calls.**

## Result: 11 of 12 moved, 1 held
| was | now |
|---|---|
| S0076L03U01, U04, U08 | S0076L04U05, U06, U07 |
| S0111L02U05 | S0111L03U06 |
| S0138L02B04 | S0138L03B03 (still a BUILD row) |
| S0138L01U09 | S0138L03U04 |
| S0138L02U01, U02, U03, U05, U08 | S0138L03U05 … U09 |

**HELD: S0076L03B04 "I have already learned | Ya he aprendido".** It is word for word the same as S0076L04B03, which #305·AO built
from this row's clips. Moving it would put an exact duplicate in S0076L04's basket. The 0-character fix is to delete it,
and this commission forbids deletes, so that is Kai's call.

## How
- Pre-check (live, Popty script-view and an edit-door dry run): all 12 rows exist, carry their word and match #305·AO's
  `clip-index.json` texts exactly, and all have their three clips. Every other word is taught by construction, because the destination is later in
  the same seed.
- Popty's edit door has no "move" op, and a row's seed and LEGO index cannot be updated. Each move is therefore `phrase.delete` (expect = the
  recorded texts + lego_index), followed by a `phrase.insert` of the same full row (texts, role, audio ids, metadata + `moved_from`,
  decomposition, frame mask) under the new id. The two ops run in one transaction per seed. The full rows came from the door's own delete
  dry run (`donors.dry.json`, undo_ops).
- `moves.json` is the plan and `build.cjs` the pure builder (it makes no network or DB calls), which writes `moves-S*.batch.json`. The dry runs are in `moves-S*.dry.json`.
  `gate.cjs` (copied from ops/966-ita-cant) enforces the 3-writer cap and load gate. It was open before each apply.
- Donor floors (B+U, floor 5) after the moves: S0076L03 10, S0111L02 11, S0138L01 11, S0138L02 5.

## Events (Kai-signed admin edit door, agent kai-313-spa-eng-same-seed-moves)
S0076 e6eac23c · S0111 888481bc · S0138 a3fe5559 (`applied/*.applied.json`).
Read-back (`readback.txt`): S0076L04 10 rows, S0111L03 9, S0138L03 12, and 0 silent in all 11 LEGOs of the three seeds. Apart from the held
B04, no ya / nuevo / nosotros row sits under an earlier LEGO.

## Undo
Replay newest first: `POST :3470/api/admin/course-edit/spa_for_eng/edit-batch {"undo_file":"<name>","apply":true}`
(`tools/agent-admin/call.cjs --key kai`). The undo files are in `applied/*.applied.json` → `undo_file`. Order: a3fe5559, then 888481bc, then e6eac23c.
