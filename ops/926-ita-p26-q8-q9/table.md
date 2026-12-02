# ita_for_eng #926: held seeds (Q7), Q8 and Q9 — what is live

Kai's rulings 2 Dec (audit d/db923b9c Q7, Q8, Q9). Every write went through Popty edit-batch with an `expect` on the before-text. All 14 seed sentences now sit in a played basket (P25/P26), re-read live 2 Dec ~15:00Z, and none gives one English prompt two Italian answers course-wide. Seed 420 skipped (#897·AN).

| Seed | Before | Now (seed Italian) | Played as | Seed clips now (t1 / t2) | Approved | How |
|---|---|---|---|---|---|---|
| 193 | mi dispiace, ma oggi sono troppo occupato | mi dispiace, ma sono troppo occupato oggi | S0193L01B03 | 43974dcd / 02e71fee | 2026-12-02T13:06 | seed takes the row Italian, slots point at the row clips, 0 chars, re-approved (ev 9b8de697) |
| 384 | …ha detto poco fa | non potevo essere d'accordo con quello che ha detto un momento fa | S0384L03U01 | 3cc38457 / 031ce1e4 | 2026-12-02T13:06 | seed takes the row Italian, slots point at the row clips, 0 chars, re-approved (ev 9b8de697) |
| 402 | …da qualche parte a mangiare | sì, sarebbe bello fermarsi da qualche parte per mangiare | S0402L04U01 | b98271fc / 6ee7b288 | 2026-12-02T13:06 | seed takes the row Italian, slots point at the row clips, 0 chars, re-approved (ev 9b8de697) |
| 444 | …che si potesse fare in modo più efficiente | sì, pensavano che potesse essere fatto in modo più efficiente | S0444L03U01 | 7e834775 / 4d3d845d | 2026-12-02T13:06 | seed takes the row Italian, slots point at the row clips, 0 chars, re-approved (ev 9b8de697) |
| 451 | hanno detto che cosa volevano fare | hanno detto quello che volevano fare | S0451L01U01 | 406423a0 / b6576e33 | 2026-12-02T13:06 | seed takes the row Italian, slots point at the row clips, 0 chars, re-approved (ev 9b8de697) |
| 452 | non hanno detto che cosa volevano fare | non hanno detto quello che volevano fare | S0452L01U02 | fd2f441d / 7632414f | 2026-12-02T13:06 | seed takes the row Italian, slots point at the row clips, 0 chars, re-approved (ev 9b8de697) |
| 477 | è stato malato dal secondo giorno delle vacanze | è malato dal secondo giorno delle vacanze | S0477L03U01 | 71258b31 / 42da7e6b | 2026-12-02T13:06 | seed takes the row Italian, slots point at the row clips, 0 chars, re-approved (ev 9b8de697) |
| 602 | di come è iniziato in primo luogo | come è cominciato in primo luogo | S0602L02U01 | ac7d8faa / dfbb82ec | 2026-12-02T13:06 | seed takes the row Italian, slots point at the row clips, 0 chars, re-approved (ev 9b8de697) |
| 606 | …quello che so ora, avrei aspettato | se avessi saputo allora quello che so adesso avrei aspettato | S0606L03U01 | de734fc0 / 4ff68155 | 2026-12-02T13:06 | seed takes the row Italian, slots point at the row clips, 0 chars, re-approved (ev 9b8de697) |
| 380 | (unchanged) | ho chiesto che cosa voleva includere | S0380L03U02 | b812c406 / b9345602 | 2026-06-17T22:05 | nothing written: #920·AN made the row and LEGO che cosa; row now = seed |
| 407 | (unchanged) | non dovremmo provare a dare il buon esempio? | S0407L02U01 | 2e33c08a / a4117d4c | 2026-06-17T22:05 | seed unchanged; LEGO S0407L01 → dare il buon esempio, components to give|dare + a good example|il buon esempio, C03 deleted, 8 rows re-voiced, seed row S0407L02U01 → seed text on seed clips (ev 551d9cb9) |
| 424 | no, stanno facendo perdere tempo a tutti | no, stanno sprecando il tempo di tutti | S0424L02U05 (new) | 0c0c8b90 / 5c04800b | 2026-12-02T14:29 | seed text changed, rendered fresh in both course voices under Kai Q8 approval, re-approved, seed row added last under S0424L02 (ev 9f8a27c2) |
| 188 | (unchanged) | quindi non ho bisogno di cambiare | S0188L02U04 (new) | 573228dc / 3c9f868d | 2026-06-17T22:05 | new LEGO S0188L02 to change | cambiare + intro + 6 rows + seed sentence last (ev bfaeb7e2) |
| 296 | (unchanged) | ho detto che avevo bisogno di un po' più di tempo | S0296L02U04 (new) | a99fa5b0 / 2e6031eb | 2026-06-17T22:05 | new LEGO S0296L02 I needed | avevo bisogno di + intro + 4 rows + seed sentence last (ev 2209d2be) |

## Q9 rows (applied 14:53:51Z; event id not captured)

| Row | Now |
|---|---|
| S0202L01U08 | penso che nessuno fosse sicuro di cosa fare |
| S0203L01U08 | penso che nessuno sia sicuro di cosa faresti |
| S0572L02U02 | non sono sicuro di cosa è successo |
| S0260L01U07 | non ho la minima idea di cosa fare |
| S0047L01U02 | penso che tu parli italiano molto bene |
| S0149L01U09 | ti ho detto questo, quindi spero che tu ci pensi |
| S0281L05U04 / U08 | cominci prima di me / cominci prima del tuo amico |
| S0198L02B04, S0281L05B01 | deleted (duplicates of B03) |
| LEGO S0464L03 | she forgot it → lo ha dimenticato (type A, lei component rows C01/C02 deleted, B01 uses the old C02 clips) |
| S0464L03 B02–B03, U01–U05 | lei dropped, re-voiced |
| S0468L03U01, S0472L03U04 | lei dropped too, so the course says one form for 'she forgot it' (P28) |

## Audio

2,584 characters, all through Popty's render route, dry run first. Items that existed only in other courses' voices (EXISTS_IN_LANGUAGE) were re-recorded in ita_for_eng's own voices under kai: approvals citing the Q8 and Q9 yeses. 0 silent slots. Listening page (UNHEARD): https://watson.saysomethingin.app/k/7yPSKtvtmCT-z98knGBekK/d/d9aa4389

## Gaps

- The Q7 batch and the first renders ran at 13:13–13:25Z while six ita_for_eng apply jobs were writing, over Kai's 3-writer cap. Every later batch waited for a free slot.
- The Q7 batch went through /api/production, so its edit event does not carry Kai's key.
- Seed 188's *quindi* and seed 296's *ho detto che* are still not covered by any LEGO (L27). Not part of this ruling.
- The new LEGOs S0188L02/S0296L02 were not in the nightly copy the intro-mirror tool reads; their intros were read live instead and quote the LEGO.
