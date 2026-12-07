# kor_for_eng K7: rebuilding seeds 557–667, costed (cs #360·AQ)

Read-only. Nothing applied. Source: QA copy ssi_copy_20261207t033000z (built 07 Dec 03:40Z). 3,009 BUILD/USE rows in seeds 557–667 classified, plus the per-row table `ops/360-kor-k1-k6/k7-rows.tsv`.

## Your Y/N

- **K7a: rebuild the 63 template baskets.** Delete their 380 template-era rows (B01–B03 / U01–U06). Hand-write new rows until each basket has 4 BUILD + 5 USE, counting the 173 later rows it keeps. That is **410 new rows: 191 BUILD + 219 USE, about 28,400 chars** (estimate: BUILD averages 52 chars and USE 84, counting target ×2 + known; the library is not checked, so this is an upper bound). The 18 K1–K6 rows that play sit inside these baskets and would be replaced too. I recommend **Y**.

- **K7b: the 460 rows under non-new LEGOs.** They never play, so I recommend **leave them** (0 chars). Deleting them is optional hygiene, also 0 chars.

- **K7c: 21 flagged rows outside the template baskets.** I checked them and all are **keep** (0 chars).

## What I found

**Which rows reach a learner.** The learning app builds rounds only from LEGOs with `is_new = true`. Rows hanging under a LEGO with `is_new = false` are never queued (`generateLearningScript.ts`, "Only process LEGOs that are NEW", ssi-learning-app staging 5e14f3db4). In 557–667 that leaves 460 rows under 50 non-new LEGOs that are silent. **66 of the 84 K1–K6 plan rows are among them**, so most of K1–K6 fixes rows no learner hears. K1–K6 is still being applied as you approved.

**Where the fault is.** 262 new LEGOs play. 199 of them already have regenerated baskets that hold only B04+/U07+ rows; the template rows are gone. I hand-read 30 of these 1,975 rows at random: 28 are sound and 2 are minor (S0573L05U08 is missing 그런 "that"; S0598L05U10 has 이야기를 말했어요 where it should be 했어요). The other **63 new LEGOs still carry the template-era B01–B03/U01–U06 rows (380 rows)**, and these hold the fault. 60 of the 81 machine-flagged playing rows are here (untaught 그녀가 starts, stray 교회가, a missing 수 as in 찾을 있어요, object + 가다 as in 표를 갔어요, a subject + 알아요 as in 무슨 일이 알아요, juxtaposed finite verbs as in 원하세요 알아요). Hand-reading 30 unflagged template rows found about 12 more that are garbled, e.g. 가족이 저건 알아요 "the family thinks that over there" and 아이들을 그녀한테 부서졌다고 있었어요. **39 of the 63 baskets have no later rows at all** (49 fall below 3 BUILD or 5 USE without them), so deleting the template rows alone would empty them. That is why the recommendation is to rebuild, not delete.

**Wrong-LEGO baskets.** S0658L02 (여러분 원해요?, built on 원하세요), S0663L01 (여러분이 말한 것) and S0667L01 (여러분 다 괜찮아요?, built on 여러분) are all template baskets with no later rows. K7a rebuilds them against the LEGO exactly as the seed says (P17; the LEGO follows the seed sentence).

**The 21 outside rows are true.** 15 have 교회가 with "church" in the English. 5 start 그녀가; 그녀 is taught (S0017 그녀는) and 가 is the taught subject particle, so I rule them composable. S0664L02B05 is 준비됐어요? 말하세요, two taught sentences.

**LEGO faults seen, outside K7 scope:** S0624L03 is "please | 감사합니다" (감사합니다 means thank you), and S0634L03 has the known side "one one | 하나".

## Method for K7a

Work one basket at a time. Write from the seed sentence and the taught LEGOs only (P1/K14, earliest seed first), and hand-read every row (R0.5). Then one edit-batch per seed range: phrase.delete for the template rows plus inserts for the new rows, with expect on every op. Render through the route, dry-run first, and link make-before-break. Hold any basket that cannot reach 4/5 from taught forms (P18: accept the gap, never move USE into BUILD). Suggested split: 557–611 (31 baskets) and 614–667 (32), one job each.

## Gaps

- No P1 untaught-word sweep was run on the 1,975 regenerated rows; only the 30-row sample above was read.

- The 81 flags come from heuristics. The garble rate in unflagged template rows (about 40%) comes from a 30-row sample, not a full read.

- Chars are an estimate from average row lengths. The library has not been checked.


## The 63 baskets

| LEGO | known | target | template B/U | later B/U kept | new B/U needed |
|---|---|---|---|---|---|
| S0557L01 | loud | 시끄러운 | 1/0 | 3/5 | 1/0 |
| S0557L05 | would be nice | 좋겠어요 | 3/6 | 0/0 | 4/5 |
| S0558L02 | it's so late at night | 밤이 너무 늦었어요 | 1/3 | 0/0 | 4/5 |
| S0559L02 | through the path | 지나는 길을 | 3/5 | 0/1 | 4/4 |
| S0560L02 | it goes down | 내려가요 | 0/1 | 4/6 | 0/0 |
| S0561L02 | whether it's a car | 차인지는 | 3/6 | 0/0 | 4/5 |
| S0564L01 | without help | 도움 없이는 | 3/4 | 0/0 | 4/5 |
| S0567L04 | spending time | 시간을 보내니 | 1/0 | 3/6 | 1/0 |
| S0567L05 | it was lovely | 좋았어요 | 0/1 | 3/7 | 1/0 |
| S0568L04 | an improvement | 나아진 걸 | 3/6 | 0/0 | 4/5 |
| S0569L03 | willing | 의향이 있는지 | 1/0 | 3/6 | 1/0 |
| S0570L01 | ticket | 표를 | 3/6 | 0/0 | 4/5 |
| S0572L04 | what thing | 무슨 일이 | 3/6 | 0/0 | 4/5 |
| S0577L02 | news | 소식을 | 3/6 | 0/0 | 4/5 |
| S0581L03 | to know and continue | 알고 | 1/0 | 3/6 | 1/0 |
| S0582L03 | what's it like? | 어때요? | 3/6 | 0/0 | 4/5 |
| S0584L01 | every morning | 매일 아침 | 3/6 | 0/0 | 4/5 |
| S0584L02 | to wake up | 일어나서 | 3/6 | 0/0 | 4/5 |
| S0584L04 | seeing | 보는 건 | 1/3 | 3/4 | 1/1 |
| S0585L04 | can see the mountains | 산이 보여요 | 3/6 | 0/0 | 4/5 |
| S0586L04 | counter | 개를 | 3/6 | 0/0 | 4/5 |
| S0592L04 | along | 따라 | 1/0 | 3/5 | 1/0 |
| S0593L04 | must share | 나눠야 | 3/6 | 0/0 | 4/5 |
| S0596L03 | close my eyes | 눈을 감아야 | 0/1 | 4/6 | 0/0 |
| S0597L03 | a hundred | 백 | 1/0 | 3/5 | 1/0 |
| S0597L06 | I think he would have | 거라고 생각해요 | 3/6 | 0/0 | 4/5 |
| S0598L03 | were doing regarding | 하고 있었는지에 | 3/6 | 0/0 | 4/5 |
| S0599L03 | would have driven | 운전했을 거예요 | 3/6 | 0/0 | 4/5 |
| S0601L02 | all started | 다 시작됐는지 | 3/6 | 0/0 | 4/5 |
| S0601L04 | were | 있었어요 | 3/6 | 0/0 | 4/5 |
| S0603L01 | at that time then | 그때 | 3/6 | 0/0 | 4/5 |
| S0609L02 | it was going to be | 거였을 거예요 | 3/6 | 0/0 | 4/5 |
| S0611L02 | to look | 찾을 | 3/6 | 0/0 | 4/5 |
| S0611L04 | was would have been | 됐었을 거예요 | 3/6 | 0/0 | 4/5 |
| S0614L02 | where one lives | 사는 곳 | 1/0 | 3/9 | 1/0 |
| S0614L03 | it's near | 근처에 있어요 | 1/3 | 2/2 | 2/3 |
| S0616L01 | thought that that | 생각한다고 | 3/6 | 0/0 | 4/5 |
| S0616L02 | were very brave | 아주 용감했어요 | 3/6 | 0/0 | 4/5 |
| S0617L03 | thought that | 생각했어요 | 0/1 | 3/6 | 1/0 |
| S0618L01 | a long time | 오래된 | 2/0 | 2/6 | 2/0 |
| S0618L02 | doesn't feel like | 것 같지 않아요 | 1/4 | 0/0 | 4/5 |
| S0621L03 | to her | 그녀한테 | 3/6 | 0/0 | 4/5 |
| S0623L02 | a cup of | 한 잔 | 1/0 | 3/5 | 1/0 |
| S0623L03 | coffee or | 커피나 | 1/0 | 3/7 | 1/0 |
| S0624L02 | yes, that would be great | 네, 그러면 좋겠어요 | 1/1 | 0/0 | 4/5 |
| S0624L03 | please | 감사합니다 | 3/2 | 0/0 | 4/5 |
| S0627L02 | is ready | 준비됐어요 | 3/6 | 0/0 | 4/5 |
| S0628L02 | do you like? | 좋아해요? | 1/4 | 0/0 | 4/5 |
| S0629L03 | that is good | 게 좋아요 | 3/6 | 0/0 | 4/5 |
| S0630L01 | something to drink | 뭔가 마실 걸 | 1/6 | 3/0 | 1/5 |
| S0630L02 | could you give | 주실 수 있어요? | 1/1 | 3/5 | 1/0 |
| S0631L01 | what | 뭘 | 1/3 | 3/4 | 1/1 |
| S0631L02 | would you like? | 드릴까요? | 1/4 | 0/0 | 4/5 |
| S0633L01 | a large glass | 큰 컵으로 | 2/0 | 2/6 | 2/0 |
| S0633L02 | a glass of water would be fine | 물 한 잔이면 괜찮아요 | 1/3 | 0/0 | 4/5 |
| S0634L03 | one one | 하나 | 3/6 | 0/0 | 4/5 |
| S0636L01 | that one over there | 저건 | 3/6 | 0/0 | 4/5 |
| S0636L03 | it seems | 것 같아요 | 3/6 | 0/0 | 4/5 |
| S0658L02 | do you all want? | 여러분 원해요? | 3/6 | 0/0 | 4/5 |
| S0662L01 | you all | 여러분 다 | 2/4 | 2/3 | 2/2 |
| S0662L02 | speak it | 그거 말해요 | 1/2 | 0/0 | 4/5 |
| S0663L01 | what you all said | 여러분이 말한 것 | 3/6 | 0/1 | 4/4 |
| S0667L01 | do you all mind? | 여러분 다 괜찮아요? | 3/6 | 0/1 | 4/4 |
