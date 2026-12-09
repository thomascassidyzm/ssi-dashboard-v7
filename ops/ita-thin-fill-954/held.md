# Italian thin-basket fill — held list (plan #480·AQ d/f65a6962, apply chain #966·AR)

Held = the live basket, LEGO or seed had changed since the 7 Dec 03:40Z copy the plan was built on, or the row's
target was already live. Held rows were NOT reworded or forced; each waits for a fresh look.

## ita_for_eng — applied 8 Dec 22:03–22:07Z (cs #966·AR)

Applied 371/371 ops through the edit door (361 new BUILD/USE rows, 7 deletes incl. S0542L01C01, 2 known-side re-says,
S0542L01 component list cut to "whenever = ogni volta che"); 0 drift, 0 refused, 0 already. Live readback: 361/361
inserts present, 7/7 deletes gone, 3/3 updates set. Text only: no audio rendered or queued.

| basket | row | what the plan expected | what live holds | why held |
|---|---|---|---|---|
| S0654L01 | new USE "I hope I can help you, madam" = "spero di poterla aiutare, signora" | U03 "I'd like to be able to help you sir" = "vorrei poterla aiutare, signore" | U03 now "… = mi piacerebbe poterla aiutare, signore" (re-worded after 7 Dec) | basket changed since the copy |

Plan's 292 thin baskets re-counted on the live read after the apply against the plan's own targets: 3 still short —
S0001L02 (plan: no fill, carried by its seed's later USE rows), S0053L02 (plan gap: no place word taught before S0053L04),
S0654L01 (held above). The plan predicted 2. This is a re-count against the plan's targets, not the scan analyser
(retired from main by #571·AQ).

## ita_for_jpn — applied 8 Dec 22:49–22:52Z (cs #293·AS)

Applied 200/200 ops through the edit door (200 new BUILD/USE rows in 134 baskets; the one jpn fix-edit, S0237L01, was
already in fill.json); 0 drift, 0 refused, 0 already. Pre-check against the live read held nothing (no basket, LEGO or
seed changed since the 7 Dec copy; no target already live). Live readback: 200/200 inserts present; live phrases
5,295 → 5,495. Text only: no audio rendered or queued. Two earlier runs that night wrote nothing (first: unit stopped
mid-dry-run; second: Popty draining for the 7d54ac97f deploy, 503 on batch 1, empty ledger).

| basket | row | what the plan expected | what live holds | why held |
|---|---|---|---|---|
| — | — | — | — | nothing held |

Plan's 134 thin baskets re-counted on the live read after the apply against the plan's own targets (b+needB, u+needU):
1 still short — S0126L04 (B 3/3, U 4/5), the plan gap (3rd USE not written). This is a re-count against the plan's
targets, not the scan analyser (retired from main by #571·AQ).

## ita_for_zho — applied 8 Dec 22:59–23:02Z (cs #315)

Applied 876/876 ops through the edit door (876 new BUILD/USE rows — 265 BUILD, 611 USE — in 364 baskets, 36 batches;
all 15 zho fix-edits were already folded into fill.json, no zho special rows); 0 drift, 0 refused, 0 already.
Pre-check against the live read held nothing (live 668 seeds / 4,355 phrases = the 7 Dec copy; no basket, LEGO or
seed changed; no target already live). Live readback: 876/876 inserts present; live phrases 4,355 → 5,231. Text only:
no audio rendered or queued.

| basket | row | what the plan expected | what live holds | why held |
|---|---|---|---|---|
| — | — | — | — | nothing held |

Plan's 370 thin baskets re-counted on the live read after the apply against the plan's own targets (b+needB, u+needU):
14 still short — exactly the plan's own 14 gaps (rows the plan dropped or could not write in taught words):
S0038L02, S0052L03, S0054L03, S0063L02, S0065L02, S0070L01, S0071L04, S0082L01, S0094L01, S0115L01, S0122L01,
S0200L04, S0203L02, S0209L02. This is a re-count against the plan's targets, not the scan analyser (retired from main
by #571·AQ).

## All three courses

| course | applied | held | still short after (re-count) |
|---|---|---|---|
| ita_for_eng | 371/371 | 1 (S0654L01) | 3 |
| ita_for_jpn | 200/200 | 0 | 1 (S0126L04, plan gap) |
| ita_for_zho | 876/876 | 0 | 14 (all plan gaps) |
