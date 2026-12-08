# fra_for_zho fix plan: five families (cs #519, under #494·AQ)

**Y/N: apply this plan to fra_for_zho?** It changes **508 rows** (2 of them are LEGO-known fixes and 1 is a grown LEGO), deletes **85**, moves **23**, keeps **7**, adds **0 new LEGOs** (it grows S0026L03 instead), and removes **58 stray tiles**. That is **10,936 Cartesia chars** for audio to be re-said: French 9,429 + Chinese 1,507. The 3 LEGO intros are re-cut and costed separately. Nothing has been applied. The rows were read from the nightly QA copy ssi_copy_20261207t033000z, which matches 3 Dec: 298 seeds, 615 LEGOs, 5,770 rows, 4,211 played.

Each family can also be answered on its own (a Y/N per family below). There are 4 small sub-questions at the end.

| family | what | changed | deleted | moved | kept | chars |
|---|---|---|---|---|---|---|
| F1 | vraiment in the French, not in the Chinese | 353 | 18 | 0 | 4 | 9,291 |
| F2 | Chinese in French word order | 143 | 5 | 0 | 0 | 1,355 |
| F3 | seeds 1–30 use words taught later in the same seed + stray tiles | 0 | 57 | 23 | 1 | 86 |
| F4 | être / quoi / facile / question used before taught | 4 | 4 | 0 | 2 | 142 |
| F5 | Chinese and French say different things | 8 | 1 | 0 | 0 | 62 |

**Audio now:** every French clip on a row whose French is re-said is **Azure** (Celeste + Henri, 357 rows). Of the rows whose Chinese is re-said, **100 have an Azure Xiaochen known clip**; the rest are already Cartesia f9a4b3a6. All re-renders would be Cartesia, queued as an audio pass, not rendered here. Costs come from text length, not a dry run.

**Floors (P30):** no basket drops to zero real rows. 11 baskets that meet the floor today would fall below it (THIN is reported, never blocking): S0001L02 (1B/5U → 0B/1U), S0005L01 (3B/5U → 1B/5U), S0007L02 (3B/5U → 1B/5U), S0007L03 (3B/5U → 2B/5U), S0022L02 (3B/5U → 1B/0U), S0023L02 (3B/5U → 2B/5U), S0026L02 (3B/5U → 3B/4U), S0027L01 (3B/5U → 3B/4U), S0027L02 (3B/5U → 1B/0U), S0092L02 (3B/5U → 3B/4U), S0107L01 (3B/5U → 2B/5U). Two of them, S0022L02 and S0027L02, plus S0017L02 which is already thin, end with **0 USE rows**, so they want new USE rows written from what is taught by then. That is a follow-up, not part of this cost. 167 other touched baskets are already under the floor today and the plan does not make them worse in kind.

## Y/N per family and why

- **F1: Y/N?** vraiment = 真的 is taught at S0117L02. In these rows the French says "really" and the Chinese doesn't, which breaks ZUT: one known prompt must give one target form. **Fix:** take vraiment out of the French and re-say only the French. **Delete** a row where, once stripped, both sides match another played row ("?" kept: twins merge only if both sides match). **Keep** the 4 S0248 rows, where vraiment is inside the LEGO chunk, and the 32 rows whose Chinese already has 真/确实/肯定. 2 rows get their own wording: S0197L02U03 *j'aimerais être professeur*, because "être comme professeur" is not French; and S0282L01B02, whose Chinese 当然没问题 becomes 今天没问题 to match *aujourd'hui*.
- **F2: Y/N?** Chinese puts time words (今天, 现在, 此刻) after the subject and before the verb. It also puts coverb phrases (和/跟 + person, 用 + language) before the verb. Duration goes after the verb, or the verb is copied (他念书念了三个钟头). Sources: Li & Thompson, *Mandarin Chinese: A Functional Reference Grammar* (1981), ch. 9 on coverbs and §11 on time and duration; Yip & Rimmington, *Chinese: A Comprehensive Grammar* (2004), on time expressions and coverbs. **Fix:** reorder only the Chinese and re-say only the Chinese; the French is untouched. Rows that F3 deletes are counted once, in F3. 5 rows are deleted: 3 whose French is broken (S0007L02B02/B04, L03B01) and 2 that become twins once reordered.
- **F3: Y/N?** P1 (HARD) says no word may be used before it is taught. In seeds 1–30, the rows of the first LEGOs use words that the same seed teaches only in a later LEGO. **Fix:** **move** a row to the LEGO that teaches its last word, if it is not a twin there; otherwise **delete** it. 5 moved rows get their Chinese brought in line on the way. **Tiles:** 58 component tiles split the whole seed sentence rather than the LEGO, for example S0001L01 je veux carrying 说/和/现在. Delete them (0 chars). Kept as correct: S0003L02C02, S0026L01C01, S0029L01C01, and every ne…pas split and elision. Each LEGO whose tiles change gets its intro checked in the same pass (O13).
- **F4: Y/N?** Your 3 Dec rule is that an untaught word becomes a LEGO at the earliest seed whose sentence has it. **être:** the seed 26 sentence has *…l'impression d'être presque prêt à partir*. Grow **S0026L03** to *d'être presque prêt à partir* (L27); this makes S0106, S0115 and S0137 legal. Its knock-ons: S0026L03B03 *je suis presque prêt…* no longer holds the LEGO, so it is deleted; S0026L02U03 is a twin of S0026L03U01, so it is deleted. **quoi:** no seed sentence before 258 has quoi, so its 3 rows are deleted, and each already has a qu'est-ce que twin or a sibling. **facile** at S0063L01U05 becomes *utile*, which is learned inside the chunk c'est utile at S0028L01 (P2). **question:** never taught, because S0190L02 and S0202L04 are not new. S0190L01U05 becomes *je te pose ça parce que…*.
- **F5: Y/N?** ZUT means the Chinese must say what the French says. 8 rows plus 2 LEGO knowns. While reading, I found the LEGO knowns **S0227L01 东西 = cet homme**, where 东西 means "thing", and **S0064L02 不难 = facile**. The first is plainly wrong. The second makes 不是不难 = n'est pas facile ("not not-hard"). Both are LEGO-known fixes with an intro re-cut. The pair 我想继续学法语 → je veux / j'aimerais is ruled as a delete of the L02 twin, and the seed's mapping 我想继续 = j'aimerais continuer is kept. Kept as designed: 慢一点 = un peu plus lentement / plus lentement, because 一点 is the normal Chinese comparative; 你想去哪里 → où tu veux aller / où est-ce que tu veux aller, which are register variants under two different LEGOs; and the verb-form pairs (知道 savoir/savons, 忙 occupé/occupée, etc.).

## Sub-questions (one word each)

1. **Seed 92 known**: should 我想继续做这个一会儿 become 我想继续做这个**做**一会儿? That is the verb-copy order for duration, and it matches the S0092L05 rows in F2. It costs about 12 known chars and is not in the total. Y/N.
2. **S0039L01 我是 = je suis**: Chinese doesn't say 我是 + adjective (我是好的 is a calque). F2 rewords the S0039 rows to 我今天很好 and similar, so they no longer contain the LEGO known 我是. Should the LEGO known become 我 (+很)? That means re-cutting the intro. Y/N.
3. **S0042 过去开始 = je commençais**: 过去 here is a calque of the imperfect. F2 fixes only the word order. Should the LEGO known become 那时开始? 那时 is untaught on the known side, which is a controlled language. Y/N.
4. **S0117 seed known 肯定 vs LEGO 真的 = vraiment**: should the seed say 真的 too? Y/N.

## Mention only (not costed)
- S0007 *aussi fort que possible* is an anglicism ("as hard as possible"). The usual French is *autant que possible* or *de toutes mes forces*. It runs through the S0007 rows.
- S0122L02B03 uses *s'est passé* before S0214 teaches it.
- S0090L01 好 = *ce serait* is a loose LEGO known.
- Among played rows there are 64 more vraiment rows under LEGOs that aren't new. They never play, so they are out of scope.

### F1: vraiment out of the French

Subtotal: 353 change, 18 delete, 4 keep · **9,291 chars** (known 5 + target 9,286)

| row | now: known → target | fix | canon | knock-on | chars | clip now |
|---|---|---|---|---|---|---|
| S0117L03U01 | 上次很有意思。 → la dernière fois c'était vraiment intéressant | change; target → la dernière fois c'était intéressant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 36 | Az Celeste, Az Henri |
| S0117L03U04 | 这次比上次好多了。 → cette fois c'est vraiment mieux que la dernière fois | change; target → cette fois c'est mieux que la dernière fois — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 43 | Az Celeste, Az Henri |
| S0117L03U05 | 我这次应付得很好。 → je me débrouille vraiment bien cette fois | change; target → je me débrouille bien cette fois — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 32 | Az Celeste, Az Henri |
| S0117L04U03 | 上次我们聊天的时候很有意思。 → la dernière fois que nous nous sommes parlé c'était vraiment intéressant | change; target → la dernière fois que nous nous sommes parlé c'était intéressant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 63 | Az Celeste, Az Henri |
| S0121L03U02 | 你的汽车很好。 → ta voiture est vraiment bien | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0121L03B03 after the edit (both sides match) | K2/ZUT fail→pass | S0121L03B03 | 0 | — |
| S0121L03U05 | 你的汽车很奇怪。 → ta voiture est vraiment bizarre | change; target → ta voiture est bizarre — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 22 | Az Celeste, Az Henri |
| S0121L05U01 | 你不喜欢那样做？ → tu n'aimes pas vraiment faire ça? | change; target → tu n'aimes pas faire ça? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0122L01U04 | 这开始好像很重要了。 → ça commence à sembler vraiment important | change; target → ça commence à sembler important — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 31 | Az Celeste, Az Henri |
| S0124L01B03 | 我以为这很重要 → je pensais que c'était vraiment important | change; target → je pensais que c'était important — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 32 | Az Celeste, Az Henri |
| S0127L01U04 | 我很高兴能见你。 → je suis vraiment content de te voir | change; target → je suis content de te voir — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0128L02B02 | 你像某人 → tu ressembles vraiment | change; target → tu ressembles — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 13 | Az Celeste, Az Henri |
| S0132L01B02 | 很有趣 → vraiment passionnant | change; target → passionnant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 11 | Az Celeste, Az Henri |
| S0132L01U01 | 这很有趣！ → c'est vraiment passionnant | change; target → c'est passionnant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 17 | Az Celeste, Az Henri |
| S0132L01U02 | 这不是很有趣。 → ce n'est pas vraiment passionnant | change; target → ce n'est pas passionnant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0132L01U03 | 我以为这会很有趣。 → je pensais que ce serait vraiment passionnant | change; target → je pensais que ce serait passionnant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 36 | Az Celeste, Az Henri |
| S0132L01U04 | 那比这有趣多了。 → c'était vraiment plus passionnant que ça | change; target → c'était plus passionnant que ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 31 | Az Celeste, Az Henri |
| S0132L03U01 | 她当时说这很有趣。 → elle disait que c'était vraiment passionnant | change; target → elle disait que c'était passionnant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 35 | Az Celeste, Az Henri |
| S0132L03U02 | 她一直在说这个很好。 → elle disait vraiment que c'était bien | change; target → elle disait que c'était bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0133L01U01 | 人们说这很有趣。 → on dit que c'est vraiment passionnant | change; target → on dit que c'est passionnant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0133L01U02 | 人们都想好好说法语。 → on veut vraiment bien parler français | change; target → on veut bien parler français — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0133L01U04 | 人们说这很好。 → on dit vraiment que c'est bien | change; target → on dit que c'est bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 21 | Az Celeste, Az Henri |
| S0133L01U05 | 大家都在做类似的事。 → on fait vraiment quelque chose de similaire | change; target → on fait quelque chose de similaire — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 34 | Az Celeste, Az Henri |
| S0133L02U01 | 人们一直在学新词。 → on apprend vraiment beaucoup de nouveaux mots | change; target → on apprend beaucoup de nouveaux mots — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 36 | Az Celeste, Az Henri |
| S0133L02U04 | 人们很容易就学了。 → on apprend vraiment facilement | change; target → on apprend facilement — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 21 | Az Celeste, Az Henri |
| S0133L02U05 | 他已经学了很多了。 → il apprend vraiment beaucoup maintenant | change; target → il apprend beaucoup maintenant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 30 | Az Celeste, Az Henri |
| S0133L05U02 | 一起做这件事很好。 → c'est vraiment bien de faire ça ensemble | change; target → c'est bien de faire ça ensemble — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 31 | Az Celeste, Az Henri |
| S0133L05U03 | 一起比一个人好。 → c'est vraiment mieux de travailler ensemble | change; target → c'est mieux de travailler ensemble — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 34 | Az Celeste, Az Henri |
| S0133L05U04 | 一起做比较容易。 → c'est vraiment plus facile de faire ça ensemble | change; target → c'est plus facile de faire ça ensemble — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 38 | Az Celeste, Az Henri |
| S0134L01U01 | 那不是问题。 → ce n'est vraiment pas un problème | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0134L01B03 after the edit (both sides match) | K2/ZUT fail→pass | S0134L01B03 | 0 | — |
| S0134L01U02 | 这是个问题。 → c'est vraiment un problème | change; target → c'est un problème — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 17 | Az Celeste, Az Henri |
| S0134L01U03 | 我有一个问题。 → j'ai vraiment un problème | change; target → j'ai un problème — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 16 | Az Celeste, Az Henri |
| S0134L01U05 | 这不是问题。 → ce n'est vraiment pas un problème du tout | change; target → ce n'est pas un problème du tout — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 32 | Az Celeste, Az Henri |
| S0135L01U01 | 你觉得那很好吗？ → tu penses que c'est vraiment bien? | change; target → tu penses que c'est bien? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 25 | Az Celeste, Az Henri |
| S0135L01U02 | 你觉得这有趣吗？ → tu penses que c'est vraiment passionnant? | change; target → tu penses que c'est passionnant? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 32 | Az Celeste, Az Henri |
| S0135L01U04 | 你觉得我做得好吗？ → tu penses vraiment que je me débrouille bien? | change; target → tu penses que je me débrouille bien? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 36 | Az Celeste, Az Henri |
| S0135L01U05 | 你觉得那是好主意吗？ → tu penses que c'est vraiment une bonne idée? | change; target → tu penses que c'est une bonne idée? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 35 | Az Celeste, Az Henri |
| S0135L01U08 | 你觉得这个怎么样？ → qu'est-ce que tu vraiment en penses ? | change; target → qu'est-ce que tu en penses ? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0135L01U09 | 我想知道你觉得怎么样。 → je veux vraiment savoir ce que tu en penses | change; target → je veux savoir ce que tu en penses — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 34 | Az Celeste, Az Henri |
| S0135L01U10 | 你觉得这很重要吗？ → tu penses vraiment que c'est bien ? | change; target → tu penses que c'est bien ? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0136L01U02 | 我想给他说。 → je veux vraiment lui dire | change; target → je veux lui dire — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 16 | Az Celeste, Az Henri |
| S0136L01U04 | 我不想给她说。 → je ne veux pas vraiment lui dire | change; target → je ne veux pas lui dire — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0136L02U01 | 她是我的朋友。 → elle est vraiment mon amie | change; target → elle est mon amie — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 17 | Az Celeste, Az Henri |
| S0136L02U02 | 她是我的一个好朋友。 → c'est vraiment mon amie | change; target → c'est mon amie — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 14 | Az Celeste, Az Henri |
| S0136L02U04 | 我朋友很好。 → mon amie est vraiment bien | change; target → mon amie est bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 17 | Az Celeste, Az Henri |
| S0136L02U05 | 她是一个很好的朋友。 → elle est vraiment une bonne amie | change; target → elle est une bonne amie — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0137L01U01 | 这不是完美的。 → ce n'est vraiment pas parfait | change; target → ce n'est pas parfait — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0138L01U02 | 他是我的一个好朋友。 → c'est vraiment mon ami | change; target → c'est mon ami — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 13 | Az Celeste, Az Henri |
| S0138L01U03 | 我的朋友想见你。 → mon ami voulait vraiment te voir | change; target → mon ami voulait te voir — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0138L01U04 | 我的朋友很好。 → mon ami est vraiment bien | change; target → mon ami est bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 16 | Az Celeste, Az Henri |
| S0138L01U05 | 我的朋友是个好人。 → mon ami est vraiment quelqu'un de bien | change; target → mon ami est quelqu'un de bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0139L01U01 | 我很抱歉。 → je suis vraiment désolé | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0139L01B02 after the edit (both sides match) | K2/ZUT fail→pass | S0139L01B02 | 0 | — |
| S0139L01U02 | 我很抱歉我不能帮你。 → je suis désolé de ne pas vraiment pouvoir t'aider | change; target → je suis désolé de ne pas pouvoir t'aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 40 | Az Celeste, Az Henri |
| S0139L01U03 | 我很抱歉这么说。 → je suis vraiment désolé de dire ça | change; target → je suis désolé de dire ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 25 | Az Celeste, Az Henri |
| S0139L01U04 | 我很抱歉。这不是我的错。 → je suis désolé, mais ce n'est vraiment pas moi | change; target → je suis désolé, mais ce n'est pas moi — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 37 | Az Celeste, Az Henri |
| S0139L02U02 | 我不想不得不走。 → je ne veux pas vraiment devoir partir | change; target → je ne veux pas devoir partir — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0139L02U04 | 我很抱歉不得不这样说。 → je suis vraiment désolé de devoir dire ça | change; target → je suis désolé de devoir dire ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 32 | Az Celeste, Az Henri |
| S0140L01U01 | 你在试着说法语吗？ → tu essaies vraiment de parler français? | change; target → tu essaies de parler français? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 30 | Az Celeste, Az Henri |
| S0140L01U02 | 我不知道你在试着给我看什么。 → je ne sais pas vraiment ce que tu essaies de me montrer | change; target → je ne sais pas ce que tu essaies de me montrer — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 46 | Az Celeste, Az Henri |
| S0143L01U01 | 我们在聊法语。 → nous parlions vraiment de français | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0143L01B03 after the edit (both sides match) | K2/ZUT fail→pass | S0143L01B03 | 0 | — |
| S0143L01U02 | 我们在聊这件事。 → nous parlions vraiment de ça | change; target → nous parlions de ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 19 | Az Celeste, Az Henri |
| S0143L01U03 | 我知道我们在聊什么。 → je sais vraiment ce dont nous parlions | change; target → je sais ce dont nous parlions — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0143L01U04 | 我们在聊你在做什么。 → nous parlions vraiment de ce que tu faisais | change; target → nous parlions de ce que tu faisais — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 34 | Az Celeste, Az Henri |
| S0144L01U01 | 我醒来了。 → je me suis vraiment réveillé | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0144L01B02 after the edit (both sides match) | K2/ZUT fail→pass | S0144L01B02 | 0 | — |
| S0144L01U04 | 我太早醒来了。 → je me suis vraiment réveillé trop tôt | change; target → je me suis réveillé trop tôt — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0145L01U01 | 你不高兴了吗？ → tu n'es plus vraiment content? | change; target → tu n'es plus content? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 21 | Az Celeste, Az Henri |
| S0145L01U03 | 你不再满意了吗？ → tu n'es vraiment plus content de ça? | change; target → tu n'es plus content de ça? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 27 | Az Celeste, Az Henri |
| S0147L01U01 | 她曾经很好。 → elle a été vraiment très bien | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0147L01B03 after the edit (both sides match) | K2/ZUT fail→pass | S0147L01B03 | 0 | — |
| S0147L01U02 | 她曾经对我很好。 → elle a été vraiment très bien avec moi | change; target → elle a été très bien avec moi — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0147L01U03 | 他曾经是朋友。 → il a été vraiment mon ami | change; target → il a été mon ami — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 16 | Az Celeste, Az Henri |
| S0147L01U04 | 这曾经是个好主意。 → ça a été vraiment une bonne idée | change; target → ça a été une bonne idée — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0147L01U05 | 这曾经很好。 → ça a été vraiment bien | change; target → ça a été bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 13 | Az Celeste, Az Henri |
| S0147L02B03 | 她很好 → vraiment très gentille | change; target → très gentille — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 13 | Az Celeste, Az Henri |
| S0147L02U01 | 她很好！ → elle a été vraiment très gentille! | change; target → elle a été très gentille! — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 25 | Az Celeste, Az Henri |
| S0147L02U02 | 她一直很好。 → elle a été vraiment gentille avec moi | change; target → elle a été gentille avec moi — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0147L02U05 | 她以前对我很好。 → elle a été vraiment si gentille | change; target → elle a été si gentille — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 22 | Az Celeste, Az Henri |
| S0147L03U04 | 她说了很多。 → elle m'a vraiment beaucoup dit | change; target → elle m'a beaucoup dit — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 21 | Az Celeste, Az Henri |
| S0147L03U05 | 她对我说了很好的话。 → elle m'a dit quelque chose de vraiment bien | change; target → elle m'a dit quelque chose de bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 34 | Az Celeste, Az Henri |
| S0147L04U01 | 她看到我了。 → elle m'a vraiment vu | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0147L04B02 after the edit (both sides match) | K2/ZUT fail→pass | S0147L04B02 | 0 | — |
| S0147L04U04 | 她看到我工作了。 → elle m'a vu vraiment travailler | change; target → elle m'a vu travailler — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 22 | Az Celeste, Az Henri |
| S0147L04U05 | 她看到我做的事了。 → elle m'a vu vraiment faire quelque chose | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0147L04U02 after the edit (both sides match) | K2/ZUT fail→pass | S0147L04U02 | 0 | — |
| S0147L05U01 | 我感觉紧张。 → je me sens vraiment nerveux | change; target → je me sens nerveux — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 18 | Az Celeste, Az Henri |
| S0147L05U03 | 我不想感觉紧张。 → je ne veux pas vraiment me sentir nerveux | change; target → je ne veux pas me sentir nerveux — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 32 | Az Celeste, Az Henri |
| S0147L05U05 | 紧张了很难说话。 → c'est vraiment difficile de parler quand je me sens nerveux | change; target → c'est difficile de parler quand je me sens nerveux — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 50 | Az Celeste, Az Henri |
| S0148L01U01 | 他很有耐心。 → il était vraiment très patient | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0148L01B03 after the edit (both sides match) | K2/ZUT fail→pass | S0148L01B03 | 0 | — |
| S0148L01U03 | 我很有耐心。 → je suis vraiment très patient | change; target → je suis très patient — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0148L01U04 | 他以前很有耐心。 → il était vraiment très patient avec moi | change; target → il était très patient avec moi — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 30 | Az Celeste, Az Henri |
| S0149L01U01 | 所以这很好。 → donc c'est vraiment bien | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0149L01B03 after the edit (both sides match) | K2/ZUT fail→pass | S0149L01B03 | 0 | — |
| S0149L01U02 | 所以我很高兴。 → donc je suis vraiment content | change; target → donc je suis content — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0149L01U03 | 所以这对我来说很好。 → donc c'est vraiment bien pour moi | change; target → donc c'est bien pour moi — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0149L01U04 | 所以我想做这个。 → donc je veux vraiment faire ça | change; target → donc je veux faire ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 21 | Az Celeste, Az Henri |
| S0149L02U01 | 我希望这很好。 → j'espère vraiment que c'est bien | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0149L02B03 after the edit (both sides match) | K2/ZUT fail→pass | S0149L02B03 | 0 | — |
| S0149L02U03 | 我希望这是对的。 → j'espère vraiment que c'est vraiment bien | change; target → j'espère que c'est bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0149L02U05 | 我希望这会成功。 → j'espère vraiment que ça va bien | change; target → j'espère que ça va bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0149L03U01 | 你会很快完成。 → tu finiras vraiment bientôt | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0149L03B02 after the edit (both sides match) | K2/ZUT fail→pass | S0149L03B02 | 0 | — |
| S0149L03U03 | 我希望你完成这个。 → j'espère vraiment que tu finiras ça | change; target → j'espère que tu finiras ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0149L03U05 | 你很快会完成。 → tu finiras vraiment très bientôt | change; target → tu finiras très bientôt — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0150L01B03 | 你叫什么名字 → tu t'appelles vraiment | change; target → tu t'appelles — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 13 | Az Celeste, Az Henri |
| S0150L01U03 | 你能告诉我你叫什么吗？ → tu peux me dire comment tu t'appelles vraiment ? | change; target → tu peux me dire comment tu t'appelles ? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 39 | Az Celeste, Az Henri |
| S0150L01U04 | 你叫什么？ → comment tu t'appelles vraiment ? | change; target → comment tu t'appelles ? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0155L01U02 | 我需要几分钟。 → j'ai vraiment besoin de quelques minutes | change; target → j'ai besoin de quelques minutes — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 31 | Az Celeste, Az Henri |
| S0155L01U04 | 只要几分钟就好了。 → c'est vraiment quelques minutes de plus | change; target → c'est quelques minutes de plus — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 30 | Az Celeste, Az Henri |
| S0155L01U05 | 就几分钟。 → c'est vraiment juste quelques minutes | change; target → c'est juste quelques minutes — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0155L02U01 | 不介意等待几分钟。 → vraiment pas d'attendre quelques minutes | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0155L02B03 after the edit (both sides match) | K2/ZUT fail→pass | S0155L02B03 | 0 | — |
| S0155L02U02 | 等待很难。 → c'est vraiment difficile d'attendre | change; target → c'est difficile d'attendre — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0155L02U03 | 我需要等待几分钟。 → j'ai besoin vraiment d'attendre quelques minutes | change; target → j'ai besoin d'attendre quelques minutes — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 39 | Az Celeste, Az Henri |
| S0155L02U04 | 等待几分钟不难。 → ce n'est vraiment pas difficile d'attendre quelques minutes | change; target → ce n'est pas difficile d'attendre quelques minutes — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 50 | Az Celeste, Az Henri |
| S0155L02U05 | 等待几分钟是好的。 → c'est vraiment bien d'attendre quelques minutes demain matin | change; target → c'est bien d'attendre quelques minutes demain matin — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 51 | Az Celeste, Az Henri |
| S0156L01U01 | 我想去。 → je veux vraiment aller | change; target → je veux aller — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 13 | Az Celeste, Az Henri |
| S0156L01U02 | 你想去哪里？ → où tu veux vraiment aller ? | change; target → où tu veux aller ? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 18 | Az Celeste, Az Henri |
| S0156L01U03 | 今晚你想去哪里？ → où tu veux vraiment aller ce soir ? | change; target → où tu veux aller ce soir ? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0156L01U05 | 我喜欢去。 → j'aime vraiment aller | change; target → j'aime aller — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 12 | Az Celeste, Az Henri |
| S0156L02U05 | 我喜欢去饭店。 → j'aime vraiment aller au restaurant | change; target → j'aime aller au restaurant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0157L01U01 | 我能够做。 → je pourrai vraiment faire ça | change; target → je pourrai faire ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 19 | Az Celeste, Az Henri |
| S0157L01U02 | 我不能够做这个。 → je ne pourrai pas vraiment faire ça | change; target → je ne pourrai pas faire ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0157L01U03 | 我不能够帮你。 → je ne pourrai pas vraiment t'aider | change; target → je ne pourrai pas t'aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 25 | Az Celeste, Az Henri |
| S0157L01U04 | 我不能够说完。 → je ne pourrai pas vraiment finir de parler | change; target → je ne pourrai pas finir de parler — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 33 | Az Celeste, Az Henri |
| S0157L01U05 | 我不能够回答你。 → je ne pourrai pas vraiment répondre | change; target → je ne pourrai pas répondre — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0157L02U01 | 你会准备好的。 → tu vas vraiment être prêt | change; target → tu vas être prêt — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 16 | Az Celeste, Az Henri |
| S0157L02U02 | 我会很高兴的。 → je vais vraiment être content | change; target → je vais être content — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0157L02U03 | 我不能够准备好。 → je ne pourrai pas vraiment être prêt | change; target → je ne pourrai pas être prêt — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 27 | Az Celeste, Az Henri |
| S0157L02U04 | 我不能够那么高兴。 → je ne pourrai pas vraiment être heureux | change; target → je ne pourrai pas être heureux — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 30 | Az Celeste, Az Henri |
| S0157L02U05 | 下个月会好的。 → ça va vraiment être bien le mois prochain | change; target → ça va être bien le mois prochain — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 32 | Az Celeste, Az Henri |
| S0158L01U01 | 我们说吧！ → vraiment parlons ! | change; target → parlons ! — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 9 | Az Celeste, Az Henri |
| S0158L01U02 | 我们说说吧。 → vraiment parlons encore | change; target → parlons encore — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 14 | Az Celeste, Az Henri |
| S0158L01U03 | 我们多说。 → vraiment parlons plus souvent | change; target → parlons plus souvent — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0158L01U04 | 我们一起说。 → vraiment parlons ensemble | change; target → parlons ensemble — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 16 | Az Celeste, Az Henri |
| S0158L01U05 | 我们说说。 → vraiment parlons de ça | change; target → parlons de ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 13 | Az Celeste, Az Henri |
| S0160L01U03 | 你知道这个词怎么说吗？ → tu sais vraiment comment on dit ce mot ? | change; target → tu sais comment on dit ce mot ? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 31 | Az Celeste, Az Henri |
| S0160L01U04 | 这个词很重要。 → c'est vraiment un mot important | change; target → c'est un mot important — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 22 | Az Celeste, Az Henri |
| S0160L01U05 | 这个词很难说。 → ce n'est vraiment pas facile de dire ce mot | change; target → ce n'est pas facile de dire ce mot — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 34 | Az Celeste, Az Henri |
| S0161L01U02 | 你能给我那本书吗？ → tu peux vraiment me donner ce livre ? | change; target → tu peux me donner ce livre ? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0161L01U03 | 这本书很好。 → c'est vraiment bien ce livre | change; target → c'est bien ce livre — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 19 | Az Celeste, Az Henri |
| S0161L01U04 | 我想要那本书。 → je veux vraiment ce livre | change; target → je veux ce livre — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 16 | Az Celeste, Az Henri |
| S0161L01U05 | 你能给我一本书吗？ → tu peux vraiment me donner un livre ? | change; target → tu peux me donner un livre ? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0161L02U02 | 星期天早上很好。 → c'est vraiment bien dimanche matin | change; target → c'est bien dimanche matin — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 25 | Az Celeste, Az Henri |
| S0161L02U05 | 星期天我想给你那本书。 → je veux vraiment te donner ce livre dimanche | change; target → je veux te donner ce livre dimanche — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 35 | Az Celeste, Az Henri |
| S0164L01B03 | 非常有意思的书 → vraiment très intéressant | change; target → très intéressant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 16 | Az Celeste, Az Henri |
| S0164L01U01 | 一本有意思的书！ → un livre vraiment intéressant | change; target → un livre intéressant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0164L01U04 | 你喜欢有意思的书吗？ → tu aimes vraiment un livre intéressant ? | change; target → tu aimes un livre intéressant ? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 31 | Az Celeste, Az Henri |
| S0164L01U05 | 法语书很有意思。 → un livre en français est vraiment intéressant | change; target → un livre en français est intéressant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 36 | Az Celeste, Az Henri |
| S0166L01U02 | 这不少见。 → ce n'est vraiment pas inhabituel | change; target → ce n'est pas inhabituel — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0166L01U03 | 这很少见。 → c'est vraiment très inhabituel | change; target → c'est très inhabituel — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 21 | Az Celeste, Az Henri |
| S0166L01U04 | 那挺少见的。 → je pense que c'est vraiment inhabituel | change; target → je pense que c'est inhabituel — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0167L01U02 | 你需要做什么？ → qu'est-ce que tu as vraiment besoin de faire ? | change; target → qu'est-ce que tu as besoin de faire ? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 37 | Az Celeste, Az Henri |
| S0167L01U03 | 明天下午你有什么需要？ → tu as vraiment besoin de faire quelque chose demain après-midi ? | change; target → tu as besoin de faire quelque chose demain après-midi ? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 55 | Az Celeste, Az Henri |
| S0167L01U04 | 我需要明天下午做这个。 → j'ai vraiment besoin de faire ça demain après-midi | change; target → j'ai besoin de faire ça demain après-midi — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 41 | Az Celeste, Az Henri |
| S0168L01U01 | 我想帮忙。 → je veux vraiment aider | change; target → je veux aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 13 | Az Celeste, Az Henri |
| S0168L01U02 | 我不能帮忙了。 → je ne pourrai pas vraiment aider | change; target → je ne pourrai pas aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0168L01U03 | 我以后能帮忙。 → je pourrai vraiment aider plus tard | change; target → je pourrai aider plus tard — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0168L01U05 | 你也想帮忙吗？ → tu veux vraiment aider ? | change; target → tu veux aider ? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 15 | Az Celeste, Az Henri |
| S0168L01U06 | 我明天来帮忙。 → je pourrai vraiment aider demain | change; target → je pourrai aider demain — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0168L02U01 | 我想来。 → je veux vraiment venir | change; target → je veux venir — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 13 | Az Celeste, Az Henri |
| S0168L02U02 | 我能来帮忙。 → je pourrai vraiment venir aider | change; target → je pourrai venir aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 22 | Az Celeste, Az Henri |
| S0168L02U03 | 我不能来了。 → je ne pourrai pas vraiment venir aider | change; target → je ne pourrai pas venir aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0168L02U04 | 我以后来帮你。 → je pourrai vraiment venir aider plus tard | change; target → je pourrai venir aider plus tard — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 32 | Az Celeste, Az Henri |
| S0168L02U05 | 你也来帮忙了吗？ → tu vas vraiment venir aider? | change; target → tu vas venir aider? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 19 | Az Celeste, Az Henri |
| S0168L03U02 | 然后我来。 → et ensuite vraiment je pourrai venir | change; target → et ensuite je pourrai venir — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 27 | Az Celeste, Az Henri |
| S0168L03U03 | 然后我能来帮你。 → ensuite vraiment je pourrai venir aider | change; target → ensuite je pourrai venir aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 30 | Az Celeste, Az Henri |
| S0168L03U04 | 然后以后来。 → ensuite je pourrai vraiment venir plus tard | change; target → ensuite je pourrai venir plus tard — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 34 | Az Celeste, Az Henri |
| S0168L03U05 | 然后来帮忙吧。 → ensuite vraiment je pourrai aider | change; target → ensuite je pourrai aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0171L01U02 | 你想让我帮你吗？ → tu veux vraiment que je t'aide ? | change; target → tu veux que je t'aide ? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0171L02U03 | 我在找这个。 → je veux vraiment chercher ça | change; target → je veux chercher ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 19 | Az Celeste, Az Henri |
| S0172L01U02 | 这非常有帮助。 → c'est vraiment très utile | change; target → c'est très utile — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 16 | Az Celeste, Az Henri |
| S0172L01U03 | 那很有帮助。 → ce serait vraiment très utile | change; target → ce serait très utile — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0172L01U04 | 这对我很有帮助。 → c'est vraiment très utile pour moi | change; target → c'est très utile pour moi — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 25 | Az Celeste, Az Henri |
| S0172L01U05 | 这不是很有帮助。 → ce n'est vraiment pas très utile | change; target → ce n'est pas très utile — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0173L01U02 | 我想自己来。 → je veux vraiment être tout seul | change; target → je veux être tout seul — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 22 | Az Celeste, Az Henri |
| S0173L01U03 | 他自己做了。 → il a vraiment tout fait seul | change; target → il a tout fait seul — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 19 | Az Celeste, Az Henri |
| S0173L02U04 | 我自己会做的。 → je vais vraiment me débrouiller | change; target → je vais me débrouiller — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 22 | Az Celeste, Az Henri |
| S0173L02U05 | 不用帮我，我自己能行。 → je vais vraiment me débrouiller tout seul | change; target → je vais me débrouiller tout seul — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 32 | Az Celeste, Az Henri |
| S0175L01U02 | 你想做什么？ → qu'est-ce que tu veux vraiment faire ? | change; target → qu'est-ce que tu veux faire ? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0175L01U03 | 星期天早上你想做什么？ → qu'est-ce que tu veux faire vraiment dimanche matin ? | change; target → qu'est-ce que tu veux faire dimanche matin ? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 44 | Az Celeste, Az Henri |
| S0175L01U04 | 我不知道你想做什么。 → je ne sais pas vraiment ce que tu veux faire | change; target → je ne sais pas ce que tu veux faire — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 35 | Az Celeste, Az Henri |
| S0176L01U01 | 我问他是否想来。 → je vais vraiment lui demander s'il veut venir | change; target → je vais lui demander s'il veut venir — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 36 | Az Celeste, Az Henri |
| S0176L01U02 | 我问他是否想帮忙。 → je vais vraiment lui demander s'il veut aider | change; target → je vais lui demander s'il veut aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 36 | Az Celeste, Az Henri |
| S0176L02U02 | 他将能够完成。 → il pourra vraiment finir ça | change; target → il pourra finir ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 18 | Az Celeste, Az Henri |
| S0176L02U03 | 我问他是否将能够来。 → je vais lui demander s'il pourra vraiment venir | change; target → je vais lui demander s'il pourra venir — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 38 | Az Celeste, Az Henri |
| S0176L02U04 | 他将能够帮我们。 → il pourra vraiment nous aider | change; target → il pourra nous aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0176L02U05 | 他将能够做到这个。 → il pourra vraiment faire ça bien | change; target → il pourra faire ça bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0176L02U06 | 她明天将能够来。 → elle pourra vraiment venir demain | change; target → elle pourra venir demain — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0176L03U02 | 明年会更好。 → l'année prochaine va vraiment être mieux | change; target → l'année prochaine va être mieux — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 31 | Az Celeste, Az Henri |
| S0176L03U03 | 他明年将能够帮忙。 → il pourra vraiment aider l'année prochaine | change; target → il pourra aider l'année prochaine — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 33 | Az Celeste, Az Henri |
| S0176L03U04 | 明年我们一起做。 → l'année prochaine on va vraiment faire ça ensemble | change; target → l'année prochaine on va faire ça ensemble — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 41 | Az Celeste, Az Henri |
| S0177L01U02 | 她想去餐厅。 → elle veut vraiment aller au restaurant | change; target → elle veut aller au restaurant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0177L01U03 | 我想去见朋友。 → je vais vraiment aller voir mon ami | change; target → je vais aller voir mon ami — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0177L01U04 | 你想去哪里？ → où est-ce que tu veux vraiment aller? | change; target → où est-ce que tu veux aller? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0177L01U05 | 我们想一起去。 → on veut vraiment aller ensemble | change; target → on veut aller ensemble — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 22 | Az Celeste, Az Henri |
| S0178L01U02 | 我以前没有时间做。 → je n'avais vraiment pas le temps de faire ça | change; target → je n'avais pas le temps de faire ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 35 | Az Celeste, Az Henri |
| S0178L01U03 | 我以前没有说。 → je n'avais vraiment pas dit ça | change; target → je n'avais pas dit ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 21 | Az Celeste, Az Henri |
| S0178L01U04 | 我以前没有很多时间。 → je n'avais vraiment pas beaucoup de temps | change; target → je n'avais pas beaucoup de temps — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 32 | Az Celeste, Az Henri |
| S0181L01U01 | 我必须去工作。 → je dois vraiment aller travailler | change; target → je dois aller travailler — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0181L01U02 | 我必须学习。 → je dois vraiment apprendre ça | change; target → je dois apprendre ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0181L01U03 | 我必须离开了。 → je dois vraiment partir maintenant | change; target → je dois partir maintenant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 25 | Az Celeste, Az Henri |
| S0181L01U04 | 我必须说一些事情。 → je dois vraiment dire quelque chose | change; target → je dois dire quelque chose — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0181L01U05 | 我必须帮你。 → je dois vraiment t'aider | change; target → je dois t'aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 15 | Az Celeste, Az Henri |
| S0181L02U01 | 我必须带他去。 → je dois vraiment emmener mon ami | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0181L02B02 after the edit (both sides match) | K2/ZUT fail→pass | S0181L02B02 | 0 | — |
| S0181L02U03 | 你能带他去吗？ → tu peux vraiment emmener mon ami? | change; target → tu peux emmener mon ami? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0181L02U04 | 你要带谁去？ → qui est-ce que tu vas vraiment emmener? | change; target → qui est-ce que tu vas emmener? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 30 | Az Celeste, Az Henri |
| S0181L02U05 | 她要带朋友去。 → elle va vraiment emmener son ami | change; target → elle va emmener son ami — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0181L03U01 | 我必须带妈妈去。 → je dois vraiment emmener ma mère | change; target → je dois emmener ma mère — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0181L03U02 | 我妈妈很好。 → ma mère est vraiment très bien | change; target → ma mère est très bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 21 | Az Celeste, Az Henri |
| S0181L03U03 | 我妈妈想来。 → ma mère veut vraiment venir | change; target → ma mère veut venir — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 18 | Az Celeste, Az Henri |
| S0181L03U04 | 我妈妈会来。 → ma mère va vraiment venir bientôt | change; target → ma mère va venir bientôt — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0181L03U05 | 我要带妈妈去。 → j'aimerais vraiment emmener ma mère | change; target → j'aimerais emmener ma mère — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0181L04U01 | 她在朋友家。 → elle est vraiment chez mon ami | change; target → elle est chez mon ami — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 21 | Az Celeste, Az Henri |
| S0181L04U02 | 我想去朋友家。 → j'aimerais vraiment aller chez mon ami | change; target → j'aimerais aller chez mon ami — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0181L04U04 | 她在妈妈家。 → elle est vraiment chez ma mère | change; target → elle est chez ma mère — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 21 | Az Celeste, Az Henri |
| S0181L05U02 | 我必须去看医生。 → je dois vraiment aller chez le médecin | change; target → je dois aller chez le médecin — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0181L05U03 | 我明天去看医生。 → je vais vraiment aller chez le médecin demain | change; target → je vais aller chez le médecin demain — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 36 | Az Celeste, Az Henri |
| S0181L05U04 | 医生说没问题。 → le médecin a vraiment dit que ça va bien | change; target → le médecin a dit que ça va bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 31 | Az Celeste, Az Henri |
| S0181L05U05 | 我必须带她去看医生。 → je dois vraiment emmener ma mère chez le médecin | change; target → je dois emmener ma mère chez le médecin — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 39 | Az Celeste, Az Henri |
| S0182L01U01 | 你看到我的钥匙了吗？ → est-ce que tu as vraiment vu mes clés? | change; target → est-ce que tu as vu mes clés? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0182L01U02 | 我的钥匙在哪里？ → où sont vraiment mes clés? | change; target → où sont mes clés? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 17 | Az Celeste, Az Henri |
| S0182L01U04 | 我有我的钥匙。 → j'ai vraiment mes clés avec moi | change; target → j'ai mes clés avec moi — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 22 | Az Celeste, Az Henri |
| S0182L01U05 | 她有我的钥匙吗？ → elle a vraiment mes clés avec elle? | change; target → elle a mes clés avec elle? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0182L02U02 | 我在某处见过他。 → j'ai vraiment vu mon ami quelque part | change; target → j'ai vu mon ami quelque part — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0182L02U03 | 我在某处见过她。 → j'ai vraiment vu mon amie quelque part | change; target → j'ai vu mon amie quelque part — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0182L02U05 | 你在某处看到过这个吗？ → est-ce que tu as vraiment vu ça quelque part? | change; target → est-ce que tu as vu ça quelque part? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 36 | Az Celeste, Az Henri |
| S0183L02U02 | 我没有看到它们。 → je ne les ai vraiment pas vues | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0183L02B03 after the edit (both sides match) | K2/ZUT fail→pass | S0183L02B03 | 0 | — |
| S0183L02U03 | 你看到它们了吗？ → est-ce que tu les as vraiment vues? | change; target → est-ce que tu les as vues? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0183L02U04 | 她已经看到它们了。 → elle les a vraiment vues | change; target → elle les a vues — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 15 | Az Celeste, Az Henri |
| S0184L01U02 | 我在办公室。 → je suis vraiment au bureau | change; target → je suis au bureau — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 17 | Az Celeste, Az Henri |
| S0184L01U03 | 她在办公室工作。 → elle travaille vraiment au bureau | change; target → elle travaille au bureau — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0184L01U05 | 我在办公室看到我的钥匙了。 → j'ai vraiment vu mes clés au bureau | change; target → j'ai vu mes clés au bureau — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0185L01U05 | 我以为你留下了它们。 → je pense que tu les as vraiment laissées | change; target → je pense que tu les as laissées — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 31 | Az Celeste, Az Henri |
| S0187L01U02 | 目前这很好。 → c'est vraiment très bien pour l'instant | change; target → c'est très bien pour l'instant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 30 | Az Celeste, Az Henri |
| S0187L01U03 | 目前我还好。 → je suis vraiment bien pour l'instant | change; target → je suis bien pour l'instant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 27 | Az Celeste, Az Henri |
| S0187L01U04 | 目前就这样吧。 → c'est vraiment comme ça pour l'instant | change; target → c'est comme ça pour l'instant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0187L01U05 | 目前我很满意。 → je suis vraiment content pour l'instant | change; target → je suis content pour l'instant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 30 | Az Celeste, Az Henri |
| S0189L01U03 | 我也觉得这是个好主意。 → je pense que c'est vraiment une bonne idée | change; target → je pense que c'est une bonne idée — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 33 | Az Celeste, Az Henri |
| S0189L01U04 | 你有个好主意。 → tu as vraiment une bonne idée | change; target → tu as une bonne idée — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0189L01U05 | 这是个非常好的主意。 → c'est vraiment une très bonne idée | change; target → c'est une très bonne idée — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 25 | Az Celeste, Az Henri |
| S0192L01U02 | 我现在很忙。 → je suis vraiment occupé pour l'instant | change; target → je suis occupé pour l'instant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0192L01U03 | 我们都很忙。 → on est vraiment très occupé | change; target → on est très occupé — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 18 | Az Celeste, Az Henri |
| S0192L01U04 | 他明天很忙。 → il est vraiment occupé demain | change; target → il est occupé demain — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0192L01U05 | 我下午很忙。 → je suis vraiment occupé cet après-midi | change; target → je suis occupé cet après-midi — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0192L01U06 | 他这星期很忙。 → il est vraiment occupé cette semaine | change; target → il est occupé cette semaine — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 27 | Az Celeste, Az Henri |
| S0195L01U01 | 他在找钱。 → il essaie vraiment de trouver l'argent | change; target → il essaie de trouver l'argent — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0195L01U02 | 我没有钱。 → je n'ai vraiment pas l'argent | change; target → je n'ai pas l'argent — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0195L01U03 | 我需要钱。 → j'ai vraiment besoin de l'argent | change; target → j'ai besoin de l'argent — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0195L01U04 | 你有钱吗？ → est-ce que tu as vraiment l'argent? | change; target → est-ce que tu as l'argent? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0195L03U01 | 我的书在桌子上。 → mon livre est vraiment sur la table | change; target → mon livre est sur la table — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0195L03U02 | 我在桌子上留下了东西。 → j'ai vraiment laissé quelque chose sur la table | change; target → j'ai laissé quelque chose sur la table — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 38 | Az Celeste, Az Henri |
| S0195L03U03 | 她在桌子上留下了东西。 → elle a vraiment laissé quelque chose sur la table | change; target → elle a laissé quelque chose sur la table — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 40 | Az Celeste, Az Henri |
| S0195L03U04 | 我看到桌子上有东西。 → j'ai vraiment vu quelque chose sur la table | change; target → j'ai vu quelque chose sur la table — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 34 | Az Celeste, Az Henri |
| S0195L03U05 | 他把钱留在桌子上了。 → il a vraiment laissé l'argent sur la table | change; target → il a laissé l'argent sur la table — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 33 | Az Celeste, Az Henri |
| S0196L01U02 | 你听说过吗？ → est-ce que tu as vraiment entendu ça? | change; target → est-ce que tu as entendu ça? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0196L01U04 | 她听到了一个好主意。 → elle a vraiment entendu une bonne idée | change; target → elle a entendu une bonne idée — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0196L01U05 | 我听到了他说的话。 → j'ai vraiment entendu ce qu'il a dit | change; target → j'ai entendu ce qu'il a dit — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 27 | Az Celeste, Az Henri |
| S0197L01U01 | 我的儿子很好。 → mon fils est vraiment très bien | change; target → mon fils est très bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 22 | Az Celeste, Az Henri |
| S0197L01U02 | 我的儿子来了。 → mon fils va vraiment venir | change; target → mon fils va venir — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 17 | Az Celeste, Az Henri |
| S0197L01U04 | 她的儿子很好。 → son fils est vraiment très bien | change; target → son fils est très bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 22 | Az Celeste, Az Henri |
| S0197L01U05 | 我的儿子正在学习。 → mon fils apprend vraiment bien | change; target → mon fils apprend bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 21 | Az Celeste, Az Henri |
| S0197L02U03 | 我想当老师。 → j'aimerais vraiment être comme professeur | change; target → j'aimerais être professeur — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0197L02U05 | 我的儿子想当老师。 → mon fils veut vraiment travailler comme professeur | change; target → mon fils veut travailler comme professeur — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 41 | Az Celeste, Az Henri |
| S0198L01U01 | 我女儿很好。 → ma fille est vraiment très bien | change; target → ma fille est très bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 22 | Az Celeste, Az Henri |
| S0198L01U02 | 我女儿正在学习。 → ma fille apprend vraiment bien | change; target → ma fille apprend bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 21 | Az Celeste, Az Henri |
| S0198L01U03 | 我女儿工作很努力。 → ma fille travaille vraiment très bien | change; target → ma fille travaille très bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0198L01U04 | 我女儿想来。 → ma fille veut vraiment venir | change; target → ma fille veut venir — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 19 | Az Celeste, Az Henri |
| S0198L01U05 | 儿子和女儿都很好。 → mon fils et ma fille sont vraiment très bien | change; target → mon fils et ma fille sont très bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 35 | Az Celeste, Az Henri |
| S0198L02U02 | 她在政府工作。 → elle travaille vraiment pour la mairie | change; target → elle travaille pour la mairie — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0198L02U03 | 他在政府工作。 → il travaille vraiment pour la mairie | change; target → il travaille pour la mairie — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 27 | Az Celeste, Az Henri |
| S0198L02U04 | 我去市政厅了。 → j'ai vraiment été à la mairie | change; target → j'ai été à la mairie — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0198L02U05 | 我们去市政厅了。 → on a vraiment été à la mairie | change; target → on a été à la mairie — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0201L02U03 | 她想知道发生了什么。 → elle voulait vraiment savoir ce qui allait se passer | change; target → elle voulait savoir ce qui allait se passer — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 43 | Az Celeste, Az Henri |
| S0202L01U03 | 没有人帮我们。 → personne ne voulait vraiment aider | change; target → personne ne voulait aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 25 | Az Celeste, Az Henri |
| S0202L01U04 | 没有人想去。 → personne ne voulait vraiment y aller | change; target → personne ne voulait y aller — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 27 | Az Celeste, Az Henri |
| S0202L01U05 | 没有人等着。 → personne ne voulait vraiment attendre | change; target → personne ne voulait attendre — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0202L03U01 | 我不确定。 → je ne suis vraiment pas sûr | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0010L01B01 after the edit (both sides match) | K2/ZUT fail→pass | S0010L01B01 | 0 | — |
| S0202L03U02 | 没有人确定。 → personne n'était vraiment sûr | change; target → personne n'était sûr — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0202L03U03 | 他不确定。 → il n'était vraiment pas sûr | change; target → il n'était pas sûr — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 18 | Az Celeste, Az Henri |
| S0203L01U01 | 你会怎么做？ → qu'est-ce que tu ferais vraiment? | change; target → qu'est-ce que tu ferais? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0203L02U02 | 我以前曾经请过你。 → je te demandais vraiment | change; target → je te demandais — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 15 | Az Celeste, Az Henri |
| S0203L02U04 | 我请你等一下。 → je te demandais vraiment d'attendre un peu | change; target → je te demandais d'attendre un peu — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 33 | Az Celeste, Az Henri |
| S0203L03U04 | 他们想帮我。 → ils veulent vraiment m'aider | change; target → ils veulent m'aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 19 | Az Celeste, Az Henri |
| S0203L03U05 | 她知道怎么帮我。 → elle savait vraiment comment m'aider | change; target → elle savait comment m'aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 27 | Az Celeste, Az Henri |
| S0204L01U01 | 我想让她帮你处理一切。 → je voulais vraiment qu'elle t'aide à t'occuper | change; target → je voulais qu'elle t'aide à t'occuper — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 37 | Az Celeste, Az Henri |
| S0204L01U02 | 她来帮你处理这件事。 → elle veut vraiment t'aider à t'occuper de ça | change; target → elle veut t'aider à t'occuper de ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 35 | Az Celeste, Az Henri |
| S0204L01U03 | 你需要处理那件事。 → tu dois vraiment t'occuper de ça | change; target → tu dois t'occuper de ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0204L01U05 | 她知道怎么帮你处理。 → elle savait vraiment comment t'aider à t'occuper | change; target → elle savait comment t'aider à t'occuper — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 39 | Az Celeste, Az Henri |
| S0204L02U03 | 你能处理安排吗？ → tu peux vraiment t'occuper des arrangements? | change; target → tu peux t'occuper des arrangements? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 35 | Az Celeste, Az Henri |
| S0205L02U02 | 我在试着说那个词。 → j'essayais vraiment de dire le mot | change; target → j'essayais de dire le mot — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 25 | Az Celeste, Az Henri |
| S0205L02U03 | 我在试着帮你。 → j'essayais vraiment de t'aider | change; target → j'essayais de t'aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 21 | Az Celeste, Az Henri |
| S0205L02U05 | 我在试着说这话。 → j'essayais vraiment de parler | change; target → j'essayais de parler — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0206L01U01 | 我喜欢有机会说话。 → j'aime vraiment avoir l'occasion de parler | change; target → j'aime avoir l'occasion de parler — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 33 | Az Celeste, Az Henri |
| S0206L01U04 | 我们有机会了。 → on a vraiment l'occasion maintenant | change; target → on a l'occasion maintenant — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0206L01U05 | 我喜欢有机会练习。 → j'aime vraiment avoir l'occasion de m'entraîner | change; target → j'aime avoir l'occasion de m'entraîner — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 38 | Az Celeste, Az Henri |
| S0206L02U02 | 我想练习说法语。 → je veux vraiment m'entraîner à parler | change; target → je veux m'entraîner à parler — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0206L02U05 | 我想和你一起练习。 → je veux vraiment m'entraîner à parler avec toi | change; target → je veux m'entraîner à parler avec toi — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 37 | Az Celeste, Az Henri |
| S0208L01U02 | 我不知道怎么说。 → je ne sais pas vraiment comment le dire | change; target → je ne sais pas comment le dire — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 30 | Az Celeste, Az Henri |
| S0208L01U03 | 你知道怎么说吗？ → tu sais vraiment comment le dire? | change; target → tu sais comment le dire? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0208L01U04 | 我想知道怎么说。 → je voulais vraiment te demander comment le dire | change; target → je voulais te demander comment le dire — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 38 | Az Celeste, Az Henri |
| S0208L01U05 | 她不知道怎么说。 → elle ne savait vraiment pas comment le dire | change; target → elle ne savait pas comment le dire — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 34 | Az Celeste, Az Henri |
| S0209L01U01 | 他们想开会。 → ils veulent vraiment se réunir | change; target → ils veulent se réunir — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 21 | Az Celeste, Az Henri |
| S0209L01U02 | 我们需要花时间开会。 → on veut vraiment passer du temps à se réunir | change; target → on veut passer du temps à se réunir — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 35 | Az Celeste, Az Henri |
| S0209L01U03 | 他们想花更多时间开会。 → ils veulent vraiment passer plus de temps à se réunir | change; target → ils veulent passer plus de temps à se réunir — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 44 | Az Celeste, Az Henri |
| S0209L01U04 | 我们来开会吧。 → on veut vraiment se réunir ensemble | change; target → on veut se réunir ensemble — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0209L02U02 | 我们一起工作。 → on travaille vraiment en groupe | change; target → on travaille en groupe — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 22 | Az Celeste, Az Henri |
| S0209L02U04 | 我们想一起开会。 → on veut vraiment se réunir en groupe | change; target → on veut se réunir en groupe — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 27 | Az Celeste, Az Henri |
| S0209L02U05 | 她喜欢和大家一起开会。 → elle veut vraiment se réunir en groupe | change; target → elle veut se réunir en groupe — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0210L01U01 | 他们觉得这很好。 → ils pensent vraiment que c'est bien | change; target → ils pensent que c'est bien — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0210L01U02 | 他们觉得我们需要这样。 → ils pensent vraiment que nous avons besoin | change; target → ils pensent que nous avons besoin — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 33 | Az Celeste, Az Henri |
| S0210L01U03 | 他们觉得这很重要。 → ils pensent vraiment que c'est important | change; target → ils pensent que c'est important — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 31 | Az Celeste, Az Henri |
| S0210L01U04 | 他们觉得这没问题。 → ils pensent vraiment que ça va | change; target → ils pensent que ça va — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 21 | Az Celeste, Az Henri |
| S0210L01U05 | 他们觉得我们做好了。 → ils pensent vraiment que nous avons bien fait | change; target → ils pensent que nous avons bien fait — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 36 | Az Celeste, Az Henri |
| S0210L02U02 | 我们需要讨论这个。 → nous avons vraiment besoin de discuter du problème | change; target → nous avons besoin de discuter du problème — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 41 | Az Celeste, Az Henri |
| S0210L02U03 | 他们想讨论。 → ils veulent vraiment discuter du problème | change; target → ils veulent discuter du problème — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 32 | Az Celeste, Az Henri |
| S0210L02U04 | 我想讨论这个。 → je veux vraiment discuter du problème | change; target → je veux discuter du problème — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0212L01U03 | 她来请求帮助了。 → elle voulait vraiment demander de l'aide | change; target → elle voulait demander de l'aide — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 31 | Az Celeste, Az Henri |
| S0212L01U05 | 他也想要帮助。 → il voulait vraiment aussi demander de l'aide | change; target → il voulait aussi demander de l'aide — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 35 | Az Celeste, Az Henri |
| S0213L01U01 | 我们不知道。 → nous ne savons vraiment pas | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0213L01B02 after the edit (both sides match) | K2/ZUT fail→pass | S0213L01B02 | 0 | — |
| S0213L01U02 | 我们不知道他们想什么。 → nous ne savons vraiment pas ce qu'ils veulent | change; target → nous ne savons pas ce qu'ils veulent — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 36 | Az Celeste, Az Henri |
| S0213L01U04 | 我们不知道怎么说。 → nous ne savons vraiment pas comment le dire | change; target → nous ne savons pas comment le dire — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 34 | Az Celeste, Az Henri |
| S0213L01U05 | 我们不知道他们在想什么。 → nous ne savons vraiment pas ce qu'ils pensent | change; target → nous ne savons pas ce qu'ils pensent — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 36 | Az Celeste, Az Henri |
| S0213L02U03 | 他们在试着帮我们。 → ils essaient vraiment de nous aider | change; target → ils essaient de nous aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0213L02U04 | 他们在试着解释。 → ils essaient vraiment d'expliquer | change; target → ils essaient d'expliquer — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0213L02U05 | 他们一直在试着。 → ils essaient vraiment de faire ça | change; target → ils essaient de faire ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0214L02U02 | 我过得很好。 → j'ai vraiment passé un bon moment | change; target → j'ai passé un bon moment — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0214L02U03 | 她过得开心了。 → elle a vraiment passé un bon moment | change; target → elle a passé un bon moment — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0214L02U04 | 我们过得好。 → on a vraiment passé un bon moment | change; target → on a passé un bon moment — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0214L02U05 | 你和她过得好。 → tu as vraiment passé un bon moment avec elle | change; target → tu as passé un bon moment avec elle — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 35 | Az Celeste, Az Henri |
| S0214L03U02 | 我喜欢周末。 → j'aime vraiment le week-end | change; target → j'aime le week-end — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 18 | Az Celeste, Az Henri |
| S0214L03U04 | 她周末过得很好。 → elle a vraiment passé un bon moment le week-end | change; target → elle a passé un bon moment le week-end — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 38 | Az Celeste, Az Henri |
| S0214L03U05 | 我们周末很好。 → on a vraiment passé un bon moment le week-end | change; target → on a passé un bon moment le week-end — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 36 | Az Celeste, Az Henri |
| S0215L01U02 | 我昨晚出去了。 → je suis vraiment sorti hier soir | change; target → je suis sorti hier soir — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0215L01U03 | 他出去了。 → il est vraiment sorti | change; target → il est sorti — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 12 | Az Celeste, Az Henri |
| S0215L01U04 | 我们出去了。 → on est vraiment sorti ensemble | change; target → on est sorti ensemble — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 21 | Az Celeste, Az Henri |
| S0215L01U05 | 我晚上出去了。 → je suis vraiment sorti ce soir | delete — K2/ZUT: vraiment (真的, S0117L02) has no Chinese → twin of S0215L01B03 after the edit (both sides match) | K2/ZUT fail→pass | S0215L01B03 | 0 | — |
| S0216L01U04 | 我们见了几个朋友。 → on a vraiment vu quelques amis | change; target → on a vu quelques amis — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 21 | Az Celeste, Az Henri |
| S0216L01U05 | 你见了几个朋友吗？ → tu as vraiment vu quelques amis? | change; target → tu as vu quelques amis? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0217L01U01 | 我喝了一些。 → j'ai vraiment bu | change; target → j'ai bu — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 7 | Az Celeste, Az Henri |
| S0217L01U02 | 他喝了一些。 → il a vraiment bu | change; target → il a bu — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 7 | Az Celeste, Az Henri |
| S0217L01U03 | 她喝了吗？ → elle a vraiment bu? | change; target → elle a bu? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 10 | Az Celeste, Az Henri |
| S0217L01U04 | 我们喝了一些。 → on a vraiment bu | change; target → on a bu — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 7 | Az Celeste, Az Henri |
| S0217L01U05 | 你喝了吗？ → tu as vraiment bu? | change; target → tu as bu? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 9 | Az Celeste, Az Henri |
| S0217L02U01 | 我喝了一杯。 → j'ai vraiment bu un verre | change; target → j'ai bu un verre — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 16 | Az Celeste, Az Henri |
| S0217L02U02 | 他喝了一杯。 → il a vraiment bu un verre | change; target → il a bu un verre — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 16 | Az Celeste, Az Henri |
| S0217L02U03 | 一杯就够了。 → un verre c'est vraiment assez | change; target → un verre c'est assez — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0217L02U04 | 我再要一杯。 → je veux vraiment encore un verre | change; target → je veux encore un verre — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0217L02U05 | 你想要一杯吗？ → tu veux vraiment un verre? | change; target → tu veux un verre? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 17 | Az Celeste, Az Henri |
| S0217L03U01 | 我喝了一两杯。 → j'ai vraiment bu un verre ou deux | change; target → j'ai bu un verre ou deux — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0217L03U04 | 我需要一两杯。 → je veux vraiment un verre ou deux | change; target → je veux un verre ou deux — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0217L03U05 | 我们喝了一两杯。 → on a vraiment bu un verre ou deux | change; target → on a bu un verre ou deux — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0217L04U02 | 我要一杯水。 → je veux vraiment un verre d'eau | change; target → je veux un verre d'eau — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 22 | Az Celeste, Az Henri |
| S0217L04U03 | 他喝了一杯水。 → il a vraiment bu un verre d'eau | change; target → il a bu un verre d'eau — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 22 | Az Celeste, Az Henri |
| S0217L04U04 | 我们要几杯水。 → on veut vraiment un verre ou deux d'eau | change; target → on veut un verre ou deux d'eau — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 30 | Az Celeste, Az Henri |
| S0217L04U05 | 你要水吗？ → tu veux vraiment un verre d'eau? | change; target → tu veux un verre d'eau? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 23 | Az Celeste, Az Henri |
| S0218L01U04 | 我昨天没做什么。 → je n'ai vraiment pas fait grand-chose hier | change; target → je n'ai pas fait grand-chose hier — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 33 | Az Celeste, Az Henri |
| S0220L01U01 | 你看了吗？ → tu as vraiment regardé? | change; target → tu as regardé? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 14 | Az Celeste, Az Henri |
| S0220L01U02 | 我看了一点。 → j'ai vraiment regardé un peu | change; target → j'ai regardé un peu — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 19 | Az Celeste, Az Henri |
| S0220L01U03 | 她也看了。 → elle a vraiment regardé | change; target → elle a regardé — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 14 | Az Celeste, Az Henri |
| S0220L01U04 | 我们也看了。 → on a vraiment regardé | change; target → on a regardé — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 12 | Az Celeste, Az Henri |
| S0220L02U02 | 我看了一点电视。 → j'ai vraiment regardé un peu la télévision | change; target → j'ai regardé un peu la télévision — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 33 | Az Celeste, Az Henri |
| S0220L02U03 | 她看了电视。 → elle a vraiment regardé la télévision | change; target → elle a regardé la télévision — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 28 | Az Celeste, Az Henri |
| S0220L02U05 | 你昨晚看了电视吗？ → tu as vraiment regardé la télévision hier soir? | change; target → tu as regardé la télévision hier soir? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 38 | Az Celeste, Az Henri |
| S0223L01U02 | 他会问你一个问题。 → il va vraiment te demander quelque chose | change; target → il va te demander quelque chose — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 31 | Az Celeste, Az Henri |
| S0223L01U04 | 他会问你为什么。 → il va vraiment te demander pourquoi | change; target → il va te demander pourquoi — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0223L01U05 | 他会问你去哪里。 → il va vraiment te demander où aller | change; target → il va te demander où aller — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0225L01U03 | 他会给你时间的。 → il te donnerait vraiment le temps | change; target → il te donnerait le temps — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0225L01U04 | 他会给你更多的。 → il te donnerait vraiment plus | change; target → il te donnerait plus — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0225L01U05 | 他今天会给你。 → il te donnerait vraiment quelque chose aujourd'hui | change; target → il te donnerait quelque chose aujourd'hui — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 41 | Az Celeste, Az Henri |
| S0225L02U02 | 我想要一个答案。 → je veux vraiment une réponse | change; target → je veux une réponse — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 19 | Az Celeste, Az Henri |
| S0225L02U04 | 有没有答案？ → est-ce qu'il y a vraiment une réponse ? | change; target → est-ce qu'il y a une réponse ? — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 30 | Az Celeste, Az Henri |
| S0226L01U02 | 那个男人想帮我。 → l'homme veut vraiment m'aider | change; target → l'homme veut m'aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 20 | Az Celeste, Az Henri |
| S0227L01U02 | 这个男人想帮我。 → cet homme veut vraiment m'aider | change; target → cet homme veut m'aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 22 | Az Celeste, Az Henri |
| S0229L01U01 | 那个女人想帮你。 → cette femme veut vraiment t'aider | change; target → cette femme veut t'aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 24 | Az Celeste, Az Henri |
| S0229L01U02 | 那个女人在试着帮你。 → cette femme essaie vraiment de t'aider | change; target → cette femme essaie de t'aider — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 29 | Az Celeste, Az Henri |
| S0229L02U03 | 她会帮你做这件事。 → elle t'aiderait vraiment à faire ça | change; target → elle t'aiderait à faire ça — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 26 | Az Celeste, Az Henri |
| S0229L02U05 | 她今天会帮你。 → elle t'aiderait vraiment aujourd'hui | change; target → elle t'aiderait aujourd'hui — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 27 | Az Celeste, Az Henri |
| S0248L01B01 | 那部电影很差 → le film était vraiment nul | keep — vraiment is part of the LEGO chunk | K2/ZUT pass | — | 0 | — |
| S0248L01U01 | 我觉得那部电影很差 → je pensais que le film était vraiment nul | keep — vraiment is part of the LEGO chunk | K2/ZUT pass | — | 0 | — |
| S0248L01U02 | 我觉得那部电影昨晚很差 → je pensais que le film était vraiment nul hier soir | keep — vraiment is part of the LEGO chunk | K2/ZUT pass | — | 0 | — |
| S0248L02U01 | 我觉得那部电影很差，我想把钱要回来 → je pensais que le film était vraiment nul et je veux me faire rembourser | keep — vraiment is part of the LEGO chunk | K2/ZUT pass | — | 0 | — |
| S0281L03U04 | 我很快做完这本书。 → je finis ce livre vraiment vite | change; target → je finis ce livre vite — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 22 | Az Celeste, Az Henri |
| S0282L01B02 | 当然没问题 → vraiment il n'y a pas de problème aujourd'hui | change; known → 今天没问题; target → il n'y a pas de problème aujourd'hui — K2/ZUT: vraiment (真的, S0117L02) has no Chinese | K2/ZUT fail→pass | — | 41 | Az Celeste, Az Henri, Az Xiaochen |

### F2: Chinese word order

Subtotal: 143 change, 5 delete · **1,355 chars** (known 1,334 + target 21)

| row | now: known → target | fix | canon | knock-on | chars | clip now |
|---|---|---|---|---|---|---|
| S0002L01U02 | 我在试着学和你。 → j'essaie d'apprendre avec toi | change; known → 我在试着和你学 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 7 | Az Xiaochen |
| S0002L01U03 | 我在试着现在学。 → j'essaie d'apprendre maintenant | change; known → 我现在在试着学 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 7 | Az Xiaochen |
| S0002L01U04 | 我在试着学法语和你。 → j'essaie d'apprendre français avec toi | change; known → 我在试着和你学法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Ca c8e19bd30 |
| S0003L01B01 | 怎么现在说法语和你？ → comment parler français avec toi maintenant? | change; known → 怎么现在和你说法语？ — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Ca c8e19bd30 |
| S0004L01U02 | 怎么说一些东西和你？ → comment dire quelque chose avec toi ? | change; known → 怎么和你说一些东西？ — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Az Xiaochen |
| S0004L02B02 | 说用法语 → dire en français | change; known → 用法语说 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 4 | Ca c8e19bd30 |
| S0004L02B03 | 说一些东西用法语 → dire quelque chose en français | change; known → 用法语说一些东西 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Ca c8e19bd30 |
| S0004L02U01 | 我想说一些东西用法语。 → je veux dire quelque chose en français | change; known → 我想用法语说一些东西 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Ca c8e19bd30 |
| S0004L02U02 | 怎么说一些东西用法语？ → comment dire quelque chose en français ? | delete — reordered it would duplicate S0004L02U06 | known side natural Chinese fail→pass | — | 0 | — |
| S0004L02U03 | 我想现在说一些东西用法语。 → je veux dire quelque chose en français maintenant | change; known → 我现在想用法语说一些东西 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 12 | Ca c8e19bd30 |
| S0004L02U04 | 我想和你说一些东西用法语。 → je veux dire quelque chose en français avec toi | change; known → 我想用法语和你说一些东西 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 12 | Ca c8e19bd30 |
| S0004L02U05 | 我想尽量多说用法语。 → je veux parler en français le plus souvent possible | change; known → 我想尽量多用法语说 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Ca c8e19bd30 |
| S0005L01B04 | 我要尽量多说用法语 → je vais parler en français le plus souvent possible | change; known → 我要尽量多用法语说 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Ca c8e19bd30 |
| S0005L01U02 | 我要说一些东西用法语。 → je vais dire quelque chose en français | change; known → 我要用法语说一些东西 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Ca c8e19bd30 |
| S0005L01U04 | 我要现在说法语。 → je vais parler français maintenant | change; known → 我现在要说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 7 | Ca c8e19bd30 |
| S0005L02U02 | 我想练习说话用法语。 → je veux m'entraîner à parler en français | change; known → 我想用法语练习说话 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Ca c8e19bd30 |
| S0005L02U04 | 我要练习说话现在。 → je vais m'entraîner à parler maintenant | change; known → 我现在要练习说话 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0005L03B02 | 练习说话和别人用法语现在 → m'entraîner à parler en français avec quelqu'un d'autre maintenant | change; known → 现在用法语和别人练习说话 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 12 | Ca c8e19bd30 |
| S0005L03B03 | 说法语和别人尽量多 → parler français avec quelqu'un d'autre le plus souvent possible | change; known → 尽量多和别人说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Ca c8e19bd30 |
| S0005L03B04 | 说一些东西用法语和别人现在 → dire quelque chose en français avec quelqu'un d'autre maintenant | change; known → 现在用法语和别人说一些东西 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 13 | Ca c8e19bd30 |
| S0005L03U03 | 我想和别人说一些东西用法语。 → je veux dire quelque chose en français avec quelqu'un d'autre | change; known → 我想用法语和别人说一些东西 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 13 | Ca c8e19bd30 |
| S0006L01U02 | 我在试着记住用法语。 → j'essaie de me souvenir en français | change; known → 我在试着用法语记住 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Ca c8e19bd30 |
| S0006L01U03 | 我在试着记住和你。 → j'essaie de me souvenir avec toi | change; known → 我在试着和你一起记住 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Az Xiaochen |
| S0006L01U04 | 我在试着记住现在。 → j'essaie de me souvenir maintenant | change; known → 我现在在试着记住 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0006L02B02 | 记住一个词用法语和别人现在 → me souvenir d'un mot en français avec quelqu'un d'autre maintenant | change; known → 现在用法语和别人记住一个词 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 13 | Ca c8e19bd30 |
| S0006L02B03 | 想记住一个词用法语和你尽量多 → je veux me souvenir d'un mot en français avec toi le plus souvent possible | change; known → 想尽量多用法语和你记住一个词 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 14 | Ca c8e19bd30 |
| S0006L02B04 | 在试着记住一个词用法语现在和别人 → j'essaie de me souvenir d'un mot en français maintenant avec quelqu'un d'autre | change; known → 在试着现在用法语和别人记住一个词 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 16 | Ca c8e19bd30 |
| S0006L02U02 | 我想记住一个词用法语。 → je veux me souvenir d'un mot en français | change; known → 我想用法语记住一个词 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Ca c8e19bd30 |
| S0006L02U03 | 我想记住一个词和你。 → je veux me souvenir d'un mot avec toi | change; known → 我想和你一起记住一个词 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 11 | Az Xiaochen |
| S0006L02U04 | 我在试着记住一个词现在。 → j'essaie de me souvenir d'un mot maintenant | change; known → 我现在在试着记住一个词 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 11 | Az Xiaochen |
| S0006L02U05 | 我在试着记住一个词和你用法语。 → j'essaie de me souvenir d'un mot en français avec toi | change; known → 我在试着用法语和你一起记住一个词 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 16 | Ca c8e19bd30 |
| S0007L02B02 | 想尽量努力试说法语和别人现在 → je veux essayer aussi fort que possible parler français avec quelqu'un d'autre maintenant | delete — French broken (essayer … parler, no de) and Chinese garbled | known side natural Chinese fail→pass | — | 0 | — |
| S0007L02B03 | 想尽量努力练习说话用法语和你现在 → je veux m'entraîner à parler aussi fort que possible en français avec toi maintenant | change; known → 想现在尽量努力用法语和你练习说话 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 16 | Ca c8e19bd30 |
| S0007L02B04 | 想尽量努力学法语和别人现在 → je veux apprendre aussi fort que possible parler français avec quelqu'un d'autre maintenant | delete — French broken (apprendre … parler) | known side natural Chinese fail→pass | — | 0 | — |
| S0007L02U04 | 我想尽量努力说法语和你。 → je veux parler français avec toi aussi fort que possible | change; known → 我想尽量努力和你说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 11 | Ca c8e19bd30 |
| S0007L03B01 | 今天说法语和别人尽量努力现在 → parler français avec quelqu'un d'autre aussi fort que possible maintenant aujourd'hui | delete — French doubled time (maintenant aujourd'hui) | known side natural Chinese fail→pass | — | 0 | — |
| S0007L03B02 | 今天在试着记住一个词用法语和你 → j'essaie de me souvenir d'un mot en français avec toi aujourd'hui | change; known → 今天在试着用法语和你记住一个词 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 15 | Ca c8e19bd30 |
| S0007L03B03 | 今天尽量努力练习说话用法语和别人 → m'entraîner à parler aussi fort que possible en français avec quelqu'un d'autre aujourd'hui | change; known → 今天尽量努力用法语和别人练习说话 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 16 | Ca c8e19bd30 |
| S0007L03U04 | 我今天想说法语和你。 → je veux parler français avec toi aujourd'hui | change; known → 我今天想和你说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Ca c8e19bd30 |
| S0011L01B02 | 我想能现在说法语 → j'aimerais pouvoir parler français maintenant | change; known → 我想现在能说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Ca c8e19bd30 |
| S0011L01U02 | 我想能说法语和你 → j'aimerais pouvoir parler français avec toi | change; known → 我想能和你说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Ca c8e19bd30 |
| S0011L01U03 | 我想能说法语和别人 → j'aimerais pouvoir parler français avec quelqu'un d'autre | change; known → 我想能和别人说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Ca c8e19bd30 |
| S0011L02B01 | 说法语以后 → parler français après | change; known → 以后说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 5 | Ca c8e19bd30 |
| S0015L01B02 | 说法语和我 → parler français avec moi | change; known → 和我说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 5 | Az Xiaochen |
| S0015L01B03 | 你说法语和我 → tu parles français avec moi | change; known → 你和我说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 6 | Az Xiaochen |
| S0015L01U02 | 你说得很好和我说 → tu parles très bien français avec moi | change; known → 你和我说法语说得很好 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Az Xiaochen |
| S0017L02B03 | 想找出以后 → elle veut trouver plus tard | change; known → 她以后想找出 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 6 | Az Xiaochen |
| S0017L03B03 | 她找出答案以后 → elle veut trouver quelle est la réponse plus tard | change; known → 她以后想找出答案是什么 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 11 | Az Xiaochen |
| S0022L03B03 | 我想见说法语的人今晚 → je veux rencontrer des gens qui parlent français ce soir | change; known → 我今晚想见说法语的人 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Ca c8e19bd30 |
| S0028L02B02 | 是有用的尽快开始 → c'est utile de commencer dès que tu peux | change; known → 尽快开始是有用的 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0028L02U02 | 是有用的尽快说法语 → c'est utile de parler français dès que tu peux | change; known → 尽快说法语是有用的 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Az Xiaochen |
| S0028L02U03 | 是有用的尽快学 → c'est utile pour apprendre dès que tu peux | delete — reordered (尽快学是有用的) it is the twin of S0028L01U04, same French | known side natural Chinese fail→pass | S0028L01U04, | 0 | — |
| S0038L01B03 | 我学法语和你 → j'apprends le français avec toi | change; known → 我和你学法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 6 | Ca c8e19bd30 |
| S0038L01B04 | 我学法语和别人 → j'apprends le français avec quelqu'un d'autre | change; known → 我和别人学法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 7 | Ca c8e19bd30 |
| S0038L01U01 | 我学法语今天下午。 → j'apprends le français cet après-midi | change; known → 我今天下午学法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Ca c8e19bd30 |
| S0038L01U02 | 我学法语和其他人现在。 → j'apprends le français avec d'autres personnes maintenant | change; known → 我现在和其他人学法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Ca c8e19bd30 |
| S0038L02B03 | 我学法语大概上个月 → j'apprends le français depuis environ le mois dernier | change; known → 我大概从上个月开始学法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 12 | Ca c8e19bd30 |
| S0038L02U01 | 我开始了大概今天下午。 → j'ai commencé depuis environ cet après-midi | change; known → 我大概从今天下午开始了 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 11 | Az Xiaochen |
| S0038L02U05 | 我开始了仔细想它大概上个月。 → j'ai commencé à y penser avec soin depuis environ le mois dernier | change; known → 我大概从上个月开始仔细想它 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 13 | Az Xiaochen |
| S0039L01U04 | 我是好的今天。 → je suis bien aujourd'hui | change; known → 我今天很好 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 5 | Az Xiaochen |
| S0039L01U05 | 我是好的说法语和你。 → je suis bien pour parler français avec toi | change; known → 我很好，可以和你说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 11 | Ca c8e19bd30 |
| S0039L02U01 | 我是有点累现在。 → je suis un peu fatigué maintenant | change; known → 我现在有点累 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 6 | Az Xiaochen |
| S0039L02U02 | 他是有点累今天。 → il est un peu fatigué aujourd'hui | change; known → 他今天有点累 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 6 | Az Xiaochen |
| S0039L02U05 | 我是有点累和你说话。 → je suis un peu fatigué pour parler avec toi | change; known → 我和你说话有点累 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0040L01U01 | 你感觉怎么样今天? → comment tu te sens aujourd'hui ? | change; known → 你今天感觉怎么样 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0040L02B02 | 我是有点累此刻 → je suis un peu fatigué en ce moment | change; known → 我此刻有点累 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 6 | Az Xiaochen |
| S0040L02B03 | 他不想说法语此刻 → il ne veut pas parler français en ce moment | change; known → 他此刻不想说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Ca c8e19bd30 |
| S0040L02B04 | 她不想读法语此刻 → elle ne veut pas lire le français en ce moment | change; known → 她此刻不想读法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Ca c8e19bd30 |
| S0040L02U03 | 她什么都不想读此刻。 → elle ne veut rien lire en ce moment | change; known → 她此刻什么都不想读 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Az Xiaochen |
| S0040L02U04 | 我想仔细学法语此刻。 → je veux apprendre le français avec soin en ce moment | change; known → 我此刻想仔细学法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Ca c8e19bd30 |
| S0040L02U05 | 我们不想打断故事此刻。 → nous ne voulons pas interrompre l'histoire en ce moment | change; known → 我们此刻不想打断故事 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Az Xiaochen |
| S0041L01B03 | 我感觉好今天 → je me sens bien aujourd'hui | change; known → 我今天感觉好 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 6 | Az Xiaochen |
| S0041L01U01 | 我感觉好今天早上。 → je me sens bien ce matin | change; known → 我今天早上感觉好 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0041L01U02 | 我感觉好今天下午。 → je me sens bien cet après-midi | change; known → 我今天下午感觉好 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0041L01U03 | 我感觉好一点此刻。 → je me sens un peu mieux en ce moment | change; known → 我此刻感觉好一点 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0041L02U01 | 我开始感觉累今天。 → je commence à me sentir fatigué aujourd'hui | change; known → 我今天开始感觉累 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0041L02U02 | 我开始感觉好此刻。 → je commence à me sentir bien en ce moment | change; known → 我此刻开始感觉好 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0041L02U03 | 我开始感觉好一点此刻。 → je commence à me sentir un peu mieux en ce moment | change; known → 我此刻开始感觉好一点 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Az Xiaochen |
| S0041L02U04 | 我开始感觉累今天早上。 → je commence à me sentir fatigué ce matin | change; known → 我今天早上开始感觉累 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Az Xiaochen |
| S0041L02U05 | 我开始感觉好今天下午。 → je commence à me sentir bien cet après-midi | change; known → 我今天下午开始感觉好 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Az Xiaochen |
| S0042L01U01 | 我过去开始感觉好今天。 → je commençais à me sentir bien aujourd'hui | change; known → 我今天过去开始感觉好 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Az Xiaochen |
| S0042L01U02 | 我过去开始感觉累此刻。 → je commençais à me sentir fatigué en ce moment | change; known → 我此刻过去开始感觉累 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Az Xiaochen |
| S0042L01U03 | 我过去开始感觉好一点今天早上。 → je commençais à me sentir un peu mieux ce matin | change; known → 我今天早上过去开始感觉好一点 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 14 | Az Xiaochen |
| S0042L01U05 | 我过去开始感觉好今天下午。 → je commençais à me sentir bien cet après-midi | change; known → 我今天下午过去开始感觉好 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 12 | Az Xiaochen |
| S0042L02B03 | 我过去开始感觉好昨天晚上 → je commençais à me sentir bien la nuit dernière | change; known → 我昨天晚上过去开始感觉好 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 12 | Az Xiaochen |
| S0042L02B04 | 我过去开始感觉累昨天晚上 → je commençais à me sentir fatigué la nuit dernière | change; known → 我昨天晚上过去开始感觉累 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 12 | Az Xiaochen |
| S0043L01U01 | 我没想说法语今天。 → je ne pensais pas à parler français aujourd'hui | change; known → 我今天没想说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Ca c8e19bd30 |
| S0043L01U04 | 我没想读法语今天早上。 → je ne pensais pas à lire le français ce matin | change; known → 我今天早上没想读法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Ca c8e19bd30 |
| S0043L02U01 | 我没想怎么回答此刻。 → je ne pensais pas à comment répondre en ce moment | change; known → 我此刻没想怎么回答 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Az Xiaochen |
| S0043L02U02 | 我没想仔细怎么回答今天早上。 → je ne pensais pas à comment répondre avec soin ce matin | change; known → 我今天早上没想仔细怎么回答 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 13 | Az Xiaochen |
| S0043L02U03 | 我没想怎么回答今天下午。 → je ne pensais pas à comment répondre cet après-midi | change; known → 我今天下午没想怎么回答 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 11 | Az Xiaochen |
| S0044L01U01 | 我需要说法语今天。 → j'ai besoin de parler français aujourd'hui | change; known → 我今天需要说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Ca c8e19bd30 |
| S0044L01U02 | 我需要说法语此刻。 → j'ai besoin de parler français en ce moment | change; known → 我此刻需要说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Ca c8e19bd30 |
| S0044L01U05 | 我需要说法语今天早上。 → j'ai besoin de parler français ce matin | change; known → 我今天早上需要说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Ca c8e19bd30 |
| S0044L02U01 | 我想改进今天。 → je veux m'améliorer aujourd'hui | change; known → 我今天想改进 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 6 | Az Xiaochen |
| S0044L02U02 | 我想改进此刻。 → je veux m'améliorer en ce moment | change; known → 我此刻想改进 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 6 | Az Xiaochen |
| S0044L02U04 | 我需要改进今天下午。 → j'ai besoin de m'améliorer cet après-midi | change; known → 我今天下午需要改进 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Az Xiaochen |
| S0044L02U05 | 我需要改进说法语今天早上。 → j'ai besoin de m'améliorer pour parler français ce matin | change; known → 我今天早上需要改进说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 12 | Ca c8e19bd30 |
| S0044L03U01 | 或者如果我需要改进今天。 → ou si j'ai besoin de m'améliorer aujourd'hui | change; known → 或者如果我今天需要改进 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 11 | Az Xiaochen |
| S0045L01U01 | 我不需要说法语今天。 → je n'ai pas besoin de parler français aujourd'hui | change; known → 我今天不需要说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Ca c8e19bd30 |
| S0045L01U02 | 我不需要改进此刻。 → je n'ai pas besoin de m'améliorer en ce moment | change; known → 我此刻不需要改进 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0045L01U05 | 我不需要说法语今天早上。 → je n'ai pas besoin de parler français ce matin | change; known → 我今天早上不需要说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 11 | Ca c8e19bd30 |
| S0045L02U02 | 我不需要知道今天。 → je n'ai pas besoin de savoir aujourd'hui | change; known → 我今天不需要知道 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0045L02U05 | 我不需要知道此刻。 → je n'ai pas besoin de savoir en ce moment | change; known → 我此刻不需要知道 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0045L03U01 | 我不需要知道一切今天。 → je n'ai pas besoin de tout savoir aujourd'hui | change; known → 我今天不需要知道一切 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Az Xiaochen |
| S0045L03U02 | 我想知道一切此刻。 → je veux tout savoir en ce moment | change; known → 我此刻想知道一切 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0045L03U03 | 我不需要知道一切今天下午。 → je n'ai pas besoin de tout savoir cet après-midi | change; known → 我今天下午不需要知道一切 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 12 | Az Xiaochen |
| S0045L03U04 | 我想知道一切今天早上。 → je veux tout savoir ce matin | change; known → 我今天早上想知道一切 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Az Xiaochen |
| S0046L01B02 | 我不担心现在 → je ne m'inquiète pas maintenant | change; known → 我现在不担心 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 6 | Az Xiaochen |
| S0046L01U05 | 我不担心今天早上。 → je ne m'inquiète pas ce matin | change; known → 我今天早上不担心 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0054L02U06 | 我们想给你一些好的东西用法语 → nous voulions te donner quelque chose en français | change; known → 我们想用法语给你一些好的东西 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 14 | Ca c8e19bd30 |
| S0062L02B02 | 说法语同时 → parler français en même temps | change; known → 同时说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 5 | Az Xiaochen |
| S0062L02B03 | 帮你说同时 → t'aider à parler en même temps | change; known → 同时帮你说 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 5 | Az Xiaochen |
| S0062L02B04 | 说话和练习同时 → parler et m'entraîner en même temps | change; known → 同时说话和练习 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 7 | Az Xiaochen |
| S0092L02U05 | 我想继续说法语和别人 → je veux continuer à parler français avec quelqu'un d'autre | change; known → 我想继续和别人说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Ca c8e19bd30 |
| S0092L03U01 | 我想继续说法语和你 → j'aimerais continuer à parler français avec toi | change; known → 我想继续和你说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Ca c8e19bd30 |
| S0092L03U04 | 我想继续说法语尽量多 → j'aimerais continuer à parler français le plus souvent possible | change; known → 我想继续尽量多说法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Ca c8e19bd30 |
| S0092L04B02 | 继续做这个今天 → continuer à faire ça aujourd'hui | change; known → 今天继续做这个 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 7 | Az Xiaochen |
| S0092L04B04 | 继续做这个和你 → continuer à faire ça avec toi | change; known → 和你继续做这个 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 7 | Az Xiaochen |
| S0092L04U01 | 我想继续做这个和你 → j'aimerais continuer à faire ça avec toi | change; known → 我想和你继续做这个 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Az Xiaochen |
| S0092L04U02 | 我要继续做这个现在 → je vais continuer à faire ça maintenant | change; known → 我现在要继续做这个 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Az Xiaochen |
| S0092L04U03 | 我要继续做这个尽量多 → je vais continuer à faire ça le plus souvent possible | change; known → 我要尽量多继续做这个 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Az Xiaochen |
| S0092L04U05 | 我想继续做这个和别人 → j'aimerais continuer à faire ça avec quelqu'un d'autre | change; known → 我想和别人继续做这个 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Az Xiaochen |
| S0092L05B02 | 说法语一会儿 → parler français pendant un moment | change; known → 说一会儿法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 6 | Ca c8e19bd30 |
| S0092L05B03 | 做这个一会儿 → faire ça pendant un moment | change; known → 做这个做一会儿 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 7 | Az Xiaochen |
| S0092L05U01 | 我想说法语一会儿 → je veux parler français pendant un moment | change; known → 我想说一会儿法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Ca c8e19bd30 |
| S0092L05U02 | 我想继续做这个一会儿 → j'aimerais continuer à faire ça pendant un moment | change; known → 我想继续做这个做一会儿 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 11 | Az Xiaochen |
| S0092L05U03 | 我要练习说话一会儿 → je vais m'entraîner à parler pendant un moment | change; known → 我要练习说一会儿话 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 9 | Az Xiaochen |
| S0092L05U04 | 我想和你说法语一会儿 → je veux parler français avec toi pendant un moment | change; known → 我想和你说一会儿法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Ca c8e19bd30 |
| S0092L05U05 | 我想继续说法语一会儿 → j'aimerais continuer à parler français pendant un moment | change; known → 我想继续说一会儿法语 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Ca c8e19bd30 |
| S0100L01B04 | 你不该担心现在 → tu ne devrais pas t'inquiéter maintenant | change; known → 你现在不该担心 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 7 | Az Xiaochen |
| S0100L03B02 | 做类似的东西今天 → faire quelque chose de similaire aujourd'hui | change; known → 今天做类似的东西 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0127L01B02 | 我想见你现在 → je veux te voir maintenant | change; known → 我现在想见你 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 6 | Az Xiaochen |
| S0142L04B02 | 我很感谢你今天 → je te suis reconnaissant aujourd'hui | change; known → 我今天很感谢你 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 7 | Az Xiaochen |
| S0142L04U05 | 我很感谢你帮助我今天 → je te suis reconnaissant de m'aider aujourd'hui | change; known → 我今天很感谢你帮助我 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Az Xiaochen |
| S0149L03U04 | 你会完成这个很快。 → tu finiras vraiment ça bientôt | change; known → 你会很快完成这个; target → tu finiras ça bientôt — P: time/companion/means before the verb + vraiment out (F1) | known side natural Chinese fail→pass | — | 29 | Az Celeste, Az Henri, Az Xiaochen |
| S0179L01B03 | 你要做这个跟我？ → tu vas faire ça avec moi ? | change; known → 你要跟我做这个？ — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0179L01B04 | 你要做这个今天早上？ → tu vas faire ça ce matin ? | change; known → 你今天早上要做这个？ — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 10 | Az Xiaochen |
| S0179L01U01 | 你要做什么，现在？ → qu'est-ce que tu vas faire maintenant ? | change; known → 你现在要做什么？ — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0179L01U02 | 你要做什么，今晚？ → qu'est-ce que tu vas faire ce soir ? | change; known → 你今晚要做什么？ — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0179L01U03 | 你要做什么，明天？ → qu'est-ce que tu vas faire demain ? | change; known → 你明天要做什么？ — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0179L01U05 | 你要做什么，之后？ → qu'est-ce que tu vas faire après ? | change; known → 你之后要做什么？ — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0179L02B03 | 和你，星期天下午 → dimanche après-midi avec toi | change; known → 星期天下午和你 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 7 | Az Xiaochen |
| S0179L02B04 | 去餐厅，星期天下午 → aller au restaurant dimanche après-midi | change; known → 星期天下午去餐厅 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 8 | Az Xiaochen |
| S0200L01U02 | 他们说他们想说一些东西用法语 → ils disent qu'ils veulent dire quelque chose en français | change; known → 他们说他们想用法语说一些东西 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 14 | Az Xiaochen |
| S0230L02U04 | 我认识一个年轻人想和你工作今天 → je connais un jeune homme qui veut travailler avec toi aujourd'hui | change; known → 我认识一个年轻人今天想和你工作 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 15 | Az Xiaochen |
| S0231L02U04 | 我认识一个老人想请人帮忙今天 → je connais un vieil homme qui voulait demander de l'aide aujourd'hui | change; known → 我认识一个老人今天想请人帮忙 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 14 | Az Xiaochen |
| S0251L01U05 | 我想我们完成以前和你说话 → je veux parler avec toi avant qu'on ait fini | change; known → 我想在我们完成以前和你说话 — P: time/companion/means before the verb | known side natural Chinese fail→pass | — | 13 | Az Xiaochen |

### F3: seeds 1–30, words from a later LEGO

Subtotal: 57 delete, 1 keep, 23 move · **86 chars** (known 86 + target 0)

| row | now: known → target | fix | canon | knock-on | chars | clip now |
|---|---|---|---|---|---|---|
| S0001L01U01 | 我想说法语。 → je veux parler français | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0001L01U02 | 我想和你说。 → je veux parler avec toi | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0001L01U03 | 我想说法语和你。 → je veux parler français avec toi | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0001L01U04 | 我想现在说法语。 → je veux parler français maintenant | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0001L01U05 | 我想现在说法语和你。 → je veux parler français avec toi maintenant | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0001L02B01 | 说法语 → parler français | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0001L02U01 | 我想说法语。 → je veux parler français | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0001L02U02 | 我想说法语和你。 → je veux parler français avec toi | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0001L02U03 | 我想说法语现在。 → je veux parler français maintenant | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0001L02U04 | 我想说法语和你现在。 → je veux parler français avec toi maintenant | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0001L03U02 | 我想说法语和你。 → je veux parler français avec toi | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0001L03U03 | 我想说法语现在。 → je veux parler français maintenant | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0001L03U04 | 我想说法语和你现在。 → je veux parler français avec toi maintenant | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0001L04U05 | 我想和你说法语现在。 → je veux parler français avec toi maintenant | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0004L01B02 | 怎么说一些东西和你现在用法语？ → comment dire quelque chose en français avec toi maintenant? | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0004L01U01 | 怎么说一些东西用法语？ → comment dire quelque chose en français ? | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0004L01U04 | 怎么说一些东西用法语和你？ → comment dire quelque chose en français avec toi ? | move → S0004L02; known → 怎么用法语和你说一些东西？ — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0004L02 basket | 13 | Ca c8e19bd30 |
| S0005L01B02 | 我要练习说话用法语和别人 → je vais m'entraîner à parler en français avec quelqu'un d'autre | move → S0005L03; known → 我要用法语和别人练习说话 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0005L03 basket | 12 | Ca c8e19bd30 |
| S0005L01B03 | 我要练习说话用法语现在和别人 → je vais m'entraîner à parler en français avec quelqu'un d'autre maintenant | move → S0005L03; known → 我要现在用法语和别人练习说话 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0005L03 basket | 14 | Ca c8e19bd30 |
| S0005L02B02 | 要练习说话和别人用法语现在 → je vais m'entraîner à parler en français avec quelqu'un d'autre maintenant | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0005L02B03 | 想练习说话和别人用法语尽量多 → je veux m'entraîner à parler en français avec quelqu'un d'autre le plus souvent possible | move → S0005L03; known → 我想尽量多用法语和别人练习说话 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0005L03 basket | 15 | Ca c8e19bd30 |
| S0005L02U03 | 我想和别人练习说话。 → je veux m'entraîner à parler avec quelqu'un d'autre | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0006L01B03 | 在试着记住一个词用法语和你现在尽量多 → j'essaie de me souvenir d'un mot en français avec toi maintenant le plus souvent possible | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0006L01U01 | 我在试着记住一个词。 → j'essaie de me souvenir d'un mot | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0010L01U05 | 我不确定能不能 → je ne suis pas sûr de pouvoir me souvenir | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0012L01U04 | 我不想猜会发生什么 → je n'aimerais pas deviner ce qui va se passer | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0012L01U05 | 我不想明天猜 → je n'aimerais pas deviner ce qui va se passer demain | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0012L02U01 | 我想猜会发生什么 → j'aimerais pouvoir deviner ce qui va se passer | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0012L02U03 | 我要试着猜会发生什么 → je vais essayer de deviner ce qui va se passer | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0012L02U04 | 我不确定能猜 → je ne suis pas sûr de pouvoir deviner ce qui va se passer | move → S0012L03; known → 我不确定能猜会发生什么 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0012L03 basket | 11 | Az Xiaochen |
| S0012L02U05 | 我想猜明天会发生什么 → j'aimerais pouvoir deviner ce qui va se passer demain | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0012L03B03 | 我不想猜会发生什么明天 → je n'aimerais pas deviner ce qui va se passer demain | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0012L03U05 | 我想猜明天会发生什么 → j'aimerais pouvoir deviner ce qui va se passer demain | move → S0012L04 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0012L04 basket | 0 | — |
| S0013L01U03 | 你说很好的法语 → tu parles très bien français | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0017L01U02 | 她想找出答案 → elle veut trouver quelle est la réponse | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0017L02B02 | 找出答案 → trouver quelle est la réponse | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0017L02U01 | 她想找出答案 → elle veut trouver quelle est la réponse | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0017L02U02 | 我很想能找出答案 → j'aimerais pouvoir trouver quelle est la réponse | move → S0017L03 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0017L03 basket | 0 | — |
| S0017L02U03 | 我想和大家找出答案 → je veux trouver quelle est la réponse avec tout le monde | move → S0017L03 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0017L03 basket | 0 | — |
| S0017L02U04 | 我要试着找出答案 → je vais essayer de trouver quelle est la réponse | move → S0017L03 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0017L03 basket | 0 | — |
| S0017L02U05 | 他想找出答案以后 → il veut trouver quelle est la réponse plus tard | move → S0017L03; known → 他以后想找出答案是什么 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0017L03 basket | 11 | Az Xiaochen |
| S0018L01U02 | 我们想今晚见面 → nous voulons nous retrouver ce soir | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0018L02B03 | 今晚见面 → nous retrouver ce soir | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0018L02U01 | 我们想今晚见面 → nous voulons nous retrouver ce soir | move → S0018L04 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0018L04 basket | 0 | — |
| S0018L02U02 | 我们想六点见面 → nous voulons nous retrouver à six heures | move → S0018L03 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0018L03 basket | 0 | — |
| S0018L03U01 | 我们想今晚六点见面 → nous voulons nous retrouver à six heures ce soir | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0019L02U01 | 我不想停止说法语 → je ne veux pas arrêter de parler français | move → S0019L03 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0019L03 basket | 0 | — |
| S0020L02B02 | 学他的名字 → apprendre son prénom | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0020L02B03 | 快点学他的名字 → apprendre son prénom rapidement | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0020L02U01 | 你想快点学他的名字 → tu veux apprendre son prénom rapidement | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0020L03B03 | 快点学他的名字 → apprendre son prénom rapidement | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0020L03U01 | 你想快点学他的名字 → tu veux apprendre son prénom rapidement | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0022L01U04 | 因为她想找出答案 → parce qu'elle veut trouver quelle est la réponse | keep — qu' is the elision of que (P27) | P1 pass | — | 0 | — |
| S0022L01U05 | 因为我想见说法语的人 → parce que je veux rencontrer des gens qui parlent français | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0022L02B02 | 见说法语的人 → rencontrer des gens qui parlent français | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0022L02B03 | 因为我想见说法语的人 → parce que je veux rencontrer des gens qui parlent français | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0022L02U01 | 我想见说法语的人 → je veux rencontrer des gens qui parlent français ce soir | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0022L02U02 | 我很想能见说法语的人 → j'aimerais pouvoir rencontrer des gens qui parlent français | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0022L02U03 | 我们想见说法语的人 → nous voulons rencontrer des gens qui parlent français rapidement | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0022L02U04 | 他想见说法语的人 → il veut rencontrer des gens qui parlent français rapidement | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0022L02U05 | 为什么你想见说法语的人？ → pourquoi est-ce que tu veux rencontrer des gens qui parlent français? | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0023L01U04 | 我要很快开始多说话 → je vais commencer à parler davantage bientôt | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0023L01U05 | 我们想开始更多地说法语 → nous voulons commencer à parler davantage en français | move → S0023L02 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0023L02 basket | 0 | — |
| S0023L02B03 | 我们想更多地说话 → nous voulons commencer à parler davantage bientôt | move → S0023L03; known → 我们想很快开始多说话 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0023L03 basket | 10 | Az Xiaochen |
| S0023L02U01 | 我要很快开始多说话 → je vais commencer à parler davantage bientôt | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0024L01U01 | 我不会容易记住 → je ne vais pas pouvoir me souvenir facilement | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0024L01U05 | 我不会容易停止说话 → je ne vais pas arrêter de parler facilement | move → S0024L02 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0024L02 basket | 0 | — |
| S0026L02U03 | 我喜欢感觉好像我快要走了 → j'aime avoir l'impression d'être presque prêt à partir | delete → S0026L03 — P1: uses a word the seed teaches in a later LEGO → twin of S0026L03U01 after the edit (both sides match) | P1 fail→pass | S0026L03 basket, S0026L03U01 | 0 | — |
| S0027L01U01 | 我不喜欢花太多时间来回答 → je n'aime pas prendre trop de temps pour répondre | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0027L02B03 | 花太多时间来回答 → prendre trop de temps pour répondre | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0027L02B04 | 花太多时间来说 → prendre trop de temps pour parler | move → S0027L03 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0027L03 basket | 0 | — |
| S0027L02U01 | 我不想花太多时间来回答 → je ne veux pas prendre trop de temps pour répondre | move → S0027L03 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0027L03 basket | 0 | — |
| S0027L02U02 | 我想花太多时间和你说 → je veux prendre trop de temps pour parler avec toi | move → S0027L03 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0027L03 basket | 0 | — |
| S0027L02U03 | 你不想花太多时间来学吗? → est-ce que tu ne veux pas prendre trop de temps pour apprendre ? | move → S0027L03 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0027L03 basket | 0 | — |
| S0027L02U04 | 我不会花太多时间来记住 → je ne vais pas prendre trop de temps pour me souvenir | move → S0027L03 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0027L03 basket | 0 | — |
| S0027L02U05 | 我不喜欢花太多时间来说法语 → je n'aime pas prendre trop de temps pour parler français | move → S0027L03 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0027L03 basket | 0 | — |
| S0028L01U04 | 尽快学是有用的 → c'est utile pour apprendre dès que tu peux | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0029L01U03 | 我期待说得更好 → j'ai hâte de parler mieux | move → S0029L02 — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | S0029L02 basket | 0 | — |
| S0030L01U01 | 我昨天想问你一些东西 → je voulais te demander quelque chose hier | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0030L01U04 | 我昨天想开始说话 → je voulais commencer à parler hier | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |
| S0030L02U01 | 我昨天想问你一些东西 → je voulais te demander quelque chose hier | delete — P1: uses a word the seed teaches in a later LEGO | P1 fail→pass | — | 0 | — |

### F4: être, quoi, facile, question

Subtotal: 1 LEGO grow, 3 change, 4 delete, 2 keep · **142 chars** (known 20 + target 122)

| row | now: known → target | fix | canon | knock-on | chars | clip now |
|---|---|---|---|---|---|---|
| S0026L03:debut | 快要走了 → presque prêt à partir | LEGO grow; target → d'être presque prêt à partir — L27 grow S0026L03 to cover d'être (seed 26 sentence: …l'impression d'être presque prêt à partir); intro re-cut (O13) | P1/L27 fail→pass | intro (O13) | 28 | — |
| S0026L03B01 | 快要走了 → presque prêt à partir | change; target → d'être presque prêt à partir — debut repeat follows the grown LEGO | P1/L27 fail→pass | — | 28 | Az Celeste, Az Henri |
| S0026L03B02 | 感觉快要走了 → avoir l'impression d'être presque prêt à partir | keep — legal once d'être is in the LEGO | P1/L27 pass | — | 0 | — |
| S0026L03B03 | 我快要走了 → je suis presque prêt à partir | delete — je suis presque prêt à partir no longer holds the whole LEGO (P17) | P1/L27 fail→pass | — | 0 | — |
| S0026L03U01 | 我喜欢感觉好像我快要走了 → j'aime avoir l'impression d'être presque prêt à partir | keep — legal once d'être is in the LEGO | P1/L27 pass | — | 0 | — |
| S0063L01U05 | 你确定这很容易吗？ → tu es sûr que c'est facile? | change; known → 你确定这有用吗？; target → tu es sûr que c'est utile ? — facile first in seed 64 sentence; utile taught earlier | P1/L27 fail→pass | — | 35 | Az Celeste, Az Henri, Az Xiaochen |
| S0107L01B01 | 你在做什么？ → tu faisais quoi? | delete — quoi untaught till S0258L01; no earlier seed sentence has quoi; same known as S0107L01U03 qu'est-ce que tu faisais? | P1/L27 fail→pass | — | 0 | — |
| S0143L01B02 | 我们在聊什么? → nous parlions de quoi? | delete — quoi untaught; basket keeps B01/B03 + 4 USE | P1/L27 fail→pass | — | 0 | — |
| S0167L01B02 | 你需要做什么？ → tu as besoin de faire quoi? | delete — quoi untaught; after F1 S0167L01U02 = qu'est-ce que tu as besoin de faire ? with the same known 你需要做什么？ | P1/L27 fail→pass | — | 0 | — |
| S0190L01U05 | 我问你这个问题是因为这很重要。 → je te pose cette question parce que c'est important | change; known → 我问你这个是因为这很重要; target → je te pose ça parce que c'est important — question never taught (S0202L04 / S0190L02 not new) | P1/L27 fail→pass | — | 51 | Az Celeste, Az Henri, Az Xiaochen |

### F5: ZUT

Subtotal: 2 LEGO known, 6 change, 1 delete · **62 chars** (known 62 + target 0)

| row | now: known → target | fix | canon | knock-on | chars | clip now |
|---|---|---|---|---|---|---|
| S0064L02:debut | 不难 → facile | LEGO known; known → 容易 — LEGO known 不难 (not hard) for facile; seed known 不容易 = n'est pas facile; intro re-cut (O13) | ZUT fail→pass | intro (O13) | 2 | Az Xiaochen |
| S0064L02U05 | 同时做不是不难 → faire ça en même temps n'est pas facile | change; known → 同时做不容易 — 同时做不是不难 reads "not not-hard"; n'est pas facile = 不容易 | ZUT fail→pass | — | 6 | Az Xiaochen |
| S0068L01U05 | 你在试着做什么？ → qu'est-ce que tu cherches à faire ? | change; known → 你在找什么事做？ — cherches à faire ≠ 试着做 (= essaies de faire, S0140L01U04); 找事做 = look for something to do | ZUT fail→pass | — | 8 | Az Xiaochen |
| S0092L02U03 | 我想继续学法语 → je veux continuer à apprendre le français | delete — twin of S0092L03U02 (same Chinese 我想继续学法语, je veux vs j'aimerais); the seed LEGO S0092L03 keeps 我想继续 = j'aimerais continuer | ZUT fail→pass | S0092L03U02 | 0 | — |
| S0094L04U01 | 这是唯一有用的方法 → c'est la seule façon dont ça va marcher | change; known → 这是唯一会成功的方法 — French dont ça va marcher = LEGO 会成功; Chinese said 有用 (useful), which is la seule façon utile (S0094L02U01) | ZUT fail→pass | — | 10 | Az Xiaochen |
| S0095L01U03 | 你准备好了吗 → tu es prêt à commencer à parler? | change; known → 你准备好开始说话了吗？ — French says ready to start speaking; Chinese said only ready | ZUT fail→pass | — | 11 | Az Xiaochen |
| S0102L02U05 | 我们试着说不是那样的 → essayons de dire que ce n'est pas comme ça | change; known → 我们试着说不是那样的吧 — essayons (let's try) is a suggestion; 吧 marks it (Yip & Rimmington, sentence particles); keeps it apart from S0102L03U01 nous essayons | ZUT fail→pass | — | 11 | Az Xiaochen |
| S0226L01U03 | 那个男人在试着做什么？ → l'homme essaie de faire quelque chose? | change; known → 这个男人在试着做什么 — seed 226 maps 这个男人 = l'homme; 那个男人 is kept for cet homme (seed 227) | ZUT fail→pass | — | 10 | Az Xiaochen |
| S0227L01:debut | 东西 → cet homme | LEGO known; known → 那个男人 — LEGO known 东西 (thing) for cet homme is wrong; seed 227 known has 那个男人; intro re-cut (O13) | ZUT fail→pass | intro (O13) | 4 | Az Xiaochen |

### F3 stray tiles (delete, 0 chars; intro check O13)

S0001L01C03, S0001L01C04, S0001L01C05, S0001L01C06, S0001L01C07, S0004L01C04, S0005L01C03, S0005L01C04, S0006L01C04, S0008L01C03, S0008L01C04, S0010L01C03, S0010L01C04, S0010L01C05, S0010L01C06, S0012L01C03, S0012L01C04, S0012L01C05, S0013L01C03, S0017L01C03, S0017L01C04, S0018L01C03, S0018L01C04, S0018L01C05, S0019L02C03, S0020L01C03, S0020L01C04, S0020L01C05, S0022L01C03, S0022L01C04, S0023L01C03, S0023L01C04, S0024L01C03, S0025L01C04, S0025L01C05, S0025L01C06, S0025L01C07, S0025L01C08, S0026L01C03, S0026L01C04, S0026L01C05, S0026L01C06, S0026L01C07, S0026L01C08, S0027L01C03, S0027L01C04, S0027L01C05, S0028L01C03, S0028L01C04, S0028L01C05, S0029L01C02, S0029L01C03, S0029L01C04, S0030L01C03, S0030L01C04, S0065L02C01, S0235L01C01, S0288L01C01

### Baskets under the P30 floor after the plan

| LEGO | now B/U | after B/U | newly thin? |
|---|---|---|---|
| S0001L02 | 1/5 | 0/1 | **yes** |
| S0002L01 | 0/4 | 0/4 | already thin |
| S0004L01 | 2/4 | 1/2 | already thin |
| S0005L01 | 3/5 | 1/5 | **yes** |
| S0005L02 | 2/5 | 0/4 | already thin |
| S0006L01 | 2/4 | 1/3 | already thin |
| S0007L02 | 3/5 | 1/5 | **yes** |
| S0007L03 | 3/5 | 2/5 | **yes** |
| S0010L01 | 0/3 | 0/2 | already thin |
| S0012L01 | 2/4 | 2/2 | already thin |
| S0012L02 | 1/5 | 1/1 | already thin |
| S0012L03 | 2/5 | 1/5 | already thin |
| S0012L04 | 3/3 | 3/4 | already thin |
| S0013L01 | 1/2 | 1/1 | already thin |
| S0015L01 | 2/4 | 2/4 | already thin |
| S0017L01 | 2/4 | 2/3 | already thin |
| S0017L02 | 2/5 | 1/0 | already thin |
| S0018L01 | 2/4 | 2/3 | already thin |
| S0018L02 | 2/3 | 1/1 | already thin |
| S0018L03 | 2/3 | 2/3 | already thin |
| S0018L04 | 2/5 | 2/6 | already thin |
| S0019L02 | 2/2 | 2/1 | already thin |
| S0019L03 | 3/2 | 3/3 | already thin |
| S0020L02 | 3/2 | 1/1 | already thin |
| S0020L03 | 2/4 | 1/3 | already thin |
| S0022L01 | 2/5 | 2/4 | already thin |
| S0022L02 | 3/5 | 1/0 | **yes** |
| S0022L03 | 2/5 | 2/5 | already thin |
| S0023L01 | 2/5 | 2/3 | already thin |
| S0023L02 | 3/5 | 2/5 | **yes** |
| S0024L01 | 2/5 | 2/3 | already thin |
| S0024L02 | 2/5 | 2/6 | already thin |
| S0026L02 | 3/5 | 3/4 | **yes** |
| S0026L03 | 2/1 | 1/1 | already thin |
| S0027L01 | 3/5 | 3/4 | **yes** |
| S0027L02 | 3/5 | 1/0 | **yes** |
| S0027L03 | 1/3 | 2/8 | already thin |
| S0028L01 | 2/5 | 2/4 | already thin |
| S0028L02 | 3/3 | 3/2 | already thin |
| S0029L01 | 3/4 | 3/3 | already thin |
| S0030L01 | 2/4 | 2/2 | already thin |
| S0030L02 | 2/5 | 2/4 | already thin |
| S0038L02 | 2/3 | 2/3 | already thin |
| S0039L02 | 2/4 | 2/4 | already thin |
| S0041L01 | 3/3 | 3/3 | already thin |
| S0042L02 | 3/4 | 3/4 | already thin |
| S0046L01 | 1/5 | 1/5 | already thin |
| S0063L01 | 1/4 | 1/4 | already thin |
| S0064L02 | 0/1 | 0/1 | already thin |
| S0068L01 | 3/3 | 3/3 | already thin |
| S0092L02 | 3/5 | 3/4 | **yes** |
| S0094L04 | 1/2 | 1/2 | already thin |
| S0100L03 | 2/5 | 2/5 | already thin |
| S0107L01 | 3/5 | 2/5 | **yes** |
| S0117L04 | 2/5 | 2/5 | already thin |
| S0121L03 | 2/5 | 2/4 | already thin |
| S0121L05 | 3/4 | 3/4 | already thin |
| S0122L01 | 2/3 | 2/3 | already thin |
| S0124L01 | 2/5 | 2/5 | already thin |
| S0127L01 | 1/5 | 1/5 | already thin |
| S0128L02 | 2/4 | 2/4 | already thin |
| S0132L01 | 2/4 | 1/4 | already thin |
| S0132L03 | 2/5 | 2/5 | already thin |
| S0133L01 | 2/5 | 2/5 | already thin |
| S0133L02 | 2/4 | 2/4 | already thin |
| S0133L05 | 2/4 | 2/4 | already thin |
| S0134L01 | 2/6 | 2/5 | already thin |
| S0136L01 | 2/5 | 2/5 | already thin |
| S0136L02 | 2/5 | 2/5 | already thin |
| S0137L01 | 2/4 | 2/4 | already thin |
| S0138L01 | 2/6 | 2/6 | already thin |
| S0139L01 | 1/5 | 1/4 | already thin |
| S0139L02 | 2/4 | 2/4 | already thin |
| S0140L01 | 2/4 | 2/4 | already thin |
| S0143L01 | 2/4 | 1/3 | already thin |
| S0144L01 | 2/4 | 2/3 | already thin |
| S0145L01 | 2/4 | 2/4 | already thin |
| S0147L01 | 2/5 | 2/4 | already thin |
| S0147L02 | 2/5 | 2/5 | already thin |
| S0147L03 | 1/4 | 1/4 | already thin |
| S0147L04 | 2/5 | 2/3 | already thin |
| S0147L05 | 2/4 | 2/4 | already thin |
| S0148L01 | 2/3 | 2/2 | already thin |
| S0149L01 | 2/5 | 2/4 | already thin |
| S0149L02 | 2/3 | 2/2 | already thin |
| S0149L03 | 2/5 | 2/4 | already thin |
| S0150L01 | 2/5 | 2/5 | already thin |
| S0155L01 | 1/4 | 1/4 | already thin |
| S0155L02 | 2/5 | 2/4 | already thin |
| S0156L01 | 1/4 | 1/4 | already thin |
| S0156L02 | 2/2 | 2/2 | already thin |
| S0157L01 | 2/5 | 2/5 | already thin |
| S0157L02 | 2/6 | 2/6 | already thin |
| S0158L01 | 2/6 | 2/6 | already thin |
| S0160L01 | 2/4 | 2/4 | already thin |
| S0161L01 | 2/4 | 2/4 | already thin |
| S0161L02 | 1/3 | 1/3 | already thin |
| S0164L01 | 2/5 | 2/5 | already thin |
| S0166L01 | 2/4 | 2/4 | already thin |
| S0167L01 | 2/4 | 1/4 | already thin |
| S0168L01 | 2/5 | 2/5 | already thin |
| S0168L02 | 2/5 | 2/5 | already thin |
| S0168L03 | 2/5 | 2/5 | already thin |
| S0171L01 | 2/3 | 2/3 | already thin |
| S0171L02 | 2/3 | 2/3 | already thin |
| S0172L01 | 2/5 | 2/5 | already thin |
| S0173L01 | 1/2 | 1/2 | already thin |
| S0173L02 | 2/4 | 2/4 | already thin |
| S0175L01 | 2/4 | 2/4 | already thin |
| S0176L01 | 2/2 | 2/2 | already thin |
| S0176L02 | 2/5 | 2/5 | already thin |
| S0176L03 | 2/5 | 2/5 | already thin |
| S0177L01 | 2/5 | 2/5 | already thin |
| S0178L01 | 2/4 | 2/4 | already thin |
| S0181L01 | 2/5 | 2/5 | already thin |
| S0181L02 | 2/4 | 2/3 | already thin |
| S0181L03 | 2/5 | 2/5 | already thin |
| S0181L04 | 2/3 | 2/3 | already thin |
| S0181L05 | 2/5 | 2/5 | already thin |
| S0182L01 | 2/4 | 2/4 | already thin |
| S0182L02 | 2/4 | 2/4 | already thin |
| S0183L02 | 2/4 | 2/3 | already thin |
| S0184L01 | 2/4 | 2/4 | already thin |
| S0185L01 | 2/2 | 2/2 | already thin |
| S0187L01 | 2/5 | 2/5 | already thin |
| S0189L01 | 2/5 | 2/5 | already thin |
| S0190L01 | 2/4 | 2/4 | already thin |
| S0192L01 | 2/6 | 2/6 | already thin |
| S0195L01 | 1/4 | 1/4 | already thin |
| S0195L03 | 2/6 | 2/6 | already thin |
| S0196L01 | 2/4 | 2/4 | already thin |
| S0197L01 | 2/4 | 2/4 | already thin |
| S0197L02 | 2/3 | 2/3 | already thin |
| S0198L01 | 2/5 | 2/5 | already thin |
| S0198L02 | 2/5 | 2/5 | already thin |
| S0201L02 | 2/2 | 2/2 | already thin |
| S0202L01 | 2/4 | 2/4 | already thin |
| S0202L03 | 2/3 | 2/2 | already thin |
| S0203L01 | 2/2 | 2/2 | already thin |
| S0203L02 | 2/4 | 2/4 | already thin |
| S0203L03 | 2/3 | 2/3 | already thin |
| S0204L01 | 2/4 | 2/4 | already thin |
| S0204L02 | 2/2 | 2/2 | already thin |
| S0205L02 | 2/5 | 2/5 | already thin |
| S0206L01 | 2/3 | 2/3 | already thin |
| S0206L02 | 2/3 | 2/3 | already thin |
| S0209L01 | 2/4 | 2/4 | already thin |
| S0209L02 | 2/4 | 2/4 | already thin |
| S0210L01 | 2/5 | 2/5 | already thin |
| S0210L02 | 2/4 | 2/4 | already thin |
| S0212L01 | 2/3 | 2/3 | already thin |
| S0213L01 | 2/5 | 2/4 | already thin |
| S0213L02 | 2/5 | 2/5 | already thin |
| S0214L02 | 2/4 | 2/4 | already thin |
| S0214L03 | 2/4 | 2/4 | already thin |
| S0215L01 | 2/5 | 2/4 | already thin |
| S0216L01 | 2/3 | 2/3 | already thin |
| S0217L01 | 2/5 | 2/5 | already thin |
| S0217L02 | 2/5 | 2/5 | already thin |
| S0217L03 | 2/3 | 2/3 | already thin |
| S0217L04 | 2/5 | 2/5 | already thin |
| S0218L01 | 2/2 | 2/2 | already thin |
| S0220L01 | 2/4 | 2/4 | already thin |
| S0220L02 | 2/4 | 2/4 | already thin |
| S0223L01 | 2/5 | 2/5 | already thin |
| S0225L01 | 1/5 | 1/5 | already thin |
| S0225L02 | 2/5 | 2/5 | already thin |
| S0226L01 | 1/3 | 1/3 | already thin |
| S0227L01 | 1/3 | 1/3 | already thin |
| S0229L01 | 1/2 | 1/2 | already thin |
| S0229L02 | 2/4 | 2/4 | already thin |
| S0230L02 | 2/5 | 2/5 | already thin |
| S0231L02 | 2/5 | 2/5 | already thin |
| S0248L01 | 0/3 | 0/3 | already thin |
| S0248L02 | 2/5 | 2/5 | already thin |
| S0251L01 | 2/4 | 2/4 | already thin |
| S0281L03 | 3/3 | 3/3 | already thin |
| S0282L01 | 3/4 | 3/4 | already thin |

