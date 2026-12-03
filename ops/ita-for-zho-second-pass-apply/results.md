# ita_for_zho second pass — what was applied (cs #201·AO, 3 Dec)

Plan #954·AN families Q1–Q4, Kai "2. Yes" 3 Dec 00:24Z. Every op was checked against the live text before writing (77/77 plan items matched live, 0 drift). Edit events: Q3 862341bb, Q1 d7877f6a, Q2+Q4 25d1804a; clips linked in 36c1f932. Seeds 174/265 (family 5) and H1/H2/H3 stay held, untouched.

**Audio:** 941 characters, 38 clips recorded, 11 reused from the library. **Held:** 1 item (1.l03). **Silent:** 0 slots (2 filled with an existing Azure take). Every new clip is UNHEARD.

## Held / silent

| item | what | why |
|---|---|---|
| 1.l03 | S0203L01 → cosa faresti (merge) | refused by the database: S0203L01 would be left with only its bare echo row (DEBUT_WITHOUT_PRACTICE). Not forced; nothing written. |
| 2.02 | S0041L01 known 「我感觉」 | not silent: a new Cartesia take was refused (EXISTS_IN_LANGUAGE), so the existing Azure Xiaochen take is linked (ev 90b2e90c). The voice differs from the course's Cartesia prompts; re-record with a grant later if wanted. |
| 4.04 | S0254L01 known 「从早上」 | not silent: a new Cartesia take was refused (EXISTS_IN_LANGUAGE), so the existing Azure Xiaochen take is linked (ev 90b2e90c). The voice differs from the course's Cartesia prompts; re-record with a grant later if wanted. |

## Applied, op by op

| family | item | op | id | before | after |
|---|---|---|---|---|---|
| Q3 duplicate tiles | 3.01 | phrase.delete | S0005L01C01 | 我 / io | (deleted) |
| Q3 duplicate tiles | 3.02 | phrase.delete | S0008L03C01 | 我 / io | (deleted) |
| Q3 duplicate tiles | 3.03 | phrase.delete | S0009L01C01 | 我 / io | (deleted) |
| Q3 duplicate tiles | 3.04 | phrase.delete | S0025L05C01 | 帮 / aiutare | (deleted) |
| Q3 duplicate tiles | 3.05 | phrase.delete | S0052L02C01 | 过去 / a | (deleted) |
| Q3 duplicate tiles | 3.06 | phrase.delete | S0062L02C01 | 同样的 / lo stesso | (deleted) |
| Q3 duplicate tiles | 3.07 | phrase.delete | S0063L03C01 | 你 / tu | (deleted) |
| Q3 duplicate tiles | 3.08 | phrase.delete | S0069L02C01 | 顾 / al | (deleted) |
| Q3 duplicate tiles | 3.09 | phrase.delete | S0071L01C01 | 我们 / noi | (deleted) |
| Q3 duplicate tiles | 3.10 | phrase.delete | S0071L02C01 | 真 / vera | (deleted) |
| Q3 duplicate tiles | 3.10 | phrase.delete | S0248L01U04 | 这件事真的是垃圾。 / questa cosa è una vera schifezza | (deleted) |
| Q3 duplicate tiles | 3.11 | phrase.delete | S0072L01C01 | 我 / io | (deleted) |
| Q3 duplicate tiles | 3.12 | phrase.delete | S0076L03C02 | 多 / molto | (deleted) |
| Q3 duplicate tiles | 3.13 | phrase.delete | S0086L03C01 | 很 / molto | (deleted) |
| Q3 duplicate tiles | 3.14 | phrase.delete | S0196L02C01 | 最新 / l' | (deleted) |
| Q3 duplicate tiles | 3.15 | phrase.delete | S0196L02C02 | 的 / ultima | (deleted) |
| Q3 duplicate tiles | 3.16 | phrase.delete | S0211L01C01 | 他们 / loro | (deleted) |
| Q3 duplicate tiles | 3.17 | phrase.delete | S0222L01C01 | 他 / lui | (deleted) |
| Q3 duplicate tiles | 3.18 | phrase.delete | S0223L01C01 | 他 / lui | (deleted) |
| Q3 duplicate tiles | 3.19 | phrase.delete | S0224L02C01 | 他 / lui | (deleted) |
| Q3 duplicate tiles | 3.01 | lego.update | S0005L01 | [{'known': '我', 'target': 'io'}, {'known': '要', 'target': 'vado a'}] | [{'known': '要', 'target': 'vado a'}] |
| Q3 duplicate tiles | 3.02 | lego.update | S0008L03 | [{'known': '我', 'target': 'io'}, {'known': '的意思', 'target': 'intendo'}] | [{'known': '的意思', 'target': 'intendo'}] |
| Q3 duplicate tiles | 3.03 | lego.update | S0009L01 | [{'known': '我', 'target': 'io'}, {'known': '说', 'target': 'parlo'}] | [{'known': '说', 'target': 'parlo'}] |
| Q3 duplicate tiles | 3.04 | lego.update | S0025L05 | [{'known': '帮', 'target': 'aiutare'}, {'known': '我', 'target': 'mi'}] | [{'known': '我', 'target': 'mi'}] |
| Q3 duplicate tiles | 3.05 | lego.update | S0052L02 | [{'known': '他', 'target': 'voleva'}, {'known': '过去', 'target': 'a'}] | [{'known': '他', 'target': 'voleva'}] |
| Q3 duplicate tiles | 3.06 | lego.update | S0062L02 | [{'known': '同样的', 'target': 'lo stesso', 'introduce': False}, {'known': '时间', 'target': 'tempo'}] | [{'known': '时间', 'target': 'tempo'}] |
| Q3 duplicate tiles | 3.07 | lego.update | S0063L03 | [{'known': '你', 'target': 'tu'}, {'known': '确定', 'target': 'sei sicuro di'}] | [{'known': '确定', 'target': 'sei sicuro di'}] |
| Q3 duplicate tiles | 3.08 | lego.update | S0069L02 | [{'known': '照', 'target': 'badare'}, {'known': '顾', 'target': 'al'}] | [{'known': '照', 'target': 'badare'}] |
| Q3 duplicate tiles | 3.09 | lego.update | S0071L01 | [{'known': '我们', 'target': 'noi'}, {'known': '不想', 'target': 'non volevamo'}] | [{'known': '不想', 'target': 'non volevamo'}] |
| Q3 duplicate tiles | 3.10 | lego.update | S0071L02 | [{'known': '真', 'target': 'vera'}, {'known': '相', 'target': 'la verità'}] | [{'known': '相', 'target': 'la verità'}] |
| Q3 duplicate tiles | 3.11 | lego.update | S0072L01 | [{'known': '我', 'target': 'io'}, {'known': '觉得', 'target': 'penso che'}] | [{'known': '觉得', 'target': 'penso che'}] |
| Q3 duplicate tiles | 3.12 | lego.update | S0076L03 | [{'known': '"这么"', 'target': '"quanto"'}, {'known': '"多"', 'target': '"molto"'}] | [{'known': '"这么"', 'target': '"quanto"'}] |
| Q3 duplicate tiles | 3.13 | lego.update | S0086L03 | [{'known': '"很"', 'target': '"molto"'}, {'known': '"可惜"', 'target': '"purtroppo"'}] | [{'known': '"可惜"', 'target': '"purtroppo"'}] |
| Q3 duplicate tiles | 3.14,3.15 | lego.update | S0196L02 | 最新的 / l'ultima (tiles: 最新, 的) | 最新的 / l'ultima |
| Q3 duplicate tiles | 3.16 | lego.update | S0211L01 | 他们不想 / non volevano (tiles: 他们) | 他们不想 / non volevano |
| Q3 duplicate tiles | 3.17 | lego.update | S0222L01 | 他在试着 / sta cercando di (tiles: 他) | 他在试着 / sta cercando di |
| Q3 duplicate tiles | 3.18 | lego.update | S0223L01 | 他会问 / ti chiederà (tiles: 他) | 他会问 / ti chiederà |
| Q3 duplicate tiles | 3.19 | lego.update | S0224L02 | 他开始了 / ha cominciato a (tiles: 他) | 他开始了 / ha cominciato a |
| Q1 same Chinese, two Italian | 1.02 | phrase.update | S0151L02U04 | 那会发生的事很有趣。 / era interessante quello che sarebbe successo | 那本来会发生的事很有趣。 / era interessante quello che sarebbe successo |
| Q1 same Chinese, two Italian | 1.02 | phrase.update | S0151L02U03 | 我知道那不会发生。 / so che non sarebbe successo | 我知道那本来不会发生。 / so che non sarebbe successo |
| Q1 same Chinese, two Italian | 1.02 | phrase.delete | S0151L02U02 | 那现在不会发生。 / non sarebbe successo adesso | (deleted) |
| Q1 same Chinese, two Italian | 1.02 | phrase.delete | S0151L02B03 | 会发生得好 / sarebbe successo bene | (deleted) |
| Q1 same Chinese, two Italian | 1.04 | lego.update | S0248L02 | 回来 / indietro | 要回来 / indietro |
| Q1 same Chinese, two Italian | 1.07 | phrase.delete | S0117L03U02 | 我们做得好 / abbiamo fatto bene | (deleted) |
| Q1 same Chinese, two Italian | 1.r01 | phrase.delete | S0009L02U04 | 我想和你说一点意大利语。 / voglio parlare un po’ italiano con te | (deleted) |
| Q1 same Chinese, two Italian | 1.r02 | phrase.delete | S0009L02U01 | 我想说一点意大利语。 / voglio parlare un po’ italiano | (deleted) |
| Q1 same Chinese, two Italian | 1.r03 | phrase.delete | S0063L03U05 | 你确定你不介意帮我吗？ / sei sicuro di non avere problemi a aiutarmi? | (deleted) |
| Q1 same Chinese, two Italian | 1.r04 | phrase.delete | S0065L03U02 | 花时间测试自己很重要。 / prendersi del tempo per mettersi alla prova è importante | (deleted) |
| Q1 same Chinese, two Italian | 1.r05 | phrase.delete | S0147L03U01 | 她看到我紧张的时候对我很好。 / è stata molto gentile con me quando ha visto che ero nervoso | (deleted) |
| Q1 same Chinese, two Italian | 1.r06 | phrase.delete | S0149L03U01 | 这个不是很难所以我希望你会很快做完。 / non è molto difficile quindi spero che tu finisca presto | (deleted) |
| Q1 same Chinese, two Italian | 1.r07 | phrase.delete | S0157L01U01 | 我下个月不能在那里。 / non posso essere lì il mese prossimo | (deleted) |
| Q1 same Chinese, two Italian | 1.r08 | phrase.delete | S0182L02U01 | 你有没有看到我的钥匙？ / hai visto le mie chiavi? | (deleted) |
| Q1 same Chinese, two Italian | 1.r09 | phrase.delete | S0187L01U01 | 到目前为止我很高兴。 / finora sono molto felice | (deleted) |
| Q1 same Chinese, two Italian | 1.r10 | phrase.delete | S0192L01U01 | 我明天晚上很忙。 / domani sera sono molto occupato | (deleted) |
| Q1 same Chinese, two Italian | 1.r11 | phrase.delete | S0193L01U01 | 对不起，但是我今天太忙了。 / mi dispiace, ma sono troppo occupato oggi | (deleted) |
| Q1 same Chinese, two Italian | 1.r12 | phrase.delete | S0199L01U01 | 我朋友以前在办公室工作。 / il mio amico lavorava in ufficio | (deleted) |
| Q1 same Chinese, two Italian | 1.r13 | phrase.delete | S0205L01U01 | 我忘了我想说的词。 / ho dimenticato la parola che volevo dire | (deleted) |
| Q1 same Chinese, two Italian | 1.r14 | phrase.delete | S0210L02U01 | 他们觉得我们需要讨论这个问题。 / pensano che dobbiamo discutere di questo problema | (deleted) |
| Q1 same Chinese, two Italian | 1.r15 | phrase.delete | S0216L01U02 | 我昨天见了一个人。 / ho visto qualcuno ieri | (deleted) |
| Q1 same Chinese, two Italian | 1.r16 | phrase.delete | S0215L01U02 | 我今晚出去了。 / sono uscito questa sera | (deleted) |
| Q1 same Chinese, two Italian | 1.r17 | phrase.delete | S0225L02U03 | 他会给一个答案。 / lui darebbe una risposta | (deleted) |
| Q1 same Chinese, two Italian | 1.r18 | phrase.delete | S0238L02U02 | 你认识我吗？ / tu conosci me? | (deleted) |
| Q1 same Chinese, two Italian | 1.r19 | phrase.delete | S0040L01B01 | 感觉怎么样? / come ti senti? | (deleted) |
| Q1 same Chinese, two Italian | 1.r20 | phrase.delete | S0054L01B03 | 我们之前想开始多学 / volevamo cominciare a imparare | (deleted) |
| Q1 same Chinese, two Italian | 1.r21 | phrase.delete | S0091L01B02 | 很难思考 / difficile pensare | (deleted) |
| Q1 same Chinese, two Italian | 1.r22 | phrase.delete | S0103L01B01 | 听很好 / sentire bene | (deleted) |
| Q1 same Chinese, two Italian | 1.r23 | phrase.delete | S0106L01B01 | 觉得开心很好 / sentirci felici bene | (deleted) |
| Q1 same Chinese, two Italian | 1.r24 | phrase.delete | S0106L02B03 | 努力很好 / lavorare duro bene | (deleted) |
| Q1 same Chinese, two Italian | 1.r25 | phrase.delete | S0116L01B01 | 最好的选择 / la scelta migliore | (deleted) |
| Q1 same Chinese, two Italian | 1.r26 | phrase.delete | S0182L02B01 | 钥匙。 / le chiavi | (deleted) |
| Q1 same Chinese, two Italian | 1.d01 | phrase.update | S0003L03U01 | 我在试着多说意大利语。 / sto cercando di parlare italiano il più spesso possibile | 我在试着尽量多说意大利语。 / sto cercando di parlare italiano il più spesso possibile |
| Q1 same Chinese, two Italian | 1.d02 | phrase.update | S0022L02U05 | 我想快点见人 / voglio incontrare qualcun altro in fretta | 我想快点见别人。 / voglio incontrare qualcun altro in fretta |
| Q1 same Chinese, two Italian | 1.d03 | phrase.update | S0022L02U03 | 我在试着见一些人 / sto cercando di incontrare qualcun altro | 我在试着见别人。 / sto cercando di incontrare qualcun altro |
| Q1 same Chinese, two Italian | 1.d04 | phrase.update | S0033L02B01 | 学意大利语 / stai imparando l'italiano | 你在学意大利语 / stai imparando l'italiano |
| Q1 same Chinese, two Italian | 1.d05 | phrase.update | S0222L01U02 | 他在试着解释。 / sta cercando di spiegare qualcosa | 他在试着解释一些东西。 / sta cercando di spiegare qualcosa |
| Q1 same Chinese, two Italian | 1.d06 | phrase.update | S0227L02U01 | 那个男人会告诉我。 / quell'uomo mi dirà qualcosa | 那个男人会告诉我一些东西。 / quell'uomo mi dirà qualcosa |
| Q1 same Chinese, two Italian | 1.l01 | lego.update | S0139L01 | 对不起 / dispiace | 对不起 / mi dispiace |
| Q1 same Chinese, two Italian | 1.l02 | lego.update | S0184L03 | 在办公室 / ufficio | 在办公室 / in ufficio |
| Q1 same Chinese, two Italian | 1.l04 | lego.update | S0225L02 | 一个答案 / risposta | 一个答案 / una risposta |
| Q1 same Chinese, two Italian | 1.l05 | lego.update | S0296L01 | 我需要 / avevo | 我需要 / avevo bisogno |
| Q1 same Chinese, two Italian | 1.l05 | phrase.delete | S0296L01B02 | 我过去有很多工作 / avevo molto lavoro | (deleted) |
| Q1 same Chinese, two Italian | 1.l05 | phrase.delete | S0296L01U01 | 我过去有时间。 / avevo tempo | (deleted) |
| Q1 same Chinese, two Italian | 1.l05 | phrase.delete | S0296L01U02 | 我过去有会议。 / avevo una riunione | (deleted) |
| Q1 same Chinese, two Italian | 1.l05 | phrase.delete | S0296L01U05 | 我过去有足够时间。 / avevo abbastanza tempo | (deleted) |
| Q2 untaught words | 2.01 | lego.update | S0029L03 | 尽快 / appena posso | 尽快 / appena posso |
| Q2 untaught words | 2.02 | lego.update | S0041L01 | 感觉 / mi sento | 我感觉 / mi sento |
| Q2 untaught words | 2.03 | lego.update | S0063L01 | 帮我 / aiutarmi | 帮我 / aiutarmi |
| Q2 untaught words | 2.04 | lego.update | S0064L01 | 容易 / facile | 容易 / facile |
| Q2 untaught words | 2.05 | lego.update | S0137L02 | 完美的 / perfetti | 完美 / essere perfetti |
| Q2 untaught words | 2.06 | lego.update | S0233L02 | 认识 / conosce | 认识 / conosce |
| Q2 untaught words | 2.07 | lego.insert | {"seed_number": 278, "lego_index": 2} | (new) | 你必须 / dovevi |
| Q2 untaught words | 2.07 | phrase.insert | S0278L02B01 | (new) | 你必须 / dovevi |
| Q2 untaught words | 2.07 | phrase.insert | S0278L02B02 | (new) | 你必须昨晚完成 / dovevi finire ieri sera |
| Q2 untaught words | 2.07 | phrase.delete | S0278L01B02 | 你必须昨晚完成 / dovevi finire ieri sera | (deleted) |
| Q2 untaught words | 2.08 | phrase.delete | S0001L05U03 | 现在该走了。 / È ora di andare adesso. | (deleted) |
| Q2 untaught words | 2.08 | phrase.delete | S0094L01U02 | 唯一的时间是现在。 / il solo momento è ora | (deleted) |
| Q2 untaught words | 2.08 | phrase.delete | S0098L02U04 | 我回答以前你能告诉我别的吗？ / Puoi dirmi qualcos'altro prima che risponda? | (deleted) |
| Q2 untaught words | 2.08 | phrase.delete | S0089L01U06 | 你做了你需要做的。 / Hai fatto quello che dovevi fare. | (deleted) |
| Q2 untaught words | 2.08 | phrase.delete | S0179L03U06 | 如果做不完你要做什么？ / cosa farai se non riesci a finire? | (deleted) |
| Q2 untaught words | 2.08 | phrase.insert | S0278L02U01 | (new) | 你做了你需要做的。 / Hai fatto quello che dovevi fare. |
| Q4 gapped LEGOs | 4.01 | lego.update | S0053L02 | 在...里 / nella (tiles: 在, 里) | 在包里 / nella borsa |
| Q4 gapped LEGOs | 4.01 | phrase.delete | S0053L02B01 | 在...里 / nella | (deleted) |
| Q4 gapped LEGOs | 4.01 | phrase.delete | S0053L02C01 | 里 / borsa | (deleted) |
| Q4 gapped LEGOs | 4.02 | lego.update | S0088L01 | 跟...人说话 / parlare con persone che (tiles: 跟, 人说话) | 跟人说话 / parlare con persone |
| Q4 gapped LEGOs | 4.02 | phrase.update | S0088L01B01 | 跟...人说话 / parlare con persone che | 跟人说话 / parlare con persone |
| Q4 gapped LEGOs | 4.02 | phrase.delete | S0088L01C01 | 跟 / con persone che | (deleted) |
| Q4 gapped LEGOs | 4.02 | phrase.delete | S0088L01C02 | 人说话 / parlare | (deleted) |
| Q4 gapped LEGOs | 4.03 | lego.update | S0251L01 | 直到……之后 / fino a dopo | 直到之后 / fino a dopo |
| Q4 gapped LEGOs | 4.03 | phrase.update | S0251L01B01 | 直到……之后 / fino a dopo | 直到之后 / fino a dopo |
| Q4 gapped LEGOs | 4.04 | lego.update | S0254L01 | 从……起 / dalla | 从早上 / dalla mattina |

## Intros re-recorded (presentation clips, Cartesia zh f9a4b3a6)

| LEGO | line | clip | source |
|---|---|---|---|
| S0232L02 | 意大利语里。说别人的时候，「记住」。如「我认识一个老女人能记住答案。」。是： | 38b28782 | rendered |
| S0151L02 | 意大利语里。说本来会发生的事时，「会发生」。如「那不是我希望会发生的事情。」。是： | b77f0352 | rendered |
| S0201L01 | 意大利语里。说本来会发生的事时，「会发生什么」。如「我们想知道会发生什么。」。是： | 53b8244b | rendered |
| S0135L02 | 意大利语里。说东西好的时候，「好」。如「我不知道为什么你觉得那么好。」。是： | be5c10a1 | rendered |
| S0248L02 | 意大利语里。「要回来」。如「我觉得那部电影很差，我想把钱要回来。」。是： | 4e92d914 | library |
| S0037L01 | 意大利语里。说已经开始的时候，「开始」。如「我上个月开始仔细想它。」。是： | 79a952c9 | rendered |
| S0083L02 | 意大利语里。后面接动作的时候，「关于」。如「我同意你说的关于你朋友的事。」。是： | cc5d4fb3 | rendered |
| S0117L03 | 意大利语里。说我们做过的事时，「我们」。如「我肯定比上次我们聊天的时候做得好。」。是： | 9868c906 | rendered |
| S0162L01 | 意大利语里。问觉得怎么样的时候，「它」。是： | 99202d40 | rendered |
| S0197L02 | 意大利语里。说某人工作的时候，「工作」。是： | 817935c9 | rendered |
| S0273L01 | 意大利语里。说一份工作的时候，「工作」。如「不行，很遗憾，我工作太多。」。是： | 754a6c66 | rendered |
| S0139L01 | 意大利语里。「对不起」。如「对不起我需要这么早走。」。是： | 35dda80d | rendered |
| S0184L03 | 意大利语里。「在办公室」。如「是的，我刚才在办公室看到了。」。是： | 3e058108 | rendered |
| S0225L02 | 意大利语里。「一个答案」。如「如果他能的话，他会给你一个答案。」。是： | 9178ae6c | library |
| S0296L01 | 意大利语里。说过去需要的时候，「我需要」。如「我说我需要多一点时间。」。是： | 04e67f7b | rendered |
| S0029L03 | 意大利语里。说自己的时候，「尽快」。如「我期待尽快说得更好。」。是： | c173390e | rendered |
| S0028L02 | 意大利语里。说对方的时候，「尽快」。如「尽快开始说话是有用的。」。是： | 26bbfa80 | rendered |
| S0041L01 | 意大利语里。「我感觉」。如「我感觉还可以,但是我开始感觉累了。」。是： | 5b195d37 | rendered |
| S0063L01 | 意大利语里。「帮我」。如「你确定你不介意帮我吗？」。是： | df8e8724 | rendered |
| S0025L05 | 意大利语里。问对方会不会帮的时候，「帮我」。如「你会在我要走之前帮我吗?」。是： | ea14f32c | rendered |
| S0064L01 | 意大利语里。「容易」。如「学意大利语不容易但是很有趣。」。是： | bd90901b | rendered |
| S0024L02 | 意大利语里。说怎么做的时候，「容易」。如「我不会容易记住。」。是： | 24de0ed6 | rendered |
| S0137L02 | 意大利语里。「完美」。如「经常说话比完美更重要。」。是： | 45d47330 | rendered |
| S0233L02 | 意大利语里。说别人认识的时候，「认识」。如「我认识一个年轻女人认识你姐姐。」。是： | abb599d2 | rendered |
| S0278L02 | 意大利语里。说过去必须的时候，「你必须」。是： | 4573a33a | rendered |
| S0053L02 | 意大利语里。「在包里」。是： | 44eaa0e5 | rendered |
| S0088L01 | 意大利语里。「跟人说话」。是： | 3e41ca67 | rendered |
| S0251L01 | 意大利语里。「直到之后」。是： | 6541d412 | rendered |
| S0254L01 | 意大利语里。「从早上」。是： | 7a977fc1 | rendered |

Characters per item: 1.01 38, 1.02 105, 1.03 38, 1.05 37, 1.06 40, 1.07 43, 1.08 22, 1.09 61, 1.l01 29, 1.l02 33, 1.l05 38, 2.01 69, 2.02 35, 2.03 68, 2.04 64, 2.05 28, 2.06 41, 2.07 26, 4.01 14, 4.02 19, 4.03 19, 4.04 14, 1.d01 13, 1.d02 8, 1.d03 8, 1.d04 7, 1.d05 11, 1.d06 13.

What each item was fixing (plan wording):

- **3.01** — S0005L01C01: tile 我 = io, LEGO 我要 = vado a.
- **3.02** — S0008L03C01: tile 我 = io, LEGO cosa intendo.
- **3.03** — S0009L01C01: tile 我 = io, LEGO parlo.
- **3.04** — S0025L05C01: tile 帮 = aiutare, LEGO mi aiuterai.
- **3.05** — S0052L02C01: tile 过去 = a, LEGO voleva.
- **3.06** — S0062L02C01: tile 同样的 = lo stesso, LEGO allo stesso tempo.
- **3.07** — S0063L03C01: tile 你 = tu, LEGO sei sicuro di.
- **3.08** — S0069L02C01: tile 顾 = al, LEGO 照顾 = badare.
- **3.09** — S0071L01C01: tile 我们 = noi, LEGO non volevamo.
- **3.10** — S0071L02C01: tile 真 = vera, LEGO la verità.
- **3.11** — S0072L01C01: tile 我 = io, LEGO penso che.
- **3.12** — S0076L03C02: tile 多 = molto, LEGO quanto.
- **3.13** — S0086L03C01: tile 很 = molto, LEGO purtroppo.
- **3.14** — S0196L02C01: tile 最新 = l', LEGO l'ultima (pieces swapped).
- **3.15** — S0196L02C02: tile 的 = ultima, LEGO l'ultima (pieces swapped).
- **3.16** — S0211L01C01: tile 他们 = loro, LEGO non volevano.
- **3.17** — S0222L01C01: tile 他 = lui, LEGO sta cercando di.
- **3.18** — S0223L01C01: tile 他 = lui, LEGO ti chiederà.
- **3.19** — S0224L02C01: tile 他 = lui, LEGO ha cominciato a.
- **3.14,3.15** — 
- **1.02** — 会发生(什么) = cosa succederà (S0012L02) but also sarebbe successo (S0151L02) / cosa sarebbe successo (S0201L01). Chinese has no tense; "would have happened" needs a cue.
- **1.04** — 回来 = tornare (S0016L02) and 回来 = indietro (S0248L02).
- **1.07** — 我们 = abbiamo (S0117L03) and 我们 = noi (S0271L01).
- **1.r01** — S0009L02U04: same Chinese as another played prompt, different Italian.
- **1.r02** — S0009L02U01: same Chinese as another played prompt, different Italian.
- **1.r03** — S0063L03U05: same Chinese as another played prompt, different Italian.
- **1.r04** — S0065L03U02: same Chinese as another played prompt, different Italian.
- **1.r05** — S0147L03U01: same Chinese as another played prompt, different Italian.
- **1.r06** — S0149L03U01: same Chinese as another played prompt, different Italian.
- **1.r07** — S0157L01U01: same Chinese as another played prompt, different Italian.
- **1.r08** — S0182L02U01: same Chinese as another played prompt, different Italian.
- **1.r09** — S0187L01U01: same Chinese as another played prompt, different Italian.
- **1.r10** — S0192L01U01: same Chinese as another played prompt, different Italian.
- **1.r11** — S0193L01U01: same Chinese as another played prompt, different Italian.
- **1.r12** — S0199L01U01: same Chinese as another played prompt, different Italian.
- **1.r13** — S0205L01U01: same Chinese as another played prompt, different Italian.
- **1.r14** — S0210L02U01: same Chinese as another played prompt, different Italian.
- **1.r15** — S0216L01U02: same Chinese as another played prompt, different Italian.
- **1.r16** — S0215L01U02: same Chinese as another played prompt, different Italian.
- **1.r17** — S0225L02U03: same Chinese as another played prompt, different Italian.
- **1.r18** — S0238L02U02: same Chinese as another played prompt, different Italian.
- **1.r19** — S0040L01B01: same Chinese as another played prompt, different Italian.
- **1.r20** — S0054L01B03: same Chinese as another played prompt, different Italian.
- **1.r21** — S0091L01B02: same Chinese as another played prompt, different Italian.
- **1.r22** — S0103L01B01: same Chinese as another played prompt, different Italian.
- **1.r23** — S0106L01B01: same Chinese as another played prompt, different Italian.
- **1.r24** — S0106L02B03: same Chinese as another played prompt, different Italian.
- **1.r25** — S0116L01B01: same Chinese as another played prompt, different Italian.
- **1.r26** — S0182L02B01: same Chinese as another played prompt, different Italian.
- **1.d01** — S0003L03U01: same Chinese as another played prompt, but the Italian really says something more.
- **1.d02** — S0022L02U05: same Chinese as another played prompt, but the Italian really says something more.
- **1.d03** — S0022L02U03: same Chinese as another played prompt, but the Italian really says something more.
- **1.d04** — S0033L02B01: same Chinese as another played prompt, but the Italian really says something more.
- **1.d05** — S0222L01U02: same Chinese as another played prompt, but the Italian really says something more.
- **1.d06** — S0227L02U01: same Chinese as another played prompt, but the Italian really says something more.
- **1.l01** — S0139L01: the LEGO teaches 对不起 = dispiace, then its own BUILD row prompts the same Chinese for mi dispiace.
- **1.l02** — S0184L03: the LEGO teaches 在办公室 = ufficio, then its own BUILD row prompts the same Chinese for in ufficio.
- **1.l04** — S0225L02: the LEGO teaches 一个答案 = risposta, then its own BUILD row prompts the same Chinese for una risposta.
- **1.l05** — S0296L01: the LEGO teaches 我需要 = avevo, then its own BUILD row prompts the same Chinese for avevo bisogno.
- **2.01** — S0029L03 尽快 = appena posso is not-new, but posso is first taught at seed 276. Only the seed-29 sentence uses it.
- **2.02** — S0041L01 感觉 = mi sento is not-new; sento is first taught at 114 and 5 rows use it before then. 感觉 is already S0026L02 = sentirmi.
- **2.03** — S0063L01 帮我 = aiutarmi is not-new and aiutarmi is taught nowhere; 14 played rows use it (seed 63 onwards). S0226L02 is its twin.
- **2.04** — S0064L01 容易 = facile is not-new and facile is taught nowhere; 19 played rows use it.
- **2.05** — S0137L01 是 = essere is not-new and essere is taught nowhere; 30 played rows use it. 是 is not even in seed 137, and 是 = è everywhere (K24: basic, early).
- **2.06** — S0233L02 认识 = conosce is not-new and conosce is taught nowhere; 12 played rows use it. S0290L02 is its twin.
- **2.07** — S0207L02 你需要 = dovevi sits in a seed with no new LEGO, and dovevi is taught nowhere, yet seed 278's own sentence "Dovevi finire tutto ieri sera?" and a BUILD row use it.
- **2.08** — #219 placed three dark seeds' sentences under early LEGOs that break P26's own condition ("at whose seed every word is already taught"): seed 93 "È ora di andare adesso." under S0001L05 (seed 1; ora is taught nowhere), seed 207 under S0089L01 (dovevi taught nowhere), seed 250 under S0098L02 (risponda taught nowhere).
- **4.01** — S0053L02 在...里 = nella: a gapped prompt (L32: "absolutely no gapped LEGOs"); its tile 里 = borsa is also wrong.
- **4.02** — S0088L01 跟...人说话 = parlare con persone che: gapped Chinese; its tiles (跟 = con persone che, 人说话 = parlare) are wrong.
- **4.03** — S0251L01 直到……之后 = fino a dopo: gapped (full-width …… which the 30 Nov scan did not detect).
- **4.04** — S0254L01 从……起 = dalla: gapped (full-width ……, missed by the scan); 起 is not in seed 254.
- **1.l03** — S0203L01: the LEGO teaches 你会怎么做 = faresti, then its own BUILD row prompts the same Chinese for cosa faresti?.
