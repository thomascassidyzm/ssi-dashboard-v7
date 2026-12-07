# kor_for_eng — stray 교회가 + 선생님을 plan, cs #327 · 7 Dec 2026

**PLAN ONLY — nothing applied.** Read from the QA copy `ssi_copy_20261207t033000z, built 2026-12-07T03:40:16Z` with the committed reader `ops/paid-cleanup-scan-447/copy-read.cjs` (662 seeds). Every char figure is an **upper bound, library not checked**.

**Course total: 84 rows planned, 78 changed, 1,977 chars upper bound** (K1–K6). The 62 stray-교회가 rows are exactly the scan's 62. K7 is a separate yes/no on a bigger problem the rows uncovered. It is not planned row by row.

## Your Y/N, one line per family

- **K1 Stray 교회가: strip it, keep the rest**: 6 rows (6 fix), 179 chars. I recommend **Y**.
- **K2 Stray 교회가: reword from the seed sentence or taught LEGOs**: 42 rows (42 reword), 1,264 chars. I recommend **Y**.
- **K3 Stray 교회가: delete the row**: 14 rows (14 delete), 0 chars. I recommend **Y**.
- **K4 선생님을 used as the subject: use the bare vocative 선생님 (or reword/delete)**: 13 rows (6 fix, 6 reword, 1 delete), 426 chars. I recommend **Y**.
- **K5 선생님을 as object but the row is garbled otherwise (seed 654)**: 3 rows (2 reword, 1 delete), 108 chars. I recommend **Y**.
- **K6 선생님을 as object of 도와드릴 — correct, keep**: 6 rows (6 keep), 0 chars. I recommend **Y**.
- **K7 Rebuild the BUILD/USE baskets of seeds 557–667 (R0.14)**: not planned row by row, so no char figure yet. I recommend **Y, as a separate rebuild job after K1–K6.** The 교회가 rows are only the visible part of a generator template fault (see below).

## Why, per family (canon cited)

**K1 Strip 교회가, keep the rest.** 교회가 ("the church", subject) was taught at S0553L02. The generator then copied it as a filler subject into the second or third BUILD of many LEGO baskets from seed 568 on, and the English never mentions a church. This breaks ZUT (the known prompt does not give the target) and P3 (the BUILD should show the LEGO plugging in, not a random noun). In these rows the rest of the row is a sensible piece that is new to its basket, so I drop the word and fix the English to match what is left. Both sides are counted.

**K2 Reword.** Dropping 교회가 here would leave a copy of B01 or another row, or a fragment whose English is still false. So I reword, following the seed sentence first (Kai: the LEGO follows the seed sentence). Otherwise I use LEGOs taught earlier, cited per row (P1/K14: only taught forms). Several rows also used 알아요 ("know") or 봤어요 ("saw") on their own. Neither is a taught tile (they occur only inside larger LEGOs), so I left them out.

**K3 Delete.** No taught form gives a true row that is not already in the basket (R0.3: delete is legitimate when reported). Where a basket drops below the 3-BUILD floor (P5), I accept the gap and do not move USE rows into BUILD (P18). The per-row reason says so.

**K4 선생님을 as the subject.** 선생님 is taught only as the bare vocative "sir" (S0643L01; used that way by seeds 643, 644, 646, 649, 652 and 654), plus 선생님과 같이 and 선생님으로. 선생님이/선생님께서 (subject) and 아세요 ("knows", honorific) are untaught, so they are unavailable (P1/K14). The fix copies the seeds' own pattern: drop 을, address sir directly, and use a taught honorific verb (원하세요 S0643, 하고 계세요 S0646, 괜찮으세요 S0667). Where no taught form says it ("sir knows everyone", "sir speaks to everyone"), I reword to a taught sentence or delete.

**K5 선생님을 as object, but the row is garbled.** At seed 654, 선생님을 도와드릴 수 ("can help sir") is correct Korean. However, three USE rows close with 알아요/있어요/말하세요 under the English "wonders" or "told sir", and those forms do not mean that (ZUT). The taught 모르겠어요 (S0062L01) gives the seed's own "I'm not sure if…".

**K6 선생님을 as object, correct.** These rows were checked and are kept: the particle is right. Their English says "she" where the Korean has no subject. That is ordinary Korean pro-drop, and I left it alone.

**K7 Rebuild seeds 557–667 baskets (finding, not row-planned).** The 62 rows come from one template: B02 = 그녀가 + LEGO and B03 = 교회가 + LEGO, with English invented to fit. Removing 교회가 does not fix the stretch.

- 그녀가 is not a taught tile (it appears only inside the whole-seed LEGO S0289L01). Yet **31 BUILD/USE rows in seeds 557–667 begin with it** (P1).
- The sibling USE rows in the same baskets are garbled the same way. Examples: "she took the children" 아이들을 갔어요; "she knows the holidays" 휴가는 알아요; "she knows it belongs to Jane" 제인의 알아요. Many more end in a bare 있어요/알아요 under "she/together/still/now" prefixes.
- Two baskets are built against the wrong LEGO, so no row can contain the whole LEGO (P17): S0658L02 (LEGO 여러분 원해요?, but the basket is built on 원하세요) and S0667L01 (LEGO 여러분 다 괜찮아요?, but the basket is built on 여러분). The same applies to S0663L01.
- Out of scope but seen: S0559L03U03 "have you found the church?" 교회가 찾았어요? (wrong particle; should be 교회를) and S0644L04B02 "the church asked could you?" 교회가 주시겠어요? (garbled). Neither is in the 62, because "church" appears in their English.

R0.14 says rebuilding a stretch of seeds is a legitimate fix, and P16 needs the USE rows to satisfy ZUT for the whole course. I recommend applying K1–K6 now (they are safe and self-contained), then running a separate rebuild job that re-reads every BUILD/USE row of seeds 557–667 by hand (R0.5). **This plan has not classified those sibling rows one by one.** That is the honest gap.

Canon: ZUT one known prompt → one target form · P1 no untaught words · K14 untaught form unavailable · P3 BUILD shows the LEGO plugging in · P5 BUILD floor 3 · P7 fragments allowed in BUILD · P16 USE satisfies ZUT · P17 whole LEGO in every phrase · P18 never move USE to BUILD, accept the gap · R0.1 whole course consistent · R0.3 reword/delete reported for approval · R0.5 every row read by hand · R0.13 every strip read back · R0.14 rebuild a stretch. Rulings applied: earliest seed first; the LEGO follows the seed sentence; no native-speaker holds (my best wording, reason given).

Counting rule: a row is in the 교회가 families if its target contains 교회가 and its English has no "church". That gives 62 rows, all BUILD, in seeds 568–667. A row is in K4–K6 if its target contains 선생님을 and it is not already one of the 62. Six of the 62 also carry 선생님을 (S0654L02B03, S0657L03B03, S0660L02B03, S0663L01B03, S0666L01B02, S0667L01B03), and the reword above fixes both faults. Duplicate check: no planned row repeats another live row in its basket. This was checked against the copy; the one exception is S0660L03B01 = its LEGO debut, which is the normal B01 pattern.

## Per-row table

`copy text` = the text in the QA copy (ssi_copy_20261207t033000z, built 2026-12-07T03:40:16Z). The apply job HOLDS any row whose live text differs. chars = new target + new known (if changed). KEEP and DELETE count 0.

### K1 Stray 교회가: strip it, keep the rest (6 rows, 179 chars)

| row | seed | type | copy known | copy target | action | new known | new target | chars | why |
|---|---|---|---|---|---|---|---|---|---|
| S0597L06B03 | 597 | build | he must have heard about it I think | 교회가 들었을 거라고 생각해요 | FIX | I think he must have heard about it | 그가 그것에 대해 들었을 거라고 생각해요 | 57 | strip 교회가; L01, L02, L05, L06 of the seed itself — matches the English (ZUT, P17) |
| S0646L02B03 | 646 | build | she wants something | 교회가 뭔가를 원하세요 | FIX | do you want something? | 뭔가를 원하세요? | 31 | strip 교회가; 원하세요 S0643L02 taught; English fixed (ZUT) |
| S0654L04B03 | 654 | build | she's not sure about it | 교회가 있을지 모르겠어요 | FIX | I'm not sure if I can | 있을지 모르겠어요 | 30 | strip 교회가; L03 + L04 (P7 fragment OK in BUILD) |
| S0657L03B02 | 657 | build | how does she feel now? | 교회가 기분이 어때요? | FIX | how do you feel? | 기분이 어때요? | 24 | strip 교회가; = S0040L02, taught; English fixed (no "she"/"now" in the Korean) |
| S0658L02B02 | 658 | build | does everyone want it? | 교회가 여러분 원하세요? | FIX | do you all want it? | 여러분 원하세요? | 28 | strip 교회가; basket is built on 원하세요 (B01) though the LEGO says 원해요 — flagged in K7 |
| S0660L03B01 | 660 | build | she can | 교회가 있어요 | FIX | can do | 있어요 | 9 | B01 must be the LEGO itself (P3); strip 교회가, English back to the LEGO's |

### K2 Stray 교회가: reword from the seed sentence or taught LEGOs (42 rows, 1,264 chars)

| row | seed | type | copy known | copy target | action | new known | new target | chars | why |
|---|---|---|---|---|---|---|---|---|---|
| S0568L01B03 | 568 | build | it'll happen next time | 교회가 다음에 | REWORD | I'll do it next time | 다음에 할 거예요 | 29 | stripped = B01 dup; 할 거예요 S0005L01 taught (P1, P3) |
| S0573L01B03 | 573 | build | for the holiday | 교회가 휴가를 | REWORD | I'm looking forward to the holiday | 휴가를 기대해요 | 42 | stripped = B01 dup; 기대해요 S0568L02 taught; object 를 fits (P3) |
| S0574L01B03 | 574 | build | holidays are good | 교회가 휴가는 | REWORD | the holidays are good | 휴가는 좋아요 | 28 | stripped = B01 dup; 좋아요 S0026L01 taught (P3) |
| S0580L01B03 | 580 | build | the children go | 교회가 아이들을 | REWORD | I found the children | 아이들을 찾았어요 | 29 | stripped = B01 dup; 찾았어요 S0559L03 taught (P3) |
| S0584L01B03 | 584 | build | every morning here | 교회가 매일 아침 | REWORD | I'm tired every morning | 매일 아침 피곤해요 | 33 | stripped = B01 dup; 피곤해요 S0039L03 taught (P3) |
| S0587L01B02 | 587 | build | she insisted | 교회가 그녀는 | REWORD | she is tired | 그녀는 피곤해요 | 20 | insisted (고집했었어요) is L06, later (P1); 피곤해요 S0039L03 taught |
| S0588L01B02 | 588 | build | so she went | 교회가 그래서 | REWORD | so she went | 그래서 그녀는 갔어요 | 11 | English kept; 그녀는 S0017L01 + 갔어요 S0371L02 taught (P3) |
| S0592L03B03 | 592 | build | along the main road | 교회가 길을 | REWORD | I found the road | 길을 찾았어요 | 23 | along (따라) is L04, later; B02 already 큰 길을; 찾았어요 S0559L03 taught |
| S0593L03B02 | 593 | build | still she went | 교회가 아직도 | REWORD | I'm still tired | 아직도 피곤해요 | 23 | "still she went" garbled; 피곤해요 S0039L03 taught (P3) |
| S0597L01B02 | 597 | build | he went | 교회가 그가 | REWORD | he asked | 그가 물어봤어요 | 16 | "he went" is already U01; 물어봤어요 S0380L03 taught |
| S0597L02B03 | 597 | build | stories about it | 교회가 그것에 대해 | REWORD | I asked about it | 그것에 대해 물어봤어요 | 28 | stories (이야기를) is L04, later; 물어봤어요 S0380L03 taught |
| S0598L01B02 | 598 | build | he heard | 교회가 그는 | REWORD | he's tired | 그는 피곤해요 | 17 | heard (들었어요) is L07, later (P1); 피곤해요 S0039L03 taught |
| S0598L03B03 | 598 | build | she was doing | 교회가 하고 있었는지에 | REWORD | what he was doing | 그가 뭘 하고 있었는지에 | 30 | stripped = B01 dup; 그가 S0597L01, 뭘 S0631L01 taught; mirrors B02 with he |
| S0598L04B03 | 598 | build | about that | 교회가 대한 | REWORD | stories about what they were doing | 그들이 뭘 하고 있었는지에 대한 이야기를 | 56 | 대한 needs a noun; 이야기를 S0597L04 taught; seed chunk (LEGO follows seed) |
| S0601L02B03 | 601 | build | she knew how all started | 교회가 다 시작됐는지 | REWORD | I'm not sure how it all started | 어떻게 다 시작됐는지 모르겠어요 | 48 | stripped dup of B01; knew (알았어요) is S0622, later; 모르겠어요 S0062L01 taught |
| S0603L01B02 | 603 | build | back then | 교회가 그때 | REWORD | I asked then | 그때 물어봤어요 | 20 | stripped = B01 dup; "I went then" is already U01; 물어봤어요 S0380L03 taught |
| S0616L01B03 | 616 | build | she said she thought that | 교회가 생각한다고 | REWORD | that you think so | 그렇게 생각한다고 | 26 | stripped = B01 dup; 그렇게 S0615L01 taught; seed chunk (P7 fragment OK in BUILD) |
| S0617L01B02 | 617 | build | that it was | 교회가 그건 | REWORD | that's not a problem | 그건 문제가 안 돼요 | 31 | stripped = B01 dup; 문제가 안 돼요 S0134L01 taught |
| S0620L01B02 | 620 | build | last saw | 교회가 마지막으로 | REWORD | I asked for the last time | 마지막으로 물어봤어요 | 36 | saw (본/봤어요) untaught standalone (P1); 물어봤어요 S0380L03 taught |
| S0621L01B02 | 621 | build | she knew that | 교회가 그것이 | REWORD | it's useful | 그것이 도움이 돼요 | 21 | stripped = B01 dup; 도움이 돼요 S0028L01 taught |
| S0622L01B03 | 622 | build | the children were there | 교회가 아이들이 | REWORD | the children are tired | 아이들이 피곤해요 | 31 | stripped = B01 dup; 피곤해요 S0039L03 taught |
| S0634L03B03 | 634 | build | she'd like one | 교회가 하나 | REWORD | she wants one | 그녀는 하나 원해요 | 23 | 주세요 is L04, later; 그녀는 S0017L01 + 원해요 S0586L05 taught |
| S0636L01B02 | 636 | build | that's it over there | 교회가 저건 | REWORD | that one over there is good | 저건 좋아요 | 33 | stripped = B01 dup; 좋아요 S0026L01 taught |
| S0644L02B02 | 644 | build | sir said that | 교회가 선생님 그거 했어요 | REWORD | can you say that? | 그거 말해 줄 수 있어요? | 31 | 했어요 = "did", not "said" (ZUT); 말해 줄 수 있어요 S0150L01 taught |
| S0645L02B03 | 645 | build | sir knows he can help | 교회가 도와드릴 수 알아요 | REWORD | I can help you, sir | 선생님 도와드릴 수 있어요 | 33 | 알아요 standalone untaught; 선생님 S0643L01 vocative; L01 is the whole seed |
| S0645L03B02 | 645 | build | she can do it | 교회가 있어요 | REWORD | I can help | 도와드릴 수 있어요 | 20 | "she can do it" garbled; L02 + L03 of the seed (LEGO follows seed) |
| S0648L02B02 | 648 | build | sir knows what was said | 교회가 선생님 말씀하신 것 알아요 | REWORD | what you said, sir | 선생님 말씀하신 것 | 28 | 알아요 standalone untaught; vocative 선생님 S0643L01, mirrors seed 648 |
| S0651L02B02 | 651 | build | how does sir know? | 교회가 선생님 어떻게 알아요 | REWORD | how did you find it? | 어떻게 찾았어요? | 29 | 알아요 standalone untaught; 찾았어요 S0559L03 taught |
| S0651L02B03 | 651 | build | how does it feel? | 교회가 기분이 어떻게 있어요 | REWORD | how it all started | 어떻게 다 시작됐는지 | 29 | 기분이 어떻게 있어요 is not Korean; S0601 chunk, taught |
| S0652L03B03 | 652 | build | she knows she needs it | 교회가 무엇이 필요하세요 | REWORD | what do you need, sir? | 선생님 뭐가 필요하세요? | 35 | stripped = B02 dup; = L02 (whole seed), taught before L03 |
| S0654L02B03 | 654 | build | she wonders if she can help | 교회가 선생님을 도와드릴 수 있을지 | REWORD | I'm not sure if I can help you, sir | 선생님 도와드릴 수 있을지 모르겠어요 | 55 | stripped = S0654L03B02 dup; = L01 (whole seed), taught first |
| S0654L03B03 | 654 | build | she wonders if she can help | 교회가 도와드릴 수 있을지 알아요 | REWORD | whether I can help you, sir | 선생님 도와드릴 수 있을지 | 41 | 알아요 standalone untaught; seed chunk with vocative 선생님 |
| S0657L02B03 | 657 | build | she asked about their mood | 교회가 기분이 알아요 | REWORD | I feel good | 기분이 좋아요 | 18 | 알아요 standalone untaught; 좋아요 S0026L01 taught |
| S0657L03B03 | 657 | build | how does sir feel? | 교회가 선생님을 어때요? | REWORD | how do you feel, madam? | 여사님 기분이 어때요? | 35 | 선생님을 as subject (K4 family); 여사님 S0647L01 vocative; 선생님 version goes to S0657L03U04 |
| S0660L02B03 | 660 | build | sir can help everyone | 교회가 선생님을 여러분을 도와드릴 수 | REWORD | I can help you, sir | 선생님 도와드릴 수 있어요 | 33 | 선생님을 as subject garbled; vocative 선생님 + seed-645 chunk, taught |
| S0661L03B02 | 661 | build | the madam is doing something | 교회가 여사님이 뭔가 하고 계세요 | REWORD | you're doing something, madam | 여사님 뭔가 하고 계세요 | 42 | vocative 여사님 S0647L01 (여사님이 is not a tile); mirrors seed 646 |
| S0662L03B02 | 662 | build | everyone says it | 교회가 여러분 그걸 말해요 | REWORD | you all speak it | 여러분 다 그거 말해요 | 28 | = seed 662 (L01–L03), taught; 그걸 replaced by the taught 그거 S0644L02 |
| S0662L03B03 | 662 | build | she said it | 교회가 그걸 말해요 알아요 | REWORD | she speaks Korean | 그녀는 한국어를 말해요 | 29 | 알아요 standalone untaught; = S0285L01, taught |
| S0666L01B02 | 666 | build | sir told everyone | 교회가 선생님을 여러분은 말해요 | REWORD | are you all okay? | 여러분은 괜찮아요? | 27 | "told everyone" needs 여러분한테, untaught; 괜찮아요 S0041L01 taught |
| S0667L01B02 | 667 | build | you all are here | 교회가 여러분 있어요 | REWORD | do you all want to go? | 여러분 다 가고 싶어요? | 35 | "are here" garbled; = S0665L02, taught |
| S0667L01B03 | 667 | build | sir knows you all | 교회가 선생님을 여러분 알아요 | REWORD | how do you all feel? | 여러분 기분이 어때요? | 32 | 알아요 standalone untaught; = S0657L01, taught |
| S0667L02B02 | 667 | build | she asked if he's okay | 교회가 그가 괜찮으세요? | REWORD | are you okay, madam? | 여사님 괜찮으세요? | 30 | "asked if he's okay" not in Korean (ZUT); vocative 여사님 S0647L01 |

### K3 Stray 교회가: delete the row (14 rows, 0 chars)

| row | seed | type | copy known | copy target | action | new known | new target | chars | why |
|---|---|---|---|---|---|---|---|---|---|
| S0578L01B03 | 578 | build | it is warmer | 교회가 더 따뜻한 | DELETE |  |  | 0 | stripped = B01 dup; "it is warmer" needs 더 따뜻해요, untaught (P1/K14); basket keeps B01–B02 (P18 accept gap) |
| S0582L03B03 | 582 | build | what's it like around here? | 교회가 여기서 어때요? | DELETE |  |  | 0 | stripped = U06 (여기서 어때요?) and the fuller form = U01; basket keeps B01–B02 (P18 accept gap) |
| S0584L03B03 | 584 | build | mountains every morning | 교회가 산을 | DELETE |  |  | 0 | stripped = B01 dup; seeing (보는 건) is L04, later; 봤어요 standalone untaught (P1); P18 accept gap |
| S0599L03B03 | 599 | build | if told gladly would have driven | 교회가 말해 줬으면 기꺼이 운전했을 거예요 | DELETE |  |  | 0 | stripped = U01 (the seed); without 기꺼이 = U02; basket keeps B01–B02 (P18) |
| S0604L02B03 | 604 | build | she may stay | 교회가 있어도 | DELETE |  |  | 0 | 있어도 needs 돼요, taught only inside other LEGOs (K14); stripped = B01 dup; basket keeps B01–B02 (P18) |
| S0635L01B02 | 635 | build | jane's thing | 교회가 제인의 | DELETE |  |  | 0 | stripped = B01 dup; "thing" untaught; 가방이에요 is L02, later; P18 accept gap |
| S0646L02B02 | 646 | build | she thinks about something | 교회가 뭔가를 생각하려고 해요 | DELETE |  |  | 0 | 생각하려고 해요 untaught (P1); basket keeps B01, B04, B05 = 3 builds (P5) |
| S0648L02B03 | 648 | build | she remembers what was said | 교회가 말씀하신 것 있어요 | DELETE |  |  | 0 | 있어요 ≠ "remembers" (ZUT); no taught "remember" fits; P18 accept gap |
| S0654L04B02 | 654 | build | she's not sure about helping | 교회가 도와드릴 수 있을지 모르겠어요 | DELETE |  |  | 0 | stripped = U06 dup (도와드릴 수 있을지 모르겠어요); basket keeps B01, B03 (P18 accept gap) |
| S0658L02B03 | 658 | build | she knows what everyone wants | 교회가 여러분 원하세요 알아요 | DELETE |  |  | 0 | 알아요 standalone untaught; would duplicate B02 after the fix |
| S0661L03B03 | 661 | build | together they're doing something | 교회가 같이 뭔가 하고 계세요 | DELETE |  |  | 0 | stripped = U06 dup (같이 뭔가 하고 계세요); basket keeps B01–B02 (P18) |
| S0663L01B03 | 663 | build | sir knows everyone | 교회가 선생님을 여러분이 있어요 | DELETE |  |  | 0 | 선생님을 as subject + 있어요 ≠ "knows" (ZUT); no taught "know" fits; basket keeps B01–B02 (P18) |
| S0666L01B03 | 666 | build | everyone is here | 교회가 여러분은 있어요 | DELETE |  |  | 0 | "is here" needs 여기 있어요; 여기 only taught as 여기가/여기서 (K14); P18 accept gap |
| S0667L02B03 | 667 | build | they checked if it's okay | 교회가 지금 괜찮으세요? | DELETE |  |  | 0 | stripped = U03 dup (지금 괜찮으세요?); basket keeps B01–B02 (P18) |

### K4 선생님을 used as the subject: use the bare vocative 선생님 (or reword/delete) (13 rows, 426 chars)

| row | seed | type | copy known | copy target | action | new known | new target | chars | why |
|---|---|---|---|---|---|---|---|---|---|
| S0654L04U05 | 654 | use | sir is not sure | 선생님을 모르겠어요 | FIX | I'm not sure, sir | 선생님 모르겠어요 | 26 | 선생님을 as subject → bare vocative 선생님 (S0643L01, as seed 654) |
| S0655L04B03 | 655 | build | sir is doing well I think | 선생님을 잘 하고 계신 것 같아요 | FIX | I think you're doing well, sir | 선생님 잘 하고 계신 것 같아요 | 47 | drop 을 → vocative, as seed 655 (여사님 …) |
| S0657L02U05 | 657 | use | sir knows the feeling | 선생님을 기분이 알아요 | REWORD | do you feel good, sir? | 선생님 기분이 좋아요? | 34 | "sir knows the feeling" garbled; 알아요 standalone untaught; vocative + taught tiles |
| S0657L03U04 | 657 | use | how does sir feel? | 선생님을 기분이 어때요? | FIX | how do you feel, sir? | 선생님 기분이 어때요? | 33 | drop 을 → vocative; English kept in sense |
| S0658L02U03 | 658 | use | sir asked the madam if she wants it | 선생님을 여사님이 원하세요? | REWORD | do you want it, madam? | 여사님 원하세요? | 31 | two vocatives, one garbled; 원하세요 S0643L02 taught |
| S0660L02U02 | 660 | use | sir can help everyone | 선생님을 여러분을 도와드릴 수 있어요 | REWORD | I can help the madam | 여사님을 도와드릴 수 있어요 | 35 | 선생님을 + 여러분을 = two objects; 여사님을 도와드릴 수 is S0645L02B02, taught |
| S0661L03U02 | 661 | use | sir is doing something | 선생님을 뭔가 하고 계세요 | FIX | you're doing something, sir | 선생님 뭔가 하고 계세요 | 40 | drop 을 → vocative; = seed 646 |
| S0662L03U02 | 662 | use | sir speaks it | 선생님을 그걸 말해요 | FIX | do you speak it, sir? | 선생님 그거 말해요? | 32 | drop 을 → vocative; 그걸 → taught 그거 S0644L02 |
| S0663L01U02 | 663 | use | sir knows everyone | 선생님을 여러분이 있어요 | DELETE |  |  | 0 | "sir knows everyone": 있어요 ≠ knows, 아세요/알아요 untaught standalone (P1/ZUT); P18 accept gap |
| S0666L01U02 | 666 | use | sir speaks to everyone | 선생님을 여러분은 말해요 | REWORD | do you all speak Korean? | 여러분은 한국어를 말해요? | 38 | "speaks to everyone" needs 여러분한테, untaught; 한국어를 S0009L03 + 말해요 S0009L01 |
| S0667L01U02 | 667 | use | sir speaks to you all | 선생님을 여러분 말해요 | REWORD | do you all speak it? | 여러분 다 그거 말해요? | 33 | "speaks to you all" needs a dative, untaught; = seed 662, taught |
| S0667L02U01 | 667 | use | does sir mind? | 선생님을 괜찮으세요? | FIX | are you okay, sir? | 선생님 괜찮으세요? | 28 | drop 을 → vocative; 괜찮으세요 is L02 itself |
| S0654L03U05 | 654 | use | sir wonders if he can help | 선생님을 도와드릴 수 있을지 있어요 | REWORD | now I'm not sure if I can help | 지금 도와드릴 수 있을지 모르겠어요 | 49 | 있을지 있어요 is not Korean; 지금 S0001L02 taught |

### K5 선생님을 as object but the row is garbled otherwise (seed 654) (3 rows, 108 chars)

| row | seed | type | copy known | copy target | action | new known | new target | chars | why |
|---|---|---|---|---|---|---|---|---|---|
| S0654L02U05 | 654 | use | she wonders if she can help sir | 선생님을 도와드릴 수 있을지 알아요 | REWORD | I'm not sure if I can help sir | 선생님을 도와드릴 수 있을지 모르겠어요 | 51 | object 을 is correct; 알아요 ≠ "wonders" (ZUT); 모르겠어요 S0062L01 taught |
| S0654L03U01 | 654 | use | she wonders if she can help sir | 선생님을 도와드릴 수 있을지 알아요 | REWORD | I'm not sure if I can help you, madam | 여사님 도와드릴 수 있을지 모르겠어요 | 57 | same garble as L02U05; vocative 여사님 S0647L01 |
| S0654L03U06 | 654 | use | she told sir if she can help | 선생님을 도와드릴 수 있을지 말하세요 | DELETE |  |  | 0 | 말하세요 = "please speak"; "told sir" needs 선생님께/한테, untaught (P1/ZUT) |

### K6 선생님을 as object of 도와드릴 — correct, keep (6 rows, 0 chars)

| row | seed | type | copy known | copy target | action | new known | new target | chars | why |
|---|---|---|---|---|---|---|---|---|---|
| S0654L02B02 | 654 | build | can help sir | 선생님을 도와드릴 수 | KEEP |  |  | 0 | 선생님을 is the object of 도와드릴 — correct Korean |
| S0654L02U01 | 654 | use | she can help sir | 선생님을 도와드릴 수 있어요 | KEEP |  |  | 0 | object 을 correct; English "she" is pro-drop, allowed |
| S0654L02U02 | 654 | use | together she can help sir | 같이 선생님을 도와드릴 수 있어요 | KEEP |  |  | 0 | object 을 correct |
| S0654L02U03 | 654 | use | now she can help sir | 지금 선생님을 도와드릴 수 있어요 | KEEP |  |  | 0 | object 을 correct |
| S0654L02U04 | 654 | use | still she can help sir | 아직도 선생님을 도와드릴 수 있어요 | KEEP |  |  | 0 | object 을 correct |
| S0654L03B02 | 654 | build | if she can help sir | 선생님을 도와드릴 수 있을지 | KEEP |  |  | 0 | object 을 correct |
