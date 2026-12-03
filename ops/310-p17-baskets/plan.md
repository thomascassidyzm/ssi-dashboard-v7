# Card 7: baskets that never say their own LEGO. Why, and what's best for the learner (plan only)

cs #310·AO, 3 Dec 2026. **A plan only: nothing was applied, 0 characters spent, no database writes.** Data: the nightly copy `ssi_copy_20261203t033000z` (built 03:42Z), read with the committed `copy-read.cjs`, plus the 3 Dec night-scan hits.

## The answer in one table

| Course | LEGOs now | Rows now | Kept as built | Real fixes | Characters | Ask Kai |
|---|---|---|---|---|---|---|
| Mexican Spanish | 12 | 104 | 10 | 5 deletes, 2 row fixes, 2 LEGOs re-texted to match their seed | ~240 | Y/N |
| German | 31 | 262 | 23 | 22 rewrites, 7 deletes, in 8 baskets | ~1,950 | Y/N |
| Chinese | 19 | 153 | 16 | 14 rewrites, 5 deletes, 2 English fixes | ~500 | Y/N |
| Arabic | 16 | 119 | 16 | 3 deletes | 0 | Y/N |
| French | 13 | 105 | 13 | 5 deletes, 2 rewrites, 2 English fixes | ~170 | Y/N |
| **All** | **91** | **743** | **78** | **39 rewrites, 5 English-only, 2 LEGO re-texts, 25 deletes** | **~2,860** | |

That is about 2,860 characters, against the card's estimate of 90,000 for a blanket "every row must contain the whole LEGO".

## Why the rows don't contain the LEGO

- **Mostly by design (Kai's case b).** In every course the builder took a multi-word LEGO and drilled its *one new form* in other contexts: "por + verb", "esa + feminine noun", "nachdem", "formal Sie", "…的话", "还是", counterfactual لو. It recorded which form in the row's own breakdown (a "salient" tile, e.g. German S0103L01 → "viel" on 39 rows). The whole LEGO is still said by the debut, and in most baskets by the seed sentence played in the same seed. This is the "practising the form with other words" that Kai wanted kept.
- **Re-cut drift (case a) is rare: 1 of 91.** German S0463L01 was "my room number = meine Zimmernummer" on 4 August and is now "my = meine". Everywhere else the LEGO reads the same today as in the 4–6 August snapshots, and its rows were made on the same build day as the LEGO.
- **Detector misses (d).** French elision (d' / qu' / l'argent) and Arabic case endings and vowels (هادِئاً for هادئ) make most of the French and Arabic hits false.
- **LEGO doesn't match its own seed (d), Mexican Spanish only.** S0209L03 says "en grupo" where the seed says "como grupo"; S0277L02 says "la próxima semana" where the seed says "la semana que viene". In both, the fix is the LEGO, not the rows.
- **Wrong rows (c), and these are what the plan fixes.** Bare forms that can't stand alone: German "dieses ist hässlich" and "dass diese wichtig ist"; Chinese bare 市 and 所; French "seul ça". Know-a-person verbs used for facts: Spanish "conoce la respuesta", French "on ne connaît pas ce qui…". Baskets that drill a word the learner already had: German "rufe dich" rows drill only dich; "weil wir Hilfe gebraucht haben" rows drill Hilfe; "glücklich gewesen" rows drill glücklich.

## Rules applied

Untaught words: every rewrite was checked against the copy, so each word is taught by that LEGO or earlier (K15/P1). Chinese is judged by eye because the scanner can't split Chinese text. ZUT: no rewritten English prompt gets a second target. A delete is never the only row left: each basket keeps 5 or more played rows. Rows that running jobs are changing are marked and left out: #304·AO (audio fill), #306·AO (German untaught words), #307·AO (tomar; no overlap), #308·AO (no overlap) and #309·AO (Arabic list). Rows card 9 already decides are left to card 9.

Characters = new target × 2 voices + the English when it changes. A LEGO re-text counts as debut × 2 + intro.

## Gaps (stated, not papered over)

1. **The content-edit ledger (`content_edit_events`) couldn't be read.** No committed tool or Popty read route returns edit events by LEGO; `/api/admin/audit-events` is admin-only, reads live and only goes back 30 days. Cause was decided from row created/updated dates and version, the rows' saved breakdowns, and the 4–6 August snapshots (`scripts/frames*`, `scripts/romance-sweep`). The August snapshot covers every Mexican Spanish and French LEGO, but only some German, Chinese and Arabic ones, so a re-cut *before* August is invisible for those.
2. Chinese "is every word taught?" was judged by eye.
3. #309·AO had published no row list when this was written. Its scope was taken to be the 3 Dec Arabic untaught-word hits.
4. The counts moved from 1 Dec (93 LEGOs / 737 rows on the card) to 91 / 743 on the 3 Dec copy.

---

## 1. Mexican Spanish (spa_mx_for_eng): 12 LEGOs, 104 rows (was 15 / 125 on 1 Dec)

**Why these rows don't contain their LEGO.** It isn't re-cut drift. All 104 rows were created on 10 March 2026, in the same build as their LEGO. Each LEGO and all but 3 of its rows read the same on 6 August as today; those 3 changed only in an unrelated "pienso → creo" swap. The row's own breakdown (the `decomposition` saved when the row was made) never tiles the LEGO, and the first BUILD row is always the LEGO's one new form on its own ("por", "donde", "estaba", "esa", "conoce"). So the builder drilled the multi-word LEGO's new form in other contexts on purpose. That is Kai's case (b). In 10 of 12 LEGOs the whole LEGO is also said by a sibling basket in the same seed, usually the seed sentence itself, so the learner does hear and say it within that seed.

| LEGO | known = target | flagged | cause | evidence | proposal | chars |
|---|---|---|---|---|---|---|
| S0074L01 | for helping = por ayudar | 11/11 | (b) the form is por + verb. (d) In 5 rows "por ayudarme" contains the LEGO with a pronoun attached, which the detector can't see. | created 10 Mar, unchanged since Aug | keep | 0 |
| S0138L02 | where my friend = donde mi amigo | 10/10 | (b) The cut runs across a clause boundary. The rows drill relative "donde" ("aquí es donde…"), which is the useful part. The whole LEGO is said in S0138L04U04/U06 and L05U08/U09. | same | keep. Fix **S0138L02U02** "él sabía donde estaba" → **"él sabía dónde estaba"**: an indirect question takes the accent, and dónde is taught at S0070. This changes the stress, so the row needs re-recording. | 42 |
| S0171L01 | help you look for it = ayude a buscarlo | 10/10 | (b) drills the subjunctive "que te ayude". The whole LEGO is in S0171L02U01/U04. | same | keep | 0 |
| S0202L01 | nobody was sure = nadie estaba seguro | 8/8 | (b) drills estaba (taught at S0042). The whole LEGO is in 5 sibling rows (S0202L02U01, L03U06, L04U05…). | same | keep | 0 |
| S0209L03 | meeting as a group = reuniéndose **en** grupo | 8/8 | (d) **The LEGO doesn't match its own seed.** The seed and 3 rows (B01, U04, U05) say "reuniéndose **como** grupo". The 6 Aug copy already reads "en", so when it diverged is unknown. (c) Two rows use a gerund as the subject of a sentence, which is wrong in Spanish (it needs the infinitive). | Aug LEGO "en"; seed "como" | Change the LEGO target to **"reuniéndose como grupo"** (re-record debut + intro). After that, 3 rows contain it. **Delete S0209L03U01** "reuniéndose más tiempo sería más útil" and **S0209L03U02** "reuniéndose en la oficina es lo que quieren". | 66 |
| S0229L02 | that woman = esa mujer | 9/10 | (b) **the model case**: the LEGO carries feminine "esa", and the rows practise esa + other feminine nouns (cosa, película, pregunta, respuesta, idea). 24 rows course-wide say "esa mujer". | same | keep | 0 |
| S0233L01 | knows your sister = conoce a tu hermana | 10/10 | (b) drills conoce + personal a. (c) Kai's example: U04 and U07 "conoce la respuesta" should use **saber**, but sabe isn't taught until S0290, so the rows can't be reworded (K15). U06 has English "the restaurant" against Spanish "ese restaurante". The whole LEGO is in S0233L02U03/U08. | same | **Delete S0233L01U04** "conoce la respuesta" and **S0233L01U07** "conoce la respuesta a la pregunta". **S0233L01U06** known → **"she knows that restaurant"** (English clip only). | 25 |
| S0267L01 | have you had news = ¿has tenido noticias? | 8/8 | (b) drills the perfect has/he tenido (he is taught at S0076). The whole LEGO is in S0267L02U01/U05. | same | keep | 0 |
| S0277L02 | early next week = a principios de la **próxima semana** | 9/9 | (d) **The LEGO doesn't match its own seed** ("a principios de **la semana que viene**"). U02, U06 and S0277L01U07 say the seed's form. The rows drill "a principios" (b). (c) U04 "the work was at the beginning of last week / el trabajo era a principios…" has no sensible meaning. | Aug LEGO already "próxima" | Change the LEGO target to **"a principios de la semana que viene"** (debut + intro). After that, 2 of its rows contain it. **Delete S0277L02U04.** *Side note, not proposed:* "next week" has two targets in this course (S0059 la próxima semana / S0186 la semana que viene), so Kai's 1 Dec same-English rule applies. | 105 |
| S0284L01 | you know my sister = conoces a mi hermana | 7/8 | (d) **A LEGO split by other words**: the seed is "conoces a *la amiga de* mi hermana". No row in the course says "conoces a mi hermana". U04 (the seed sentence) is the row that counts as containing it. The rows drill "conoces (a)" (b). | same | keep. A re-cut would be structural and buy little. *Judgement.* | 0 |
| S0289L02 | there this afternoon = allí esta tarde | 8/9 | (b) drills allí. U06 is the seed sentence and contains the LEGO. | same | keep | 0 |
| S0290L02 | he knows the answer = él sabe la respuesta | 6/7 | (b) drills sabe. U06 (seed) and S0480L01B03 contain it. | same | keep | 0 |

**Mexican Spanish totals:** 12 LEGOs. 8 kept untouched, 2 kept with one row fixed each, 2 LEGOs re-texted to match their seed. 5 rows deleted, 1 row re-said, 1 English clip re-said. **About 240 characters** (target × 2 voices + changed English; a LEGO re-text is counted as debut × 2 + intro). No row is owned by #307·AO or #308·AO, and no proposed text brings in an untaught word.

**Recommendation for Kai (Y/N):** keep 10 of the 12 baskets as they are, because they drill the LEGO's new word on purpose; delete 5 wrong rows; fix 2 rows; and change 2 LEGOs so they match their own seed sentence. About 240 characters.

## 2. German (deu_for_eng): 31 LEGOs, 262 rows (was 29 / 246 on 1 Dec)

**Why.** Two build waves explain almost all of it. Seeds 103–263 were built on 14 February; some rows were added in March–June and some were re-said in October. Seeds 313–662 were built in one batch on 17 June. In both waves the builder tagged one word of the multi-word LEGO as "salient" in the row breakdown (S0103L01 → "viel", S0110L02 → "nachdem", S0117L03 → "beim", S0171L02 → "helfe") and drilled that word. So again this is mostly case (b), by design. There is **one real re-cut (a)**. **Three baskets drill the wrong word or wrong German (c/d)**: the generator picked a word that was already taught, or used diese/dieses as a bare pronoun, which German doesn't do. In 21 of the 31 LEGOs the whole LEGO is still said at least once, usually by the seed sentence played in the LEGO's own basket.

| LEGO | known = target | flagged | cause | evidence | proposal | chars |
|---|---|---|---|---|---|---|
| S0103L01 | many more words = viel mehr Wörter | 6/7 | (b) drills viel. U06 is the seed sentence. | salient tile "viel" on 39 rows | keep | 0 |
| S0110L02 | after we finish = nachdem wir fertig sind | 5/5 | (b) drills nachdem + verb-final, which is the useful bit | salient "nachdem" | keep. U10 is **owned by #306·AO** ("ihr"). | 0 |
| S0117L03 | than last time = als beim letzten Mal | 9/9 | (b) drills beim (component "At the = Beim"). (c) Two rows say "beim Bus", which isn't German. | salient "beim" | **delete S0117L03B02, S0117L03U09** ("beim Bus"); keep 7 | 0 |
| S0171L02 | me to help you = dass ich dir helfe | 6/6 | (b) drills helfe. (c) U12 is a 15-word row with no dass-clause, just "helfen könnte". | salient "helfe" | **S0171L02U12 → "do you want me to help you? / willst du, dass ich dir helfe?"** (the seed's own frame). U11 is **owned by #304·AO**. | 87 |
| S0232L02 | a woman who = eine Frau, die | 5/6 | (b) drills "die Frau, die" relative clauses, which is good practice. U01 is the seed. | rows Feb–Apr | keep | 0 |
| S0263L01 | who you mean = wen du meinst | 6/7 | (b) drills accusative wen ("Wen hast du gesehen?"). U09 is the seed. | | keep. B01/B02 are **owned by #304·AO** (audio fill). | 0 |
| S0313L01 | to watch all five games = alle fünf Spiele sehen | 9/9 | (c) The rows drill **schauen**, a different verb from the LEGO's sehen, and schauen isn't taught. | built 17 Jun | all 9 **owned by #306·AO** (schauen cluster) | — |
| S0374L01 | I thought it was very beautiful = ich fand es sehr wunderschön | 8/9 | (b) drills "ich fand es + adjective", a good opinion frame. U01 is the seed. | | keep | 0 |
| S0388L02 | that person = diese Person | 9/9 | (c) **All 9 rows use bare "diese" as "this"** ("dass diese wichtig ist"). That's wrong German: diese needs a feminine/plural noun, and the generator dropped "Person". | built 17 Jun | **rewrite all 9 by putting "Person" back**: B01 "that person / diese Person", B02 "I know that person / ich kenne diese Person", B03 "not that person / nicht diese Person", U01–U05 the same sentences with "diese Person" ("that person"), U06 "that person is very kind / diese Person ist sehr nett" | 862 |
| S0463L01 | my = meine | 8/9 | **(a) RE-CUT**: on 4 Aug the LEGO was "my room number = meine Zimmernummer". It's now split into L01 "my = meine" + L02 "Zimmernummer". The 17 June rows drill mein/meins. | `scripts/frames/deu_for_eng.json` (4 Aug) vs the 3 Dec copy | 7 rows **owned by #306·AO** (meins). B02 "my room / mein Zimmer" is kept: it's the same word in its neuter form, so it practises the form (b). | 0 |
| S0501L05 | if only I could trust you = wenn ich dir nur vertrauen könnte | 9/10 | (b) drills könnte and the "wenn … nur … könnte" frame (U03, U07), which is good. U01 is the seed. | | keep | 0 |
| S0504L01 | across = über | 9/10 | (d) The rows say **darüber**, which contains über but isn't the word on its own. It practises "go over that". | | keep; detector false positive. *Judgement.* | 0 |
| S0521L05 | why we needed to stay here = warum wir hier bleiben mussten | 9/10 | (b) drills mussten. U01 is the seed. | | keep | 0 |
| S0524L01 | call you = rufe dich | 10/10 | (d) **Wrong salient word**: every row drills "dich", taught since seed 30, so the learner never says "rufe" outside the debut. | built 17 Jun | **rewrite 4 rows to the seed's own verb** (zurück is taught at S0248): B02 "I'll call you back / ich rufe dich zurück", B03 "…later / …später zurück", U01 "…tomorrow / …morgen zurück", U02 "…this evening / …heute Abend zurück". Keep the other 6. | 312 |
| S0553L03 | I think the small church = Ich finde die kleine Kirche | 9/10 | (b) drills "ich finde (das) + adjective", the opinion verb. U01 is the seed. | | keep | 0 |
| S0554L01 | this towel = dieses Handtuch | 10/11 | (b) for "dieses Auto" (neuter dieses with another noun is good). (c) for **"dieses ist hässlich/gut/traurig"**: bare dieses as "this" is wrong German. | built 17 Jun | B03, U01, U03, U04 → "dieses Handtuch …" (this towel is here / ugly / very good / is this towel ugly?). **Delete U02, U05, U07.** Keep B01, B02, U06, U08. | 296 |
| S0568L02 | next = nächsten | 8/9 | (b) practises the adjective endings nächstes / nächste, which is good. (c) U01 "the next time / das nächste Mal" clashes with L03 "the next time = beim nächsten Mal" in the same seed (ZUT). | | **delete S0568L02U01**; keep 7 | 0 |
| S0569L04 | willing to pay = bereit bist zu zahlen | 9/10 | (b) drills zahlen / bereit zu zahlen. U04 is the seed frame. | | keep | 0 |
| S0573L03 | the kind of thing = die Art von Sache | 10/10 | (b) drills Sache and "eine Art von Sache" (U01, U06). | | keep | 0 |
| S0587L04 | that we had eggs for supper = dass wir Eier zum Abendessen hatten | 7/8 | (b) drills hatten. U01 is the seed. | | keep | 0 |
| S0599L02 | been happy = glücklich gewesen | 9/10 | (d) drills glücklich, which is taught at S0106. The new form is **gewesen** (would have been), and only U06 says it. | built 17 Jun | **U04 → "I would have been happy / ich wäre glücklich gewesen"; U05 → "she said she would have been happy / sie hat gesagt, sie wäre glücklich gewesen"** | 193 |
| S0603L03 | anywhere to live = nirgendwo zu wohnen | 9/10 | (b) drills nirgendwo. (c) U03 "nirgendwo gehen" should be "hingehen". | | **delete S0603L03U03**; keep the rest. *Judgement:* "she was nowhere" is odd English but correct. | 0 |
| S0605L01 | because we needed help = weil wir Hilfe gebraucht haben | 10/10 | (d) **Wrong salient word**: the rows drill Hilfe (taught at S0142) in "she wants help". The learner never practises "weil … gebraucht haben". | built 17 Jun | **U01 → "because we needed help yesterday / weil wir gestern Hilfe gebraucht haben"; U05 → "because we needed more help / weil wir mehr Hilfe gebraucht haben"** | 205 |
| S0639L01, S0643L01, S0644L01, S0647L01, S0649L01, S0651L01 | …sir / …madam (mit Ihnen, mein Herr etc.) | 10, 9, 9, 9, 9, 9 | (b) **the model case**: the LEGO carries the formal Sie / Ihnen form, and the rows practise formal Sie with other verbs. The address ("mein Herr", "gnädige Frau") is said once, by the seed row in each basket. Some rows drift to lower-case sie = they/she, which is correct but off-target. | built 17–18 Jun | keep. Lower-case "ihnen" in S0639L01B01 is card 12. | 0 |
| S0659L01, S0662L01 | could you all say that / you all speak it (ihr alle …) | 9, 9 | (b) drills the ihr-form verbs (könntet, sprecht) | | keep | 0 |

**German totals:** 31 LEGOs. 23 kept as they are (2 of these are wholly or mostly owned by #306·AO). Rows fixed in 8 baskets: **22 rows rewritten, 7 deleted, about 1,950 characters**. Every rewrite was checked against the copy: each word is taught by that LEGO, and no English prompt gets a second German answer. Rows owned by #304·AO (S0171L02U11, S0263L01B01/B02) and #306·AO (S0110L02U10, all of S0313L01, 7 of S0463L01) are left out.

**Recommendation for Kai (Y/N):** keep 23 baskets as built, because they drill the LEGO's new form on purpose. Fix 8 baskets where the rows are wrong German or drill a word the learner already knew (that person, this towel, call you, been happy, because we needed help, plus 3 small deletes). About 2,000 characters.

## 3. Chinese (zho_for_eng): 19 LEGOs, 153 rows (was 18 / 152)

**Why.** It's the same builder pattern: baskets built on 11 February (seeds 198–230) and 8 June / 2 July (seeds 404–651). All 4 LEGOs whose row breakdown still records a tag carry a salient tile ("市", "的话", "认识", "多久了"). Each LEGO is unchanged since 4 August wherever that copy has it. No re-cut was found. **Chinese has one real (c) family: two baskets drill a bound form on its own** (bare 市 as "city"; the measure word 所 with no noun), which a Chinese speaker wouldn't say. Kai's card example, 咖啡还是茶 → "留下还是走", is case (b), and a good one: the LEGO is there to bring in 还是, the "or" used in questions, and the rows practise 还是 with other words. The seed sentence 你想喝咖啡还是茶 is played in S0623L04U01. *Gap:* the scanner can't split Chinese text, so "is every word taught?" was judged by eye, not by a tool.

| LEGO | known = target | flagged | cause | proposal | chars |
|---|---|---|---|---|---|
| S0033L02 | how long have you been learning Chinese? = 你学习中文多久了 | 1/2 | (b) U05 "你练习多久了" practises the 多久了 frame | keep | 0 |
| S0198L01 | the council = 市政府 | 8/8 | (c) The rows drill **bare 市 as "city"** ("市在哪里？" = "where's the city?"). That's not how Chinese says city (城市), and it's not the LEGO. 市政府 is said in S0198L03 and S0557. | **delete B01 "市", B02 "这个市"**; B03, U01, U02, U05, U07, U08 → the same sentences with **市政府 "the council"** (e.g. U08 "where's the council? / 市政府在哪里？") | 219 |
| S0229L02 | if she could = 如果能的话 | 11/12 | (b) **model case**: drills the conditional "…的话" with other subjects and verbs. U09 is the seed. | keep | 0 |
| S0230L01 | to know a young man = 认识一个年轻男人 | 11/11 | (b) drills 认识 "know (a person)" | keep | 0 |
| S0404L01 | shouldn't expect = 不应该指望 | 9/10 | (b) drills 指望 | keep | 0 |
| S0426L01 | love each other = 彼此相爱 | 9/9 | (b) drills 彼此 with other verbs (了解, 帮助) | keep | 0 |
| S0508L02 | how you're going to pay = 你怎么付钱 | 9/9 | (b) drills (怎么)付钱 | keep | 0 |
| S0511L04 | everyone in the office = 办公室里的每个人 | 5/6 | (b) drills 每个人. B02 is the whole LEGO. | keep | 0 |
| S0514L02 | that perfect house = 那所完美的房子 | 9/10 | (b) in intent: the measure word 所. (c) in form: **所 with no noun** ("她买了一所", "那所很好") is incomplete Chinese. | **delete B01 "所"**; B02, B03, U01–U06 → add **房子** ("a house / 一所房子", "she bought a house / 她买了一所房子", "she lives in that house / 她住在那所房子里", …). 房子 is in the LEGO. | 223 |
| S0527L03 | told me that funny story = 给我讲了那个有趣的故事 | 8/9 | (b) drills 讲(故事) | keep | 0 |
| S0589L01 | just seen = 刚看到 | 7/8 | (b) drills 刚 + verb | keep | 0 |
| S0623L03 | coffee or tea = 咖啡还是茶 | 9/9 | (b) **Kai's example**: 还是 in questions, practised with other words. The seed is played in S0623L04U01. Small (c): U04's English "which one do you want?" doesn't match "这个还是那个". | keep. **S0623L03U04 known → "do you want this one or that one?"** (English clip only). | 33 |
| S0624L01 | yes, that would be great = 好的，那太好了 | 8/9 | (b) drills 好的，… replies. B02 is the LEGO. | keep | 0 |
| S0625L01 | to drink something = 喝点什么 | 8/9 | (b) drills (一)点. (c) B01, a bare "点", means nothing on its own, and U06 "给我一点那个" is unnatural. | **delete S0625L01B01, S0625L01U06**; keep 6 | 0 |
| S0627L01 | your coffee is ready = 你的咖啡好了 | 7/8 | (b) drills 好了 = ready | keep | 0 |
| S0642L01 | how do you feel madam? = 您现在感觉怎么样，女士 | 9/9 | (b) drills polite 您 + 女士/先生. 感觉怎么样 is said in 18 other rows, including S0642L03/L04. | keep | 0 |
| S0644L02 | could you say that sir? = 先生，您能再说一遍吗 | 8/9 | (b) drills the counter 遍. *Note:* "once = 一遍 / 一次" is card 11's pair, so it's left for that table. | keep | 0 |
| S0649L01 | are you ready sir? = 先生，您准备好了吗 | 8/9 | (b) drills 准备好了 | keep | 0 |
| S0651L01 | what do you think madam? = 女士，您觉得怎么样？ | 9/10 | (b) drills 觉得怎么样. (c) B03's English "does she think it's good?" doesn't match. | keep. **S0651L01B03 known → "what does she think?"** | 20 |

**Chinese totals:** 19 LEGOs. 16 kept; 2 baskets rebuilt (council, that house); 2 English prompts fixed. **14 rows rewritten, 5 deleted, 2 English-only fixes, about 500 characters.** Nothing collides with running jobs (#304·AO touches 2 zho rows, neither of them here).

**Recommendation for Kai (Y/N):** keep 16 of the 19 baskets, including 咖啡还是茶, which teaches 还是 with other words. Fix the 2 baskets that drill a bare 市 and a bare 所, which Chinese can't stand alone, and correct 2 English prompts. About 500 characters.

## 4. Arabic (ara_for_eng): 16 LEGOs, 119 rows (was 18 / 135)

**Why.** Here the gap is **mostly the detector, not the course** (d). The Arabic rows contain the LEGO in a correctly inflected or differently vowelled form: هادِئاً for the LEGO هادئ after يكون; indicative تُفَكِّرُ for the LEGO's subjunctive تُفَكِّرَ; أحد unvowelled for أَحَدٌ; the LEGO's attached فَـ "then" missing in S0490. Where the rows do drill one part of the LEGO, they drill the new form, case (b): لو + كنت for counterfactuals, ما + verb, polite يمكنكَ / سيّدتي. The rows were built on 24–25 February (seeds 34–202) and 10–11 June (seeds 419–659). There is no re-cut, but three rows are wrong.

| LEGO | known = target | flagged | cause | proposal | chars |
|---|---|---|---|---|---|
| S0034L02 | quiet = هادئ | 6/6 | (d) The rows say هادِئاً, the LEGO with the accusative ending that يكون requires. The detector misses it, and the untaught-word scan wrongly flags the same rows ("taught at 361"). | keep. **All 6 are in #309·AO's Arabic list**; tell #309 this is a false positive. | — |
| S0091L02 | to think quickly = أَنْ تُفَكِّرَ بِسُرْعَةٍ | 7/8 | (b) U02–U05 practise "أَنْ تُفَكِّرَ + another complement", which is the subjunctive after أن and is good. U01 is the seed. | keep | 0 |
| S0152L03 | if I had known = لَوْ عَرَفْتُ | 8/8 | (b) **model case**: drills counterfactual لو with كنت / كان. (c) U03 "أَظُنُّ أَنَّ ذٰلِكَ لَمْ يَحْدُث لَوْ…" says "it didn't happen" where it means "it wouldn't have happened" (Arabic needs لَما حَدَثَ). | **delete S0152L03U03**; keep 7 | 0 |
| S0202L01 | nobody was = لَمْ يَكُنْ أَحَدٌ | 8/9 | (b) drills أحد (anyone / nobody). U04 is the whole LEGO, unvowelled. | keep | 0 |
| S0419L01 | if they want = إِذا أَرادوا | 8/8 | (b) drills أرادوا أن + verb. (d) **S0419L03 is the same LEGO a second time** (same known and target in one seed). Not part of this card; worth a later look. | keep | 0 |
| S0424L01 | everybody's time = وَقْتَ الجَميعِ | 7/8 | (b) drills الجميع. B02 is the LEGO. | keep | 0 |
| S0451L01 | what they wanted = ما أَرادوا | 8/8 | (b) drills ما + verb ("what they know / want / think") | keep. U01 (قالوه) is **in #309·AO's list**. | 0 |
| S0490L01 | I will never trust anyone = فَلَنْ أَثِقَ بِأَحَدٍ أَبَداً | 7/7 | (d) Every row contains "لَنْ أَثِقَ بِأَحَدٍ أَبَداً". Only the clitic فَـ "then", which belongs to the seed sentence, is missing. (c) U01 adds الآن ("now") that the English doesn't have; U02 says هُنا ("here") for English "again". | **delete S0490L01U01, S0490L01U02**. Each would duplicate B02/B03 once cleaned. Keep 5. | 0 |
| S0627L01 | your coffee is ready = قَهْوَتُكَ جاهِزَةٌ | 8/9 | (b) drills جاهزة. U06 is the seed. | keep | 0 |
| S0630L01 | can I have = يُمْكِنُني الحُصولُ | 8/8 | (b) drills يمكنني أن + verb | keep | 0 |
| S0642L01, S0644L01, S0645L01, S0646L01, S0651L01, S0659L01 | …madam / …sir / could you all… | 8, 7, 7, 7, 7, 8 | (b) **the model case**: feminine تَشْعُرينَ / تَظُنّينَ, polite يمكنكَ, and plural يمكنكم, practised with other words. The address سيّدي / سيّدتي is said by the seed row in each basket. | keep | 0 |

**Arabic totals:** 16 LEGOs. All 16 baskets kept; **3 wrong rows deleted; 0 characters**. 7 rows are in #309·AO's scope and left alone: S0034L02 ×6 and S0451L01U01.

**Recommendation for Kai (Y/N):** keep all 16 Arabic baskets. Most "missing LEGO" hits are the detector misreading Arabic endings and vowels. Delete 3 rows that say the wrong thing. 0 characters.

## 5. French (fra_for_eng): 13 LEGOs, 105 rows (was 13 / 79; the extra rows are the 3 Dec copy counting S0251/S0396 in full)

**Why.** Six of the 13 are **elision that the detector can't see** (d): the rows say "de / que / l'argent / l'homme / qu'elle", and the LEGO is written "d' / qu' / argent / homme / que". These rows contain their LEGO. The other 7 are the usual case (b), drilling the LEGO's new word (prêts, connaît, gentil, seul, devine, cela, qu'en pensez-vous). They were built on 11 February and 23 May, and each LEGO is unchanged since 6 August. **No re-cut.** A few rows are wrong French, including the same connaître/savoir slip as Kai's Spanish example.

| LEGO | known = target | flagged | cause | proposal | chars |
|---|---|---|---|---|---|
| S0103L01 | we're not trying to = nous n'essayons pas d' | 9/10 | (d) elision: the rows say "pas de + verb" | keep | 0 |
| S0105L01 | that is why = c'est pour cela qu' | 10/11 | (d) elision: "que je / que nous" | keep | 0 |
| S0195L01 | money = argent | 10/10 | (d) "l'argent / d'argent" | keep | 0 |
| S0226L01 | man = homme | 9/10 | (d) "l'homme" | keep | 0 |
| S0251L03 | until after = avant qu' | 10/11 | (d) elision. Card 9 already covers B03 and U05, which say the opposite of their English. | keep. **B03 and U05 are left to card 9.** | 0 |
| S0396L06 | until = jusqu'à ce que | 8/8 | (d) "jusqu'à ce qu'elle / qu'il" | keep | 0 |
| S0431L03 | they're not ready yet = ils ne sont pas encore prêts | 6/7 | (b) drills prêts. U01 is the LEGO. | keep | 0 |
| S0472L01 | we don't know the facts = on ne connaît pas les faits | 9/10 | (b) drills "on ne connaît pas + noun". (c) **B03, U01 "on ne connaît pas ce qui est…" should use savoir**, the same slip as Kai's conoce/sabe example. | **delete S0472L01B03, S0472L01U01**; keep 8 | 0 |
| S0478L03 | such a kind heart = un cœur si gentil | 7/8 | (b) drills (si / très) gentil | keep | 0 |
| S0481L01 | the only real hope = le seul vrai espoir | 8/9 | (b) drills le seul. (c) **B01 "seul ça", B03 "seul là" aren't French** (it would be "seulement"). | **delete S0481L01B01, S0481L01B03**; keep 7 | 0 |
| S0527L04 | guess who = devine qui | 7/8 | (b) drills devine. (c) U03 "guess already / devine déjà" and U04 "guess again now" mean nothing. | **U03 → "guess who is here / devine qui est ici"; U04 → "guess who said that / devine qui a dit ça"** | 110 |
| S0644L01 | could you say that sir? = pourriez-vous dire cela monsieur ? | 8/9 | (b) drills cela. (c) B03 "oui cela c'est ce que je veux" is ungrammatical. | **delete S0644L01B03**; keep 8 | 0 |
| S0651L01 | what do you think madam? = qu'en pensez-vous madame ? | 4/5 | (b) drills qu'en pensez-vous. (c) B02 and U04 say "madam" in English, but the French has no madame. *Judgement:* "qu'en … de cela" doubles up "en" and "de cela", but it's common spoken French, and with only 5 rows the basket can't lose them. | **known-only fixes:** B02 → "what do you think about this?", U04 → "what do you think about this idea?" | 63 |

**French totals:** 13 LEGOs. All 13 baskets kept; **5 wrong rows deleted, 2 rewritten, 2 English prompts fixed. About 170 characters.** No row is owned by #308·AO, which handles pouvez-vous / savait / compris in seeds 181–208.

**Recommendation for Kai (Y/N):** keep all 13 French baskets. Six are the detector missing l' / d' / qu' elision. Delete 5 rows that aren't good French, and fix 2 rows and 2 English prompts. About 170 characters.

---

Tooling and per-row plan data (for the later APPLY job): `ops/310-p17-baskets/` on branch `cs/310-card-7-p17-baskets-diagnose-why-`. `plan/<course>.py` holds the ops; `bin/check.py <course>` re-checks them against a fresh dump.
