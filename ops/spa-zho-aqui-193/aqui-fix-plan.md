# spa_for_zho: the aquí fix plan (cs #193, 3 Dec 2026)

**PLAN ONLY. Nothing has been written to the course and no audio was made.** Read from the nightly QA copy `ssi_copy_20261202t033000z`.

> **For the later apply: write the rows FIRST, then render the audio** (record-after-rows). The female/male speaker preparation reads the row text, so it must see the new text.

## The totals

- **Rows with "aquí" in the Spanish: 379.** That is 373 practice rows, 1 LEGO and 5 seed sentences, across all 668 seeds. By seed band: 0–49: 14, 50–99: 17, 100–149: 10, 150–199: 40, 200–249: 171, 250–299: 117, 300–349: 7, 500–549: 2, 550–599: 1. The scan saw only seeds 150–300.
- **DROP aquí** (the Chinese has no "here" or "there"): **290**.
- **THERE** (the Chinese says 那里/那边): **26**. allí is not taught until S0289L02 (ahí at S0258L01), so it cannot be used in seeds 196–289 (P1/K14). In 24 rows the plan changes the **Chinese** 那里 to 这里 and keeps the Spanish. In S0258 the trailing aquí is dropped because "de ahí" already says 那边. S0289L01 #4 gets the same Chinese fix. **Kai's choice:** if you want allí anyway, that costs 1,256 Spanish characters across 25 rows and breaks P1 in each of them.
- **KEEP** (the Chinese has 这里/这儿/这附近): **59**. That includes all 5 seed sentences and the LEGO S0034L05 "她们在这里 | están aquí". 2 of them still change: S0276L01 #4 has aquí twice, so one is dropped. S0135 "ir aquí" is flagged but left alone.
- **AMBIGUOUS: 4**, all about 来/来了 ("come", which implies "here"). The default keeps the Spanish and makes the Chinese say 在这里, because venir is untaught at seed 156 and vino is untaught until seed 414. Two DROP rows (不见了 "missing") are also flagged as ambiguous.
- **Rewordings: 6**, each marked "reworded" in its reason.
- **False positives** against the scan's own detector (seeds 150–300, ending in aquí, no 这 in the Chinese): 307 rows match it. **3 of them are not stray aquí:** all of them 来/来了 rows (the Chinese implies "here"). That matches the scan's 307. The scan's detector also counts the 那里 rows as "no 这里", and those are real faults of a different kind (see THERE). Outside seeds 150–300 there are a further 72 aquí rows, all read here.
- **Duplicates: 18 rows become exact duplicates** (same Chinese AND same Spanish as a sibling in the same basket), so the plan **deletes** them. Another **38 rows become Spanish twins whose Chinese differs**: keep them, flagged (Kai's 1 Dec rule). Plus 1 outright delete (S0246L01 #6, where the Spanish is not what the Chinese says). **Total deletes: 19.** Finding: many baskets already hold the same row without aquí. That suggests aquí was tacked on to make rows look different from each other.
- **The two wrong LEGOs:** S0051L03 西班牙语|amigo should be **朋友|amigo**. S0122L02 主意|buena should be **好|buena**. Their intro texts are wrong too: they say 「事」 and 「经过」. Details below.
- **Characters, Spanish target audio:** Σ len(new Spanish) × 2 voices over every changed row that is not deleted (273 rows) = **15,240 characters**. Deletes cost 0.
- **Characters, Chinese known side:** 29 rows get new Chinese (24 THERE + S0289 + 4 ambiguous) = **254 characters**. Add the two LEGOs: their LEGO clips (朋友 2, 好 1) and their intros (about 12 + 19), so **about 34 characters**. Chinese-side total about **288**.
- **Female-voice variant rows:** none. spa_for_zho has no separate female-variant rows; target2 is the second voice on the same row and is counted in the ×2.
- **Seen, not fixed (outside this plan):** extra "antes", "desde antes", "hoy" or "anoche" words that the Chinese does not say (rows marked ⚑), "pensé" where the Chinese says 你以为, and stray "¿" in the Chinese of S0281L01 #4. These belong to the scan's other rows (#3–#5).

Columns: **seed** = seed · LEGO index · row position (B = build, U = use). **proposed** shows the new Spanish. A new Chinese appears as "ZH→".


## DROP aquí: 290 rows

| seed | LEGO | Chinese | Spanish now | proposed | reason |
|---|---|---|---|---|---|
| 168 L01 #8 U | 让我做\|haga | 你今天想让我做什么? | ¿qué quieres que haga hoy aquí? | ¿qué quieres que haga hoy? | No 这里/那里 in the Chinese: aquí dropped. |
| 174 L01 #5 U | 星期天你想做\|hacer | 你今天想做什么 | ¿qué quieres hacer aquí hoy? | ¿qué quieres hacer hoy? | No 这里/那里 in the Chinese: aquí dropped. |
| 176 L01 #5 U | 去哪里\|adónde | 你想去哪里 | ¿adónde quieres ir aquí? | ¿adónde quieres ir? | No 这里/那里 in the Chinese: aquí dropped. |
| 177 L02 #5 U | 虽然\|aunque | 虽然我想来 | aunque quería venir aquí | aunque quería venir | No 这里/那里 in the Chinese: aquí dropped. |
| 178 L01 #5 U | 你要做什么\|hacer | 你今天要做什么? | ¿qué vas a hacer hoy aquí? | ¿qué vas a hacer hoy? | No 这里/那里 in the Chinese: aquí dropped. |
| 178 L01 #8 U | 你要做什么\|hacer | 你要做别的事情吗 | ¿vas a hacer otra cosa aquí? | ¿vas a hacer otra cosa? | No 这里/那里 in the Chinese: aquí dropped. |
| 179 L01 #7 U | 看书\|leer | 你想看书吗 | ¿quieres leer mi libro aquí? | ¿quieres leer mi libro? | No 这里/那里 in the Chinese: aquí dropped. |
| 180 L01 #4 U | 妈妈\|madre | 我妈妈想来 | mi madre quiere venir aquí | mi madre quiere venir | No 这里/那里 in the Chinese: aquí dropped. |
| 181 L01 #6 U | 看见了\|visto | 我看见了那本书 | he visto ese libro aquí | he visto ese libro | No 这里/那里 in the Chinese: aquí dropped. |
| 181 L02 #4 U | 有没有看到\|has | 你有没有看到那个? | ¿has visto eso aquí? | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #2 (你有没有看到那个 \| ¿has visto eso?) — propose delete.** |
| 181 L03 #4 U | 我的们\|mis | 你看到我的东西了吗 | ¿has visto mis cosas aquí? | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #3 (你看到我的东西了吗 \| ¿has visto mis cosas?) — propose delete.** |
| 181 L04 #4 U | 钥匙\|llaves | 你有没有看到我的钥匙 | ¿has visto mis llaves aquí? | ¿has visto mis llaves? | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #2 (你看到我的钥匙了吗 \| ¿has visto mis llaves?) — Chinese differs: keep, flag. |
| 181 L04 #5 U | 钥匙\|llaves | 我的钥匙不见了 | mis llaves no están aquí | mis llaves no están | AMBIGUOUS. 不见了 = "gone/missing". "mis llaves no están" is natural Spanish for that. |
| 181 L05 #5 U | 某处\|alguna | 它在某处 | está en alguna parte aquí | está en alguna parte | No 这里/那里 in the Chinese: aquí dropped. |
| 182 L02 #7 U | 她们\|las | 我今天见过她们 | las he visto aquí | las he visto | No 这里/那里 in the Chinese: aquí dropped. |
| 191 L01 #5 U | 忙\|ocupado | 我今天很忙 | estoy ocupado hoy aquí | estoy ocupado hoy | No 这里/那里 in the Chinese: aquí dropped. |
| 194 L02 #5 U | 钱\|dinero | 那个钱在哪里？ | ¿dónde está el dinero aquí? | ¿dónde está el dinero? | No 这里/那里 in the Chinese: aquí dropped. |
| 194 L02 #8 U | 钱\|dinero | 那个钱不见了 | el dinero no está aquí | el dinero no está | AMBIGUOUS. 不见了 = "gone/missing". "el dinero no está" is natural Spanish for that. |
| 196 L01 #6 U | 儿子\|hijo | 我儿子很好 | mi hijo es bueno aquí | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #2 (我儿子很好 \| mi hijo es bueno) — propose delete.** |
| 197 L01 #6 U | 女儿\|hija | 我女儿很好 | mi hija es buena aquí | mi hija es buena | No 这里/那里 in the Chinese: aquí dropped. |
| 199 L01 #7 U | 他们说\|dicen | 他们说那很有趣 | dicen que es interesante aquí | dicen que es interesante | No 这里/那里 in the Chinese: aquí dropped. |
| 199 L02 #4 U | 他们想\|quieren | 他们想来帮忙 | quieren venir a ayudar aquí | quieren venir a ayudar | No 这里/那里 in the Chinese: aquí dropped. |
| 199 L02 #5 U | 他们想\|quieren | 他们想知道那个 | quieren saber eso aquí | quieren saber eso | No 这里/那里 in the Chinese: aquí dropped. |
| 199 L02 #7 U | 他们想\|quieren | 他们说他们想帮忙 | dicen que quieren ayudar aquí | dicen que quieren ayudar | No 这里/那里 in the Chinese: aquí dropped. |
| 202 L01 #4 U | 怎么做\|harías | 你会怎么做? | ¿qué harías aquí? | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #2 (你会怎么做？ \| ¿qué harías?) — propose delete.** |
| 202 L01 #8 U | 怎么做\|harías | 我不知道你会怎么做 | no sabía qué harías aquí | no sabía qué harías | No 这里/那里 in the Chinese: aquí dropped. |
| 202 L02 #4 U | 我请你\|pidiera | 如果我请你帮忙你会怎么做 | ¿qué harías si te pidiera ayudar aquí? | ¿qué harías si te pidiera ayudar? | No 这里/那里 in the Chinese: aquí dropped. |
| 202 L02 #5 U | 我请你\|pidiera | 如果我请你那个 | si te pidiera eso aquí | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #3 (如果我请你那个 \| si te pidiera eso) — propose delete.** |
| 203 L01 #4 U | 让她帮你\|ayudara a | 我想让她帮你处理那个 | quería que ella te ayudara a hacer eso aquí | quería que ella te ayudara a hacer eso | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #3 (我想让她帮你那个 \| quería que ella te ayudara a hacer eso) — Chinese differs: keep, flag. |
| 204 L01 #5 U | 忘了\|olvidado | 我忘了你的名字 | he olvidado tu nombre aquí | he olvidado tu nombre | No 这里/那里 in the Chinese: aquí dropped. |
| 205 L01 #5 U | 机会\|oportunidad | 那是个好机会 | es una buena oportunidad aquí | es una buena oportunidad | No 这里/那里 in the Chinese: aquí dropped. |
| 205 L01 #7 U | 机会\|oportunidad | 这是个练习说话的机会 | es la oportunidad de practicar hablar aquí | es la oportunidad de practicar hablar | No 这里/那里 in the Chinese: aquí dropped. |
| 206 L01 #3 B | 你需要做的\|necesitabas | 那就是你需要做的 | lo que necesitabas hacer aquí | lo que necesitabas hacer | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #2 (你需要做的事情 \| lo que necesitabas hacer) — Chinese differs: keep, flag. |
| 206 L01 #6 U | 你需要做的\|necesitabas | 你以为你需要做的是那个吗？ | ¿es eso lo que necesitabas hacer aquí? | ¿es eso lo que necesitabas hacer? | No 这里/那里 in the Chinese: aquí dropped. |
| 206 L01 #8 U | 你需要做的\|necesitabas | 你完成了你需要做的吗 | ¿has hecho lo que necesitabas aquí? | ¿has hecho lo que necesitabas? | No 这里/那里 in the Chinese: aquí dropped. |
| 207 L01 #5 U | 怎么说那个\|decirlo | 我不知道怎么说那个 | no sabía cómo decirlo aquí | no sabía cómo decirlo | No 这里/那里 in the Chinese: aquí dropped. |
| 207 L01 #7 U | 怎么说那个\|decirlo | 我想学怎么说那个 | quería aprender cómo decirlo aquí | quería aprender cómo decirlo | No 这里/那里 in the Chinese: aquí dropped. |
| 208 L01 #4 U | 开会\|reuniéndose | 他们想花更多时间开会 | quieren pasar más tiempo reuniéndose aquí | quieren pasar más tiempo reuniéndose | No 这里/那里 in the Chinese: aquí dropped. |
| 210 L01 #4 U | 他们不想\|querían | 他们不想来帮忙 | no querían venir a ayudar aquí | no querían venir a ayudar | No 这里/那里 in the Chinese: aquí dropped. |
| 210 L01 #5 U | 他们不想\|querían | 我以为他们不想那个 | pensé que no querían eso aquí | pensé que no querían eso | No 这里/那里 in the Chinese: aquí dropped. |
| 210 L01 #8 U | 他们不想\|querían | 他们不想解释那个问题 | no querían explicar el problema aquí | no querían explicar el problema | No 这里/那里 in the Chinese: aquí dropped. |
| 210 L02 #6 U | 告诉我们\|dijeron | 我以为他们告诉我们那个 | pensé que nos dijeron eso aquí | pensé que nos dijeron eso | No 这里/那里 in the Chinese: aquí dropped. |
| 210 L02 #7 U | 告诉我们\|dijeron | 你知道他们告诉我们什么吗 | ¿sabes lo que nos dijeron aquí? | ¿sabes lo que nos dijeron? | No 这里/那里 in the Chinese: aquí dropped. |
| 211 L01 #4 U | 请人\|pedir | 他们想请人做那个 | querían pedir eso aquí | querían pedir eso | No 这里/那里 in the Chinese: aquí dropped. |
| 211 L01 #7 U | 请人\|pedir | 你需要请人帮那个吗 | ¿necesitas pedir eso aquí? | ¿necesitas pedir eso? | No 这里/那里 in the Chinese: aquí dropped. |
| 211 L01 #8 U | 请人\|pedir | 我们需要请人那个 | necesitamos pedir eso aquí | necesitamos pedir eso | No 这里/那里 in the Chinese: aquí dropped. |
| 211 L02 #3 B | 帮忙\|ayuda | 他们想请人帮忙 | querían pedir ayuda aquí | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #4 (他们想请人帮忙 \| querían pedir ayuda) — propose delete.** |
| 211 L02 #5 U | 帮忙\|ayuda | 我需要你的帮忙 | necesito tu ayuda aquí | necesito tu ayuda | No 这里/那里 in the Chinese: aquí dropped. |
| 211 L02 #6 U | 帮忙\|ayuda | 谢谢你的帮忙 | gracias por tu ayuda aquí | gracias por tu ayuda | No 这里/那里 in the Chinese: aquí dropped. |
| 211 L02 #8 U | 帮忙\|ayuda | 我们不需要你的帮忙 | no necesitamos tu ayuda aquí | no necesitamos tu ayuda | No 这里/那里 in the Chinese: aquí dropped. |
| 212 L01 #4 U | 我们知道\|sabemos | 我们不知道那个 | no sabemos eso aquí | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #2 (我们不知道那个 \| no sabemos eso) — propose delete.** |
| 212 L01 #5 U | 我们知道\|sabemos | 我们知道那很重要 | sabemos que es importante aquí | sabemos que es importante | No 这里/那里 in the Chinese: aquí dropped. |
| 212 L01 #7 U | 我们知道\|sabemos | 我们不知道怎么说那个 | no sabemos cómo decirlo aquí | no sabemos cómo decirlo | No 这里/那里 in the Chinese: aquí dropped. |
| 212 L02 #5 U | 想做的\|lograr | 你想做那个吗 | ¿quieres lograr eso aquí? | ¿quieres lograr eso? | No 这里/那里 in the Chinese: aquí dropped. |
| 213 L01 #8 U | 过得开心\|pasaste | 我不知道你过得开心不开心 | no sabía si lo pasaste bien aquí | no sabía si lo pasaste bien | No 这里/那里 in the Chinese: aquí dropped. |
| 213 L02 #5 B | 周末\|fin de semana | 你在周末过得开心吗 | ¿lo pasaste bien el fin de semana aquí? | ¿lo pasaste bien el fin de semana? | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #6 (你周末过得开心吗 \| ¿lo pasaste bien el fin de semana?) — Chinese differs: keep, flag. |
| 214 L01 #5 U | 出去了\|salí | 我今晚出去了 | salí esta noche aquí | salí esta noche | No 这里/那里 in the Chinese: aquí dropped. |
| 214 L01 #7 U | 出去了\|salí | 我昨晚出去了 | salí anoche aquí | salí anoche | No 这里/那里 in the Chinese: aquí dropped. |
| 215 L01 #4 U | 见了朋友\|vi a | 我见了几个朋友 | vi a unos amigos aquí | vi a unos amigos | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #2 (见了几个朋友 \| vi a unos amigos) — Chinese differs: keep, flag. |
| 215 L01 #8 U | 见了朋友\|vi a | 我昨晚见了朋友 | vi a unos amigos anoche aquí | vi a unos amigos anoche | No 这里/那里 in the Chinese: aquí dropped. |
| 216 L01 #4 U | 喝了\|tomé | 我喝了那个 | tomé eso aquí | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #2 (我喝了那个 \| tomé eso) — propose delete.** |
| 216 L01 #5 U | 喝了\|tomé | 我以为我喝了那个 | pensé que tomé eso aquí | pensé que tomé eso | No 这里/那里 in the Chinese: aquí dropped. |
| 216 L01 #6 U | 喝了\|tomé | 我昨晚喝了那个 | tomé eso anoche aquí | tomé eso anoche | No 这里/那里 in the Chinese: aquí dropped. |
| 216 L01 #7 U | 喝了\|tomé | 你喝了吗？ | ¿tomaste eso aquí? | ¿tomaste eso? | No 这里/那里 in the Chinese: aquí dropped. |
| 216 L01 #8 U | 喝了\|tomé | 我以前也喝了那个 | tomé eso antes aquí | tomé eso antes | No 这里/那里 in the Chinese: aquí dropped. |
| 216 L02 #4 U | 水\|agua | 我喝了水 | tomé agua aquí | tomé agua | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #2 (喝了水 \| tomé agua) — Chinese differs: keep, flag. |
| 216 L02 #5 U | 水\|agua | 那是水 | es agua aquí | es agua | No 这里/那里 in the Chinese: aquí dropped. |
| 216 L02 #6 U | 水\|agua | 你想要水吗 | ¿quieres agua aquí? | ¿quieres agua? | No 这里/那里 in the Chinese: aquí dropped. |
| 216 L02 #7 U | 水\|agua | 我需要水 | necesito agua aquí | necesito agua | No 这里/那里 in the Chinese: aquí dropped. |
| 216 L03 #4 U | 一杯\|vaso | 我喝了一杯水 | tomé un vaso de agua aquí | tomé un vaso de agua | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #3 (喝了一杯水 \| tomé un vaso de agua) — Chinese differs: keep, flag. |
| 216 L03 #5 U | 一杯\|vaso | 那是一杯水 | es un vaso de agua aquí | es un vaso de agua | No 这里/那里 in the Chinese: aquí dropped. |
| 216 L03 #7 U | 一杯\|vaso | 我想要一杯水 | quiero un vaso de agua aquí | quiero un vaso de agua | No 这里/那里 in the Chinese: aquí dropped. |
| 216 L03 #8 U | 一杯\|vaso | 你要一杯水吗 | ¿quieres un vaso de agua aquí? | ¿quieres un vaso de agua? | No 这里/那里 in the Chinese: aquí dropped. |
| 216 L04 #5 U | 两\|dos | 我喝了两杯水 | tomé un vaso o dos de agua aquí | tomé un vaso o dos de agua | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #4 (我喝了一两杯水 \| tomé un vaso o dos de agua) — Chinese differs: keep, flag. |
| 216 L04 #6 U | 两\|dos | 我以为那是两个 | pensé que son dos aquí | pensé que son dos | No 这里/那里 in the Chinese: aquí dropped. |
| 216 L04 #8 U | 两\|dos | 你要两杯吗 | ¿quieres dos aquí? | ¿quieres dos? | No 这里/那里 in the Chinese: aquí dropped. |
| 217 L01 #4 U | 没做什么\|hice | 我星期天没做什么 | no hice mucho el domingo aquí | no hice mucho el domingo | No 这里/那里 in the Chinese: aquí dropped. |
| 217 L01 #5 U | 没做什么\|hice | 我以为我做了那个 | pensé que hice eso aquí | pensé que hice eso | No 这里/那里 in the Chinese: aquí dropped. |
| 217 L01 #6 U | 没做什么\|hice | 我昨晚没有做什么 | no hice mucho anoche aquí | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #3 (我昨晚没有做什么 \| no hice mucho anoche) — propose delete.** |
| 217 L01 #8 U | 没做什么\|hice | 我以前也没有做什么 | no hice mucho antes aquí | no hice mucho antes | No 这里/那里 in the Chinese: aquí dropped. |
| 217 L02 #5 U | 我星期天在哪\|domingo | 我星期天在家 | estaba aquí el domingo | estaba en casa el domingo | reworded. The Chinese says 在家 "at home". casa is taught at seed 94. |
| 218 L01 #3 B | 那很好\|agradable | 那次很好 | fue agradable aquí antes | fue agradable antes | No 这里/那里 in the Chinese: aquí dropped. ⚑ "antes" has no Chinese |
| 218 L01 #4 U | 那很好\|agradable | 那很好 | fue agradable aquí | fue agradable | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #2 (那真的很好 \| fue agradable) — Chinese differs: keep, flag. |
| 218 L01 #5 U | 那很好\|agradable | 我以为那很好 | pensé que fue agradable aquí | pensé que fue agradable | No 这里/那里 in the Chinese: aquí dropped. |
| 218 L01 #7 U | 那很好\|agradable | 昨晚很好 | fue agradable anoche aquí | fue agradable anoche | No 这里/那里 in the Chinese: aquí dropped. |
| 218 L02 #3 B | 放松一下\|relajarse | 放松一会儿很好 | fue agradable relajarse un rato aquí | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #4 (放松一会儿很好 \| fue agradable relajarse un rato) — propose delete.** |
| 218 L02 #6 U | 放松一下\|relajarse | 那很好能放松一下 | fue agradable relajarse aquí | fue agradable relajarse | No 这里/那里 in the Chinese: aquí dropped. |
| 219 L01 #4 U | 看了\|viste | 你看了那个吗 | ¿viste eso aquí? | ¿viste eso? | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #2 (你看了吗 \| ¿viste eso?) — Chinese differs: keep, flag. |
| 219 L01 #5 U | 看了\|viste | 你以为你看了那个 | pensé que viste eso aquí | pensé que viste eso | No 这里/那里 in the Chinese: aquí dropped. |
| 219 L01 #6 U | 看了\|viste | 你昨晚看了吗 | ¿viste eso anoche aquí? | ¿viste eso anoche? | No 这里/那里 in the Chinese: aquí dropped. |
| 219 L01 #8 U | 看了\|viste | 你以前看了吗 | ¿viste eso antes aquí? | ¿viste eso antes? | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #3 (你看了那个了 \| viste eso antes) — Chinese differs: keep, flag. |
| 219 L02 #3 B | 电视\|televisión | 看了一点电视 | viste un poco de televisión aquí | viste un poco de televisión | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #4 (你看了一点电视吗 \| ¿viste un poco de televisión?) — Chinese differs: keep, flag. |
| 219 L02 #5 U | 电视\|televisión | 那是电视 | es televisión aquí | es la televisión | reworded. "es televisión" alone is unnatural; the smallest fix adds la. |
| 219 L02 #6 U | 电视\|televisión | 我以为你看了电视 | pensé que viste televisión aquí | pensé que viste televisión | No 这里/那里 in the Chinese: aquí dropped. |
| 219 L02 #7 U | 电视\|televisión | 我喜欢看电视 | disfruto la televisión aquí | disfruto la televisión | No 这里/那里 in the Chinese: aquí dropped. |
| 220 L01 #5 U | 足球\|fútbol | 那是足球 | es el fútbol aquí | es el fútbol | No 这里/那里 in the Chinese: aquí dropped. |
| 220 L01 #7 U | 足球\|fútbol | 我喜欢看足球 | disfruto el fútbol aquí | disfruto el fútbol | No 这里/那里 in the Chinese: aquí dropped. |
| 220 L02 #6 U | 然后看了\|luego | 我做了那个然后出去 | hice eso y luego salí aquí | hice eso y luego salí | No 这里/那里 in the Chinese: aquí dropped. |
| 220 L03 #5 U | 电影\|película | 那是电影 | es una película aquí | es una película | No 这里/那里 in the Chinese: aquí dropped. |
| 222 L01 #8 U | 会问\|va a preguntar | 你知道他会问你什么吗 | ¿sabes qué te va a preguntar aquí? | ¿sabes qué te va a preguntar? | No 这里/那里 in the Chinese: aquí dropped. |
| 222 L01 #9 U | 会问\|va a preguntar | 他今天会问你 | te va a preguntar hoy aquí | te va a preguntar hoy | No 这里/那里 in the Chinese: aquí dropped. |
| 222 L01 #10 U | 会问\|va a preguntar | 她会问你那个 | te va a preguntar eso aquí | te va a preguntar eso | No 这里/那里 in the Chinese: aquí dropped. |
| 223 L01 #8 U | 刚开始\|acaba de empezar a | 她刚开始学说话 | acaba de empezar a hablar aquí | acaba de empezar a hablar | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #4 (刚开始说话 \| acaba de empezar a hablar) — Chinese differs: keep, flag. |
| 224 L01 #4 U | 会给你\|daría | 他会给你那个 | te daría eso aquí | te daría eso | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #2 (会给你那个 \| te daría eso) — Chinese differs: keep, flag. |
| 224 L01 #5 U | 会给你\|daría | 我以为他会给你那个 | pensé que te daría eso aquí | pensé que te daría eso | No 这里/那里 in the Chinese: aquí dropped. |
| 224 L01 #7 U | 会给你\|daría | 如果你要他会给你那个 | te daría eso si quieres aquí | te daría eso si quieres | No 这里/那里 in the Chinese: aquí dropped. |
| 224 L01 #8 U | 会给你\|daría | 我以前会给你那个 | te daría eso antes aquí | te daría eso antes | No 这里/那里 in the Chinese: aquí dropped. |
| 224 L02 #4 U | 答案\|respuesta | 他会给你一个答案 | te daría una respuesta aquí | te daría una respuesta | No 这里/那里 in the Chinese: aquí dropped. |
| 224 L02 #5 U | 答案\|respuesta | 那是个好答案 | es una buena respuesta aquí | es una buena respuesta | No 这里/那里 in the Chinese: aquí dropped. |
| 224 L02 #7 U | 答案\|respuesta | 你知道那个答案吗 | ¿sabes la respuesta aquí? | ¿sabes la respuesta? | No 这里/那里 in the Chinese: aquí dropped. |
| 224 L02 #8 U | 答案\|respuesta | 我需要一个答案 | necesito una respuesta aquí | necesito una respuesta | No 这里/那里 in the Chinese: aquí dropped. |
| 224 L03 #3 B | 如果他能的话\|pudiera | 他能的话他会给你答案 | daría una respuesta si pudiera aquí | daría una respuesta si pudiera | No 这里/那里 in the Chinese: aquí dropped. |
| 224 L03 #6 U | 如果他能的话\|pudiera | 如果他能的话他会帮你 | te daría ayuda si pudiera aquí | te daría ayuda si pudiera | No 这里/那里 in the Chinese: aquí dropped. |
| 225 L01 #8 U | 男人\|hombre | 那个男人是我的朋友 | el hombre es mi amigo aquí | el hombre es mi amigo | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #3 (这个男人是我的朋友 \| el hombre es mi amigo) — Chinese differs: keep, flag. |
| 227 L01 #9 U | 开始练习\|empezar a practicar | 她刚开始练习那个 | acaba de empezar a practicar eso aquí | acaba de empezar a practicar eso | No 这里/那里 in the Chinese: aquí dropped. |
| 227 L01 #10 U | 开始练习\|empezar a practicar | 我们想开始练习说话 | queremos empezar a practicar hablar aquí | queremos empezar a practicar hablar | No 这里/那里 in the Chinese: aquí dropped. |
| 228 L01 #6 U | 女人\|mujer | 那个女人是我的朋友 | la mujer es mi amiga aquí | la mujer es mi amiga | No 这里/那里 in the Chinese: aquí dropped. |
| 228 L02 #4 U | 那个\|esa | 那个女人会帮你 | esa mujer te ayuda aquí | esa mujer te ayuda | No 这里/那里 in the Chinese: aquí dropped. |
| 228 L02 #5 U | 那个\|esa | 那个是好的 | esa es buena aquí | esa es buena | No 这里/那里 in the Chinese: aquí dropped. |
| 228 L02 #8 U | 那个\|esa | 那个女人是我的朋友 | esa mujer es mi amiga aquí | esa mujer es mi amiga | No 这里/那里 in the Chinese: aquí dropped. |
| 228 L03 #3 B | 会帮你\|ayudaría | 那个女人如果能的话会帮你 | esa mujer te ayudaría si pudiera aquí | esa mujer te ayudaría si pudiera | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #4 (那个女人会帮你如果能的话 \| esa mujer te ayudaría si pudiera); Spanish twin of #8 (如果她能的话，那个女人会帮你。 \| Esa mujer te ayudaría si pudiera.) — Chinese differs: keep, flag. |
| 228 L03 #5 U | 会帮你\|ayudaría | 我以为她会帮你 | pensé que te ayudaría aquí | pensé que te ayudaría | No 这里/那里 in the Chinese: aquí dropped. |
| 228 L03 #6 U | 会帮你\|ayudaría | 她以前会帮你 | te ayudaría antes aquí | te ayudaría antes | No 这里/那里 in the Chinese: aquí dropped. |
| 228 L03 #7 U | 会帮你\|ayudaría | 她如果能的话会帮你 | te ayudaría si pudiera aquí | te ayudaría si pudiera | No 这里/那里 in the Chinese: aquí dropped. |
| 229 L01 #9 U | 我认识一个\|conozco a un | 我认识一个人想帮忙 | conozco a un hombre que quiere ayudar aquí | conozco a un hombre que quiere ayudar | No 这里/那里 in the Chinese: aquí dropped. |
| 230 L01 #7 U | 老\|viejo | 那个老人是我的朋友 | ese hombre viejo es mi amigo aquí | ese hombre viejo es mi amigo | No 这里/那里 in the Chinese: aquí dropped. |
| 233 L01 #5 U | 见了一个人\|conocí | 我昨晚见了一个人 | conocí a alguien anoche aquí | conocí a alguien anoche | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #2 (昨晚见了一个人 \| conocí a alguien anoche) — Chinese differs: keep, flag. |
| 233 L01 #7 U | 见了一个人\|conocí | 我昨晚见了一个好人 | conocí a alguien bueno anoche aquí | conocí a alguien bueno anoche | No 这里/那里 in the Chinese: aquí dropped. |
| 233 L02 #5 U | 哥哥\|hermano | 那是你哥哥吗? | ¿es tu hermano aquí? | ¿es tu hermano? | No 这里/那里 in the Chinese: aquí dropped. |
| 234 L01 #5 U | 告诉你\|decirte | 我以为他想告诉你那个 | pensé que quería decirte eso aquí | pensé que quería decirte eso | No 这里/那里 in the Chinese: aquí dropped. |
| 234 L01 #7 U | 告诉你\|decirte | 我不知道他想告诉你什么 | no sabemos lo que quería decirte aquí | no sabemos lo que quería decirte | No 这里/那里 in the Chinese: aquí dropped. |
| 234 L01 #8 U | 告诉你\|decirte | 他以前想告诉你那个 | quería decirte eso antes aquí | quería decirte eso antes | No 这里/那里 in the Chinese: aquí dropped. |
| 235 L01 #7 U | 会试着\|iba a intentar | 我以为她会试着帮忙 | pensé que iba a intentar ayudar aquí | pensé que iba a intentar ayudar | No 这里/那里 in the Chinese: aquí dropped. |
| 235 L01 #8 U | 会试着\|iba a intentar | 她说她会试着来 | dijo que iba a intentar venir aquí | dijo que iba a intentar venir | No 这里/那里 in the Chinese: aquí dropped. |
| 236 L01 #4 U | 让我告诉你\|dijera | 他想让我告诉你那个 | quería que te dijera eso aquí | quería que te dijera eso | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #3 (想让我告诉你那个 \| quería que te dijera eso) — Chinese differs: keep, flag. |
| 236 L01 #5 U | 让我告诉你\|dijera | 我以为他想让我告诉你 | pensé que quería que te dijera aquí | pensé que quería que te dijera | No 这里/那里 in the Chinese: aquí dropped. |
| 236 L01 #7 U | 让我告诉你\|dijera | 他想让我告诉你那个答案 | quería que te dijera la respuesta aquí | quería que te dijera la respuesta | No 这里/那里 in the Chinese: aquí dropped. |
| 236 L02 #6 U | 周末以前\|del | 我们想周末以前完成 | queremos terminar antes del fin de semana aquí | queremos terminar antes del fin de semana | No 这里/那里 in the Chinese: aquí dropped. |
| 238 L01 #10 U | 妈妈喜欢\|a mi madre le gusta | 妈妈喜欢说话 | a mi madre le gusta hablar aquí | a mi madre le gusta hablar | No 这里/那里 in the Chinese: aquí dropped. |
| 239 L01 #10 U | 爸爸不喜欢\|a mi padre no le gusta | 爸爸不喜欢那个问题 | a mi padre no le gusta el problema aquí | a mi padre no le gusta el problema | No 这里/那里 in the Chinese: aquí dropped. |
| 240 L01 #3 B | 给他\|dárselo | 我不想给他那个 | no quiero dárselo aquí | no quiero dárselo | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #4 (我不想给他 \| no quiero dárselo) — Chinese differs: keep, flag. |
| 240 L01 #6 U | 给他\|dárselo | 你想给他吗 | ¿quieres dárselo aquí? | ¿quieres dárselo? | No 这里/那里 in the Chinese: aquí dropped. |
| 241 L01 #6 U | 给她\|darle | 你想给她更多吗 | ¿quieres darle más aquí? | ¿quieres darle más? | No 这里/那里 in the Chinese: aquí dropped. |
| 241 L01 #7 U | 给她\|darle | 我想给她那个答案 | quiero darle la respuesta aquí | quiero darle la respuesta | No 这里/那里 in the Chinese: aquí dropped. |
| 241 L01 #8 U | 给她\|darle | 我们想给她帮忙 | quiero darle ayuda aquí | quiero darle ayuda | No 这里/那里 in the Chinese: aquí dropped. |
| 242 L01 #4 U | 吃\|comer | 我想吃那个 | quiero comer eso aquí | quiero comer eso | No 这里/那里 in the Chinese: aquí dropped. |
| 242 L01 #6 U | 吃\|comer | 你想吃什么? | ¿qué quieres comer aquí? | ¿qué quieres comer? | No 这里/那里 in the Chinese: aquí dropped. |
| 242 L01 #7 U | 吃\|comer | 我们需要吃那个 | necesitamos comer eso aquí | necesitamos comer eso | No 这里/那里 in the Chinese: aquí dropped. |
| 242 L02 #9 U | 会要\|voy a pedir | 我会要帮忙 | voy a pedir ayuda aquí | voy a pedir ayuda | No 这里/那里 in the Chinese: aquí dropped. |
| 243 L01 #3 B | 已经学了很多\|aprendido | 我已经学了很多了 | ya he aprendido mucho aquí | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #4 (我已经学了很多了 \| ya he aprendido mucho) — propose delete.** |
| 243 L01 #6 U | 已经学了很多\|aprendido | 你已经学了那个吗 | ¿has aprendido eso aquí? | ¿has aprendido eso? | No 这里/那里 in the Chinese: aquí dropped. |
| 243 L01 #8 U | 已经学了很多\|aprendido | 我以前已经学了那个 | ya he aprendido eso antes aquí | ya he aprendido eso antes | No 这里/那里 in the Chinese: aquí dropped. |
| 244 L01 #4 U | 做了这么多\|hecho | 我很高兴做了这么多 | estoy contento con cuánto he hecho aquí | estoy contento con cuánto he hecho | No 这里/那里 in the Chinese: aquí dropped. |
| 244 L01 #7 U | 做了这么多\|hecho | 我已经做了这么多了 | ya he hecho mucho aquí | ya he hecho mucho | No 这里/那里 in the Chinese: aquí dropped. |
| 244 L01 #8 U | 做了这么多\|hecho | 我做了这么多在短时间内 | he hecho en poco tiempo aquí | he hecho mucho en poco tiempo | reworded. Dropping aquí leaves "he hecho en poco tiempo", which is missing its object. mucho (seed 88) restores it, matching 做了这么多 roughly. |
| 245 L01 #4 U | 想让她帮你\|ayudara | 我想让她帮你 | quería que te ayudara aquí | quería que te ayudara | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #2 (想让她帮你那个 \| quería que te ayudara) — Chinese differs: keep, flag. |
| 245 L01 #5 U | 想让她帮你\|ayudara | 我以为我想让她帮你 | pensé que quería que te ayudara aquí | pensé que quería que te ayudara | No 这里/那里 in the Chinese: aquí dropped. |
| 245 L01 #7 U | 想让她帮你\|ayudara | 我想让她帮你做那个 | quería que te ayudara con eso antes aquí | quería que te ayudara con eso antes | No 这里/那里 in the Chinese: aquí dropped. ⚑ "antes" has no Chinese |
| 245 L02 #4 U | 她太忙了\|ocupada | 但是她太忙了 | pero estaba demasiado ocupada aquí | pero estaba demasiado ocupada | No 这里/那里 in the Chinese: aquí dropped. |
| 245 L02 #5 U | 她太忙了\|ocupada | 我以为她太忙了 | pensé que estaba demasiado ocupada aquí | pensé que estaba demasiado ocupada | No 这里/那里 in the Chinese: aquí dropped. |
| 245 L02 #6 U | 她太忙了\|ocupada | 她太忙了做那个 | estaba demasiado ocupada para hacer eso aquí | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #3 (她太忙了做那个 \| estaba demasiado ocupada para hacer eso) — propose delete.** |
| 245 L02 #7 U | 她太忙了\|ocupada | 她以前太忙了 | estaba demasiado ocupada antes aquí | estaba demasiado ocupada antes | No 这里/那里 in the Chinese: aquí dropped. |
| 245 L02 #8 U | 她太忙了\|ocupada | 她太忙了帮我 | estaba demasiado ocupada para ayudarme aquí | estaba demasiado ocupada para ayudarme | No 这里/那里 in the Chinese: aquí dropped. |
| 246 L01 #5 U | 挺好的\|bastante | 我以为那本书挺好的 | pensé que era bastante bueno aquí | pensé que era bastante bueno | No 这里/那里 in the Chinese: aquí dropped. |
| 246 L01 #6 U | 挺好的\|bastante | 你觉得挺好的吗 | ¿pensé que era bastante bueno antes aquí? | DELETE | The Spanish is "I thought it was quite good before?", which is not what 你觉得挺好的吗 says. A correct form needs crees (taught at 255). Delete (K15). ⚑ "antes" has no Chinese |
| 247 L01 #6 U | 电影很差\|basura total | 我觉得那部电影很差 | pensé que la película era una basura total aquí | pensé que la película era una basura total | No 这里/那里 in the Chinese: aquí dropped. |
| 247 L01 #7 U | 电影很差\|basura total | 我以为那部电影很差 | pensé que la película era una basura total antes aquí | pensé que la película era una basura total antes | No 这里/那里 in the Chinese: aquí dropped. ⚑ "antes" has no Chinese |
| 247 L01 #8 U | 电影很差\|basura total | 那部电影很差 | la película era una basura total aquí | la película era una basura total | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #5 (那部电影很差那个 \| la película era una basura total) — Chinese differs: keep, flag. |
| 247 L02 #4 U | 要回来\|devuelvan | 我想把钱要回来 | quiero que me devuelvan el dinero aquí | quiero que me devuelvan el dinero | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #3 (想把钱要回来 \| quiero que me devuelvan el dinero) — Chinese differs: keep, flag. |
| 247 L02 #7 U | 要回来\|devuelvan | 我想把那个要回来 | quiero que me devuelvan eso aquí | quiero que me devuelvan eso | No 这里/那里 in the Chinese: aquí dropped. |
| 248 L01 #4 U | 让你帮我\|ayudes | 我想让你帮我 | quiero que me ayudes aquí | quiero que me ayudes | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #2 (想让你帮我 \| quiero que me ayudes) — Chinese differs: keep, flag. |
| 249 L01 #4 U | 我回答以前\|responda | 你能在我回答以前告诉我吗? | ¿puedes decirme algo más antes de que responda aquí? | ¿puedes decirme algo más antes de que responda? | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #3 (我回答以前你能告诉我吗？ \| ¿puedes decirme algo más antes de que responda?) — Chinese differs: keep, flag. |
| 249 L01 #6 U | 我回答以前\|responda | 我回答以前你能帮我吗？ | ¿puedes ayudarme antes de que responda aquí? | ¿puedes ayudarme antes de que responda? | No 这里/那里 in the Chinese: aquí dropped. |
| 249 L01 #7 U | 我回答以前\|responda | 在我回答以前我想知道那个 | antes de que responda quiero saber eso aquí | antes de que responda quiero saber eso | No 这里/那里 in the Chinese: aquí dropped. |
| 249 L01 #8 U | 我回答以前\|responda | 我回答以前我需要更多时间 | antes de que responda necesito más tiempo aquí | antes de que responda necesito más tiempo | No 这里/那里 in the Chinese: aquí dropped. |
| 250 L01 #4 U | 我们完成以前知道\|enterarme | 我不想我们完成以前知道 | no quiero enterarme hasta después de que terminemos aquí | no quiero enterarme hasta después de que terminemos | No 这里/那里 in the Chinese: aquí dropped. |
| 252 L01 #4 U | 准备好\|estarás listo | 你什么时候准备好开始？ | ¿cuándo estarás listo para empezar aquí? | ¿cuándo estarás listo para empezar? | No 这里/那里 in the Chinese: aquí dropped. |
| 252 L01 #6 U | 准备好\|estarás listo | 你什么时候准备好那个? | ¿cuándo estarás listo para hacer eso aquí? | ¿cuándo estarás listo para hacer eso? | No 这里/那里 in the Chinese: aquí dropped. |
| 252 L01 #7 U | 准备好\|estarás listo | 你什么时候准备好帮我？ | ¿cuándo estarás listo para ayudarme aquí? | ¿cuándo estarás listo para ayudarme? | No 这里/那里 in the Chinese: aquí dropped. |
| 253 L01 #4 U | 几分钟以后准备好\|estar listo | 我几分钟以后应该准备好 | debería estar listo en unos minutos aquí | debería estar listo en unos minutos | No 这里/那里 in the Chinese: aquí dropped. |
| 254 L01 #4 U | 从早上准备好了\|estado listo | 我从今天早上就准备好了 | he estado listo desde esta mañana aquí | he estado listo desde esta mañana | No 这里/那里 in the Chinese: aquí dropped. |
| 254 L01 #7 U | 从早上准备好了\|estado listo | 我从早上准备好了那个 | he estado listo para hacer eso aquí | he estado listo para hacer eso | No 这里/那里 in the Chinese: aquí dropped. |
| 256 L01 #4 U | 不到一个小时准备好\|estaré listo | 我觉得我不到一个小时就准备好 | creo que estaré listo en menos de una hora aquí | creo que estaré listo en menos de una hora | No 这里/那里 in the Chinese: aquí dropped. |
| 256 L01 #7 U | 不到一个小时准备好\|estaré listo | 我不到一个小时准备好那个 | creo que estaré listo para hacer eso aquí | creo que estaré listo para hacer eso | No 这里/那里 in the Chinese: aquí dropped. |
| 257 L01 #4 U | 蓝色\|azul | 我喜欢那个蓝色的东西 | me gusta esa cosa azul aquí | me gusta esa cosa azul | No 这里/那里 in the Chinese: aquí dropped. |
| 260 L01 #4 U | 我一点都不知道\|mínima | 我一点都不知道那个 | no tengo la más mínima idea de eso aquí | no tengo la más mínima idea de eso | No 这里/那里 in the Chinese: aquí dropped. |
| 260 L01 #6 U | 我一点都不知道\|mínima | 你一点都不知道吗 | ¿no tienes la más mínima idea aquí? | ¿no tienes la más mínima idea? | No 这里/那里 in the Chinese: aquí dropped. |
| 260 L01 #7 U | 我一点都不知道\|mínima | 我一点都不知道怎么做那个 | no tengo la más mínima idea de cómo hacer eso aquí | no tengo la más mínima idea de cómo hacer eso | No 这里/那里 in the Chinese: aquí dropped. |
| 260 L01 #8 U | 我一点都不知道\|mínima | 我以前一点都不知道 | no tengo la más mínima idea de eso antes aquí | no tengo la más mínima idea de eso antes | No 这里/那里 in the Chinese: aquí dropped. |
| 261 L01 #4 U | 可能是件重要的事\|podría ser algo importante | 我觉得它可能是件重要的事 | creo que podría ser algo importante aquí | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #3 (我觉得它可能是件重要的事 \| creo que podría ser algo importante) — propose delete.** |
| 261 L01 #5 U | 可能是件重要的事\|podría ser algo importante | 我以为它可能是件重要的事 | pensé que podría ser algo importante aquí | pensé que podría ser algo importante | No 这里/那里 in the Chinese: aquí dropped. |
| 262 L01 #4 U | 昨天在说话\|estabas hablando | 你昨天在跟那个男人说话吗 | estabas hablando con ese hombre ayer aquí | ¿estabas hablando con ese hombre ayer? | reworded. 吗 makes it a question; the Spanish was a statement. The question marks are added. Spanish twin of #3 (昨天在跟那个男人说话 \| estabas hablando con ese hombre ayer) — Chinese differs: keep, flag. |
| 262 L01 #5 U | 昨天在说话\|estabas hablando | 我以为你昨天在说话 | pensé que estabas hablando ayer aquí | pensé que estabas hablando ayer | No 这里/那里 in the Chinese: aquí dropped. |
| 262 L01 #8 U | 昨天在说话\|estabas hablando | 你昨天在跟我说话吗 | estabas hablando conmigo ayer aquí | ¿estabas hablando conmigo ayer? | reworded. 吗 makes it a question; the Spanish was a statement. The question marks are added. |
| 262 L02 #6 U | 哪个男人\|quién con quien | 你昨天在跟哪个男人说话？ | ¿quién era ese hombre con quien estabas hablando ayer aquí? | ¿quién era ese hombre con quien estabas hablando ayer? | No 这里/那里 in the Chinese: aquí dropped. |
| 263 L01 #4 U | 谁\|refieres | 我不知道你指的是谁 | no sé a quién te refieres aquí | no sé a quién te refieres | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #3 (不知道你指的是谁 \| no sé a quién te refieres) — Chinese differs: keep, flag. |
| 264 L01 #4 U | 老\|hombre viejo | 我认识一个老人 | conozco a un hombre viejo aquí | conozco a un hombre viejo | No 这里/那里 in the Chinese: aquí dropped. |
| 265 L01 #4 U | 朋友那个\|amigo | 我认识一个朋友 | conozco a un amigo aquí | conozco a un amigo | No 这里/那里 in the Chinese: aquí dropped. |
| 265 L01 #5 U | 朋友那个\|amigo | 我以为那是我的朋友 | pensé que ese era un amigo bastante bueno aquí | pensé que ese era un amigo bastante bueno | No 这里/那里 in the Chinese: aquí dropped. |
| 265 L01 #6 U | 朋友那个\|amigo | 那个朋友很好 | ese amigo era bastante bueno aquí | ese amigo era bastante bueno | No 这里/那里 in the Chinese: aquí dropped. |
| 266 L01 #4 U | 父亲的老朋友\|viejo amigo de mi padre | 他是我父亲的老朋友 | era un viejo amigo de mi padre aquí | era un viejo amigo de mi padre | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #3 (是我父亲的老朋友 \| era un viejo amigo de mi padre) — Chinese differs: keep, flag. |
| 266 L01 #5 U | 父亲的老朋友\|viejo amigo de mi padre | 我以为他是我父亲的老朋友 | pensé que era un viejo amigo de mi padre aquí | pensé que era un viejo amigo de mi padre | No 这里/那里 in the Chinese: aquí dropped. |
| 266 L01 #7 U | 父亲的老朋友\|viejo amigo de mi padre | 他以前是我父亲的老朋友 | era un viejo amigo de mi padre desde antes aquí | era un viejo amigo de mi padre desde antes | No 这里/那里 in the Chinese: aquí dropped. |
| 266 L01 #8 U | 父亲的老朋友\|viejo amigo de mi padre | 我父亲的老朋友很好 | ese viejo amigo de mi padre era bastante bueno aquí | ese viejo amigo de mi padre era bastante bueno | No 这里/那里 in the Chinese: aquí dropped. |
| 267 L01 #4 U | 朋友的消息\|sabido | 你有你朋友的消息吗 | ¿has sabido de tu amigo aquí? | ¿has sabido de tu amigo? | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #3 (你有你朋友的消息 \| has sabido de tu amigo) — Chinese differs: keep, flag. |
| 267 L01 #6 U | 朋友的消息\|sabido | 你有那个朋友的消息吗 | ¿has sabido de ese amigo antes aquí? | ¿has sabido de ese amigo antes? | No 这里/那里 in the Chinese: aquí dropped. ⚑ "antes" has no Chinese |
| 267 L01 #8 U | 朋友的消息\|sabido | 你以前有你朋友的消息吗 | ¿has sabido de tu amigo desde antes aquí? | ¿has sabido de tu amigo desde antes? | No 这里/那里 in the Chinese: aquí dropped. |
| 268 L01 #4 U | 给我发了\|envió | 她给我发了两封 | ella me envió dos aquí | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #3 (她给我发了两封 \| ella me envió dos) — propose delete.** |
| 268 L01 #5 U | 给我发了\|envió | 我以为她给我发了那个 | pensé que ella me envió eso aquí | pensé que ella me envió eso | No 这里/那里 in the Chinese: aquí dropped. |
| 268 L01 #7 U | 给我发了\|envió | 她以前给我发了那个 | ella me envió eso antes aquí | ella me envió eso antes | No 这里/那里 in the Chinese: aquí dropped. |
| 268 L02 #4 U | 邮件\|correos | 她给我发了两封邮件 | ella me envió dos correos aquí | ella me envió dos correos | No 这里/那里 in the Chinese: aquí dropped. |
| 268 L02 #5 U | 邮件\|correos | 我以为她给我发了两封邮件 | pensé que ella me envió dos correos aquí | pensé que ella me envió dos correos | No 这里/那里 in the Chinese: aquí dropped. |
| 268 L02 #6 U | 邮件\|correos | 你给我发了两封邮件吗？ | ¿me enviaste dos correos antes aquí? | ¿me enviaste dos correos antes? | No 这里/那里 in the Chinese: aquí dropped. ⚑ "antes" has no Chinese |
| 268 L03 #4 U | 上周\|pasada | 她上周给我发了两封邮件 | ella me envió dos correos la semana pasada aquí | ella me envió dos correos la semana pasada | No 这里/那里 in the Chinese: aquí dropped. |
| 268 L03 #5 U | 上周\|pasada | 我以为她上周发了那个 | pensé que la semana pasada ella me envió eso aquí | pensé que la semana pasada ella me envió eso | No 这里/那里 in the Chinese: aquí dropped. |
| 269 L01 #4 U | 等你爸爸\|esperar a tu padre | 你为什么不想等你爸爸 | ¿por qué no quieres esperar a tu padre aquí? | ¿por qué no quieres esperar a tu padre? | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #3 (为什么不想等你爸爸 \| ¿por qué no quieres esperar a tu padre?) — Chinese differs: keep, flag. |
| 269 L01 #6 U | 等你爸爸\|esperar a tu padre | 你想等你爸爸吗 | ¿quieres esperar a tu padre aquí? | ¿quieres esperar a tu padre? | No 这里/那里 in the Chinese: aquí dropped. |
| 269 L01 #7 U | 等你爸爸\|esperar a tu padre | 你以前不想等你爸爸 | antes no querías esperar a tu padre aquí | antes no querías esperar a tu padre | No 这里/那里 in the Chinese: aquí dropped. |
| 270 L01 #8 U | 迟到\|llegar | 因为我会迟到那个 | porque voy a llegar tarde aquí | porque voy a llegar tarde | No 这里/那里 in the Chinese: aquí dropped. |
| 271 L01 #4 U | 和我们一起去\|venir con nosotros | 你愿意下个月和我们一起去吗 | ¿te gustaría venir con nosotros el próximo mes aquí? | ¿te gustaría venir con nosotros el próximo mes? | No 这里/那里 in the Chinese: aquí dropped. |
| 271 L01 #5 U | 和我们一起去\|venir con nosotros | 我以为你愿意和我们一起去 | pensé que te gustaría venir con nosotros aquí | pensé que te gustaría venir con nosotros | No 这里/那里 in the Chinese: aquí dropped. |
| 271 L01 #6 U | 和我们一起去\|venir con nosotros | 你愿意和我们一起去吗 | ¿te gustaría venir con nosotros aquí? | ¿te gustaría venir con nosotros? | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #2 (愿意和我们一起去 \| te gustaría venir con nosotros) — Chinese differs: keep, flag. |
| 271 L01 #8 U | 和我们一起去\|venir con nosotros | 那个和我们一起去很好 | venir con nosotros sería bastante bueno aquí | venir con nosotros sería bastante bueno | No 这里/那里 in the Chinese: aquí dropped. |
| 272 L01 #4 U | 听起来\|suena | 那个听起来很好 | eso suena como una buena idea aquí | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #3 (那个听起来很好 \| eso suena como una buena idea) — propose delete.** |
| 272 L01 #6 U | 听起来\|suena | 你觉得那个听起来怎么样？ | ¿cómo te suena eso aquí? | ¿cómo te suena eso? | No 这里/那里 in the Chinese: aquí dropped. |
| 272 L01 #8 U | 听起来\|suena | 那个以前听起来很好 | eso suena como una buena idea desde antes aquí | eso suena como una buena idea desde antes | No 这里/那里 in the Chinese: aquí dropped. |
| 272 L02 #4 U | 很棒\|gran | 好啊听起来很棒 | sí eso suena como una gran idea aquí | sí eso suena como una gran idea | No 这里/那里 in the Chinese: aquí dropped. |
| 272 L02 #5 U | 很棒\|gran | 我以为那是个很棒的主意 | pensé que era una gran idea aquí | pensé que era una gran idea | No 这里/那里 in the Chinese: aquí dropped. |
| 272 L02 #6 U | 很棒\|gran | 那是个很棒的主意 | eso era una gran idea aquí | eso era una gran idea | No 这里/那里 in the Chinese: aquí dropped. |
| 272 L02 #7 U | 很棒\|gran | 你觉得那是个很棒的主意吗？ | ¿crees que era una gran idea aquí? | ¿crees que era una gran idea? | No 这里/那里 in the Chinese: aquí dropped. |
| 273 L01 #6 U | 很遗憾工作太多\|desafortunadamente | 很遗憾我没有时间 | desafortunadamente no tengo tiempo para eso aquí | desafortunadamente no tengo tiempo para eso | No 这里/那里 in the Chinese: aquí dropped. |
| 273 L01 #7 U | 很遗憾工作太多\|desafortunadamente | 很遗憾那个以前不行 | desafortunadamente eso no era posible antes aquí | desafortunadamente eso no era posible antes | No 这里/那里 in the Chinese: aquí dropped. |
| 273 L01 #8 U | 很遗憾工作太多\|desafortunadamente | 很遗憾我不能去 | desafortunadamente no puedo ir aquí | desafortunadamente no puedo ir | No 这里/那里 in the Chinese: aquí dropped. |
| 274 L01 #4 U | 几天\|días | 你几天后就得走吗 | tienes que irte en unos días aquí | ¿tienes que irte en unos días? | reworded. 吗 makes it a question; the Spanish was a statement. The question marks are added. |
| 274 L01 #6 U | 几天\|días | 你几天后能帮我吗? | ¿puedes ayudarme en unos días aquí? | ¿puedes ayudarme en unos días? | No 这里/那里 in the Chinese: aquí dropped. |
| 275 L01 #7 U | 久\|largo | 那个更久 | eso era más largo que antes aquí | eso era más largo que antes | No 这里/那里 in the Chinese: aquí dropped. ⚑ "antes" has no Chinese |
| 277 L01 #4 U | 重要会议\|reunión | 我下周初有个重要会议 | tengo una reunión importante temprano la próxima semana aquí | tengo una reunión importante temprano la próxima semana | No 这里/那里 in the Chinese: aquí dropped. |
| 277 L01 #6 U | 重要会议\|reunión | 你有个重要会议吗 | ¿tienes una reunión importante aquí? | ¿tienes una reunión importante? | No 这里/那里 in the Chinese: aquí dropped. |
| 277 L01 #8 U | 重要会议\|reunión | 那个重要会议很好 | esa reunión importante era bastante buena aquí | esa reunión importante era bastante buena | No 这里/那里 in the Chinese: aquí dropped. |
| 278 L01 #4 U | 必须把完成\|tuviste | 你昨晚必须把一切都完成吗 | ¿tuviste que terminar todo anoche aquí? | ¿tuviste que terminar todo anoche? | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #3 (昨晚必须把一切都完成 \| tuviste que terminar todo anoche) — Chinese differs: keep, flag. |
| 278 L01 #5 U | 必须把完成\|tuviste | 我以为你必须把一切都完成 | pensé que tuviste que terminar todo aquí | pensé que tuviste que terminar todo | No 这里/那里 in the Chinese: aquí dropped. |
| 278 L01 #6 U | 必须把完成\|tuviste | 你昨晚必须完成吗 | ¿tuviste que terminar eso anoche aquí? | ¿tuviste que terminar eso anoche? | No 这里/那里 in the Chinese: aquí dropped. |
| 278 L01 #7 U | 必须把完成\|tuviste | 你以前必须把一切都完成 | tuviste que terminar todo antes aquí | tuviste que terminar todo antes | No 这里/那里 in the Chinese: aquí dropped. |
| 279 L01 #4 U | 剩下的时间不多\|quedaba | 因为剩下的时间不多了 | porque no quedaba mucho tiempo aquí | porque no quedaba mucho tiempo | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #3 (因为时间不多了 \| porque no quedaba mucho tiempo) — Chinese differs: keep, flag. |
| 279 L01 #5 U | 剩下的时间不多\|quedaba | 我以为时间不多了 | pensé que no quedaba mucho tiempo aquí | pensé que no quedaba mucho tiempo | No 这里/那里 in the Chinese: aquí dropped. |
| 279 L01 #6 U | 剩下的时间不多\|quedaba | 你觉得时间不多了吗？ | ¿crees que no quedaba mucho tiempo aquí? | ¿crees que no quedaba mucho tiempo? | No 这里/那里 in the Chinese: aquí dropped. |
| 279 L01 #7 U | 剩下的时间不多\|quedaba | 那时候剩下的时间不多 | no quedaba mucho tiempo antes aquí | no quedaba mucho tiempo antes | No 这里/那里 in the Chinese: aquí dropped. ⚑ "antes" has no Chinese |
| 279 L01 #8 U | 剩下的时间不多\|quedaba | 我以前觉得时间不多了 | pensé que no quedaba mucho tiempo desde antes aquí | pensé que no quedaba mucho tiempo desde antes | No 这里/那里 in the Chinese: aquí dropped. |
| 280 L01 #4 U | 最重要的工作\|el trabajo más importante | 我只需要做最重要的工作 | solo tuve que hacer el trabajo más importante aquí | solo tuve que hacer el trabajo más importante | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #3 (只需要做最重要的工作 \| solo tuve que hacer el trabajo más importante) — Chinese differs: keep, flag. |
| 280 L01 #5 U | 最重要的工作\|el trabajo más importante | 我以为只需要做最重要的工作 | pensé que solo tuve que hacer el trabajo más importante aquí | pensé que solo tuve que hacer el trabajo más importante | No 这里/那里 in the Chinese: aquí dropped. |
| 280 L01 #7 U | 最重要的工作\|el trabajo más importante | 那个最重要的工作是什么？ | ¿cuál era el trabajo más importante aquí? | ¿cuál era el trabajo más importante? | No 这里/那里 in the Chinese: aquí dropped. |
| 280 L01 #8 U | 最重要的工作\|el trabajo más importante | 我以前只需要做最重要的工作 | solo tuve que hacer el trabajo más importante desde antes aquí | solo tuve que hacer el trabajo más importante desde antes | No 这里/那里 in the Chinese: aquí dropped. |
| 281 L01 #4 U | 喝完\|termino | ¿你介意我喝完那个吗? | ¿te importa si termino eso aquí? | ¿te importa si termino eso? | No 这里/那里 in the Chinese: aquí dropped. |
| 281 L01 #6 U | 喝完\|termino | 你介意我喝完吗 | ¿te importa si termino algo aquí? | ¿te importa si termino algo? | No 这里/那里 in the Chinese: aquí dropped. |
| 281 L02 #4 U | 咖啡\|café | 你介意我喝完咖啡吗 | ¿te importa si termino mi café aquí? | ¿te importa si termino mi café? | No 这里/那里 in the Chinese: aquí dropped. |
| 281 L03 #4 U | 开始\|empieces | 你介意我喝完咖啡你再开始吗 | ¿te importa si termino mi café antes de que empieces aquí? | ¿te importa si termino mi café antes de que empieces? | No 这里/那里 in the Chinese: aquí dropped. |
| 281 L03 #6 U | 开始\|empieces | 我喝完咖啡你再开始 | termino mi café antes de que empieces aquí | termino mi café antes de que empieces | No 这里/那里 in the Chinese: aquí dropped. |
| 282 L01 #6 U | 没问题那个\|no es un problema | 你觉得那没问题吗？ | ¿crees que eso no es un problema aquí? | ¿crees que eso no es un problema? | No 这里/那里 in the Chinese: aquí dropped. |
| 284 L01 #4 U | 你认识\|conoces | 你认识我妹妹的朋友吗 | ¿conoces al amigo de mi hermana aquí? | ¿conoces al amigo de mi hermana? | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #3 (你认识我妹妹的朋友 \| conoces al amigo de mi hermana) — Chinese differs: keep, flag. |
| 285 L01 #8 U | 说\|habla español | 那个老朋友会说西班牙语吗? | ¿ese viejo amigo habla español aquí? | ¿ese viejo amigo habla español? | No 这里/那里 in the Chinese: aquí dropped. |
| 287 L01 #6 U | 多少\|cuántas | 你认识多少人? | ¿cuántas personas conoces aquí? | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #3 (你认识多少人? \| ¿cuántas personas conoces?) — propose delete.** |
| 287 L02 #6 U | 喜欢看电视的\|quienes les gusta | 你认识多少喜欢看电视的人？ | ¿cuántas personas conoces a quienes les gusta ver la televisión aquí? | ¿cuántas personas conoces a quienes les gusta ver la televisión? | No 这里/那里 in the Chinese: aquí dropped. |
| 287 L02 #8 U | 喜欢看电视的\|quienes les gusta | 你认识喜欢看电视的人吗 | ¿conoces a quienes les gusta ver la televisión aquí? | ¿conoces a quienes les gusta ver la televisión? | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #5 (认识喜欢看电视的人 \| conoces a quienes les gusta ver la televisión) — Chinese differs: keep, flag. |
| 289 L01 #7 U | 我想知道\|pregunto | 我想知道他会不会帮我 | me pregunto si él va a ayudarme aquí | me pregunto si él va a ayudarme | No 这里/那里 in the Chinese: aquí dropped. |
| 290 L01 #4 U | 知不知道\|sabe | 我想知道他知不知道答案 | me pregunto si él sabe la respuesta aquí | me pregunto si él sabe la respuesta | No 这里/那里 in the Chinese: aquí dropped. |
| 291 L01 #4 U | 希望我很快就能\|espero poder hablar | 我希望我很快就能说得更好 | espero poder hablar mejor pronto aquí | espero poder hablar mejor pronto | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #3 (希望我很快就能说得更好 \| espero poder hablar mejor pronto) — Chinese differs: keep, flag. |
| 294 L01 #4 U | 足够时间\|suficiente tiempo | 我今晚没足够时间 | no tengo suficiente tiempo esta noche aquí | no tengo suficiente tiempo esta noche | No 这里/那里 in the Chinese: aquí dropped. |
| 294 L01 #7 U | 足够时间\|suficiente tiempo | 我没足够时间那个 | no tengo suficiente tiempo para hacer eso aquí | no tengo suficiente tiempo para hacer eso | No 这里/那里 in the Chinese: aquí dropped. |
| 294 L02 #4 U | 打电话\|llamarte | 我今晚没足够时间给你打电话 | no tengo suficiente tiempo para llamarte esta noche aquí | no tengo suficiente tiempo para llamarte esta noche | No 这里/那里 in the Chinese: aquí dropped. |
| 295 L01 #4 U | 没说\|dije | 我没说我想一天就完成 | no dije que quería terminar en un día aquí | no dije que quería terminar en un día | No 这里/那里 in the Chinese: aquí dropped. |
| 295 L01 #5 U | 没说\|dije | 我以为我没说那个 | pensé que no dije eso aquí | pensé que no dije eso | No 这里/那里 in the Chinese: aquí dropped. |
| 296 L01 #4 U | 需要多一点时间\|necesitaba | 我说我需要多一点时间 | dije que necesitaba un poco más de tiempo aquí | dije que necesitaba un poco más de tiempo | No 这里/那里 in the Chinese: aquí dropped. Spanish twin of #3 (说我需要多一点时间 \| dije que necesitaba un poco más de tiempo) — Chinese differs: keep, flag. |
| 296 L01 #5 U | 需要多一点时间\|necesitaba | 我以为我需要多一点时间 | pensé que necesitaba un poco más de tiempo aquí | pensé que necesitaba un poco más de tiempo | No 这里/那里 in the Chinese: aquí dropped. |
| 296 L01 #6 U | 需要多一点时间\|necesitaba | 你需要多一点时间吗？ | ¿necesitas un poco más de tiempo aquí? | ¿necesitas un poco más de tiempo? | No 这里/那里 in the Chinese: aquí dropped. |
| 296 L01 #7 U | 需要多一点时间\|necesitaba | 我以前需要多一点时间 | necesitaba un poco más de tiempo desde antes aquí | necesitaba un poco más de tiempo desde antes | No 这里/那里 in the Chinese: aquí dropped. |
| 298 L01 #4 U | 没什么好说的了\|queda | 我没什么好说的了 | no me queda nada que decir aquí | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #3 (我没什么好说的了 \| no me queda nada que decir) — propose delete.** |
| 299 L01 #4 U | 付\|pagar | 他想付那个 | él quiere pagar eso aquí | él quiere pagar eso | No 这里/那里 in the Chinese: aquí dropped. |
| 299 L01 #6 U | 付\|pagar | 你想付多少？ | ¿cuánto quieres pagar aquí? | ¿cuánto quieres pagar? | No 这里/那里 in the Chinese: aquí dropped. |
| 299 L01 #7 U | 付\|pagar | 他以前想付那个 | él quería pagar eso antes aquí | él quería pagar eso antes | No 这里/那里 in the Chinese: aquí dropped. |
| 299 L01 #8 U | 付\|pagar | 我想付那个 | yo quiero pagar eso aquí | yo quiero pagar eso | No 这里/那里 in the Chinese: aquí dropped. |
| 299 L02 #4 U | 一半\|mitad | 他想付一半 | él quiere pagar la mitad aquí | él quiere pagar la mitad | No 这里/那里 in the Chinese: aquí dropped. |
| 299 L02 #6 U | 一半\|mitad | 你想付一半吗 | ¿quieres pagar la mitad aquí? | ¿quieres pagar la mitad? | No 这里/那里 in the Chinese: aquí dropped. |
| 299 L02 #8 U | 一半\|mitad | 他以前也想付一半 | él quería pagar la mitad antes aquí | él quería pagar la mitad antes | No 这里/那里 in the Chinese: aquí dropped. |
| 300 L01 #4 U | 显得\|parecer | 她不想显得那个 | ella no quiere parecer así aquí | DELETE (dup) | No 这里/那里 in the Chinese: aquí dropped. **becomes duplicate of #3 (她不想显得那个 \| ella no quiere parecer así) — propose delete.** |
| 300 L01 #6 U | 显得\|parecer | 你不想显得那个吗 | ¿no quieres parecer así aquí? | ¿no quieres parecer así? | No 这里/那里 in the Chinese: aquí dropped. |
| 300 L01 #7 U | 显得\|parecer | 她以前不想显得那个 | ella no quería parecer así antes aquí | ella no quería parecer así antes | No 这里/那里 in the Chinese: aquí dropped. |
| 300 L01 #8 U | 显得\|parecer | 我不想显得那个 | yo no quiero parecer así aquí | yo no quiero parecer así | No 这里/那里 in the Chinese: aquí dropped. |
| 300 L02 #4 U | 不友好\|antipática | 她不想显得不友好 | ella no quiere parecer antipática aquí | ella no quiere parecer antipática | No 这里/那里 in the Chinese: aquí dropped. |
| 300 L02 #7 U | 不友好\|antipática | 她以前不想显得不友好 | ella no quería parecer antipática antes aquí | ella no quería parecer antipática antes | No 这里/那里 in the Chinese: aquí dropped. |
| 300 L02 #8 U | 不友好\|antipática | 我也不想显得不友好 | yo no quiero parecer antipática aquí | yo no quiero parecer antipática | No 这里/那里 in the Chinese: aquí dropped. |

## THERE (那里/那边): 26 rows

| seed | LEGO | Chinese | Spanish now | proposed | reason |
|---|---|---|---|---|---|
| 196 L01 #3 B | 儿子\|hijo | 我儿子在那里 | mi hijo está aquí | (Spanish same) · ZH→我儿子在这里 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 196 L02 #3 B | 工作当\|trabaja | 我儿子在那里工作当 | mi hijo trabaja aquí | (Spanish same) · ZH→我儿子在这里工作当 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 197 L01 #3 B | 女儿\|hija | 我女儿在那里工作 | mi hija trabaja aquí | (Spanish same) · ZH→我女儿在这里工作 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 197 L01 #4 U | 女儿\|hija | 我女儿今天在那里 | mi hija está aquí hoy | (Spanish same) · ZH→我女儿今天在这里 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 198 L01 #2 B | 朋友以前\|solía | 朋友以前在那里工作 | solía trabajar aquí | (Spanish same) · ZH→朋友以前在这里工作 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 198 L01 #5 U | 朋友以前\|solía | 我朋友以前在那里工作 | mi amigo solía trabajar aquí | (Spanish same) · ZH→我朋友以前在这里工作 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 199 L01 #3 B | 他们说\|dicen | 他们说今天在那里 | dicen que están aquí hoy | (Spanish same) · ZH→他们说今天在这里 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 213 L01 #3 B | 过得开心\|pasaste | 你那里过得开心吗 | ¿lo pasaste bien aquí antes? | (Spanish same) · ZH→你以前在这里过得开心吗 | The Chinese says 那里. allí is untaught until S0289L02 (P1/K14), so the Chinese becomes 这里 and keeps the Spanish. 以前 is added so the Chinese also says the "antes" in the Spanish. Without it, 你在这里过得开心吗 would point at two Spanish forms in this basket (#4). ⚑ "antes" has no Chinese |
| 213 L01 #4 U | 过得开心\|pasaste | 你在那里过得开心吗 | ¿lo pasaste bien aquí? | (Spanish same) · ZH→你在这里过得开心吗 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 213 L02 #9 U | 周末\|fin de semana | 你周末在那里吗 | ¿estás aquí el fin de semana? | (Spanish same) · ZH→你周末在这里吗 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 217 L02 #7 U | 我星期天在哪\|domingo | 你星期天在那里吗 | ¿estás aquí el domingo? | (Spanish same) · ZH→你星期天在这里吗 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 218 L01 #6 U | 那很好\|agradable | 在那里工作很好 | fue agradable trabajar aquí | (Spanish same) · ZH→在这里工作很好 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 225 L01 #5 U | 男人\|hombre | 那个男人在那里 | el hombre está aquí | (Spanish same) · ZH→那个男人在这里 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 228 L01 #3 B | 女人\|mujer | 那女人在那里 | la mujer está aquí | (Spanish same) · ZH→那女人在这里 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 228 L01 #4 U | 女人\|mujer | 那个女人在那里工作 | la mujer trabaja aquí | (Spanish same) · ZH→那个女人在这里工作 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 228 L02 #3 B | 那个\|esa | 那个女人在那里 | esa mujer está aquí | (Spanish same) · ZH→那个女人在这里 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 228 L02 #7 U | 那个\|esa | 那个女人在那里工作 | esa mujer trabaja aquí | (Spanish same) · ZH→那个女人在这里工作 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 229 L01 #7 U | 我认识一个\|conozco a un | 我认识一个人在那里工作 | conozco a un hombre que trabaja aquí | (Spanish same) · ZH→我认识一个人在这里工作 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 229 L01 #10 U | 我认识一个\|conozco a un | 我认识一个年轻人在那里 | conozco a un hombre joven aquí | (Spanish same) · ZH→我认识一个年轻人在这里 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 230 L01 #5 U | 老\|viejo | 那个老人在那里 | ese hombre viejo está aquí | (Spanish same) · ZH→那个老人在这里 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 233 L01 #4 U | 见了一个人\|conocí | 我昨晚见了一个在那里工作的人 | conocí a alguien anoche que trabaja aquí | (Spanish same) · ZH→我昨晚见了一个在这里工作的人 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 233 L02 #7 U | 哥哥\|hermano | 你哥哥在那里吗? | ¿tu hermano está aquí? | (Spanish same) · ZH→你哥哥在这里吗? | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 238 L01 #8 U | 妈妈喜欢\|a mi madre le gusta | 妈妈喜欢那里 | a mi madre le gusta aquí | (Spanish same) · ZH→妈妈喜欢这里 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 239 L01 #8 U | 爸爸不喜欢\|a mi padre no le gusta | 爸爸不喜欢那里 | a mi padre no le gusta aquí | (Spanish same) · ZH→爸爸不喜欢这里 | The Chinese says 那里 "there". allí is first taught at S0289L02, so using it here breaks P1/K14. The prompt is what is wrong (K14): change 那里 to 这里 and keep the Spanish. |
| 258 L01 #4 U | 那边\|ahí | 那边那个蓝色的东西是什么 | ¿qué es esa cosa azul de ahí aquí? | ¿qué es esa cosa azul de ahí? | The Chinese 那边 is already said by "de ahí" (the LEGO). The trailing aquí was extra, so it is dropped. |
| 289 L01 #4 U | 我想知道\|pregunto | 我想知道她今天下午会不会在那里 | me pregunto si ella va a estar esta tarde aquí | (Spanish same) · ZH→我想知道她今天下午会不会在这里 | allí is taught by the NEXT LEGO of this seed (S0289L02), so it cannot be used under L01 (P2: no later sibling). Keep the Spanish and make the Chinese say 这里. The alternative is moving the row under L02 with allí. |

## AMBIGUOUS (来/来了): 4 rows

| seed | LEGO | Chinese | Spanish now | proposed | reason |
|---|---|---|---|---|---|
| 156 L01 #7 U | 下个月\|el próximo mes | 下个月我可以来吗？ | ¿puedo estar el próximo mes aquí? | (Spanish same) · ZH→下个月我可以在这里吗？ | 来 = "come", but venir is first taught at seed 167, so it cannot be used here (P1/K14). Keep the Spanish and make the Chinese say 在这里. |
| 156 L01 #9 U | 下个月\|el próximo mes | 你下个月能来吗？ | ¿puedes estar el próximo mes aquí? | (Spanish same) · ZH→你下个月能在这里吗？ | Same as row above: 来 = "come", venir is untaught until seed 167. Keep the Spanish, make the Chinese say 在这里. |
| 181 L03 #8 U | 我的们\|mis | 我的朋友们都来了 | mis amigos están aquí | (Spanish same) · ZH→我的朋友们在这里 | 都来了 = "have all come", which implies here. Default: keep the Spanish, make the Chinese say 在这里 (todos is not in the Spanish, so 都 goes too). |
| 196 L01 #4 U | 儿子\|hijo | 我儿子今天来了 | mi hijo está aquí hoy | (Spanish same) · ZH→我儿子今天在这里 | 来了 = "has come", which implies here. Default: keep the Spanish, make the Chinese say 在这里 (vino is untaught until seed 414). |

## KEEP: 59 rows

| seed | LEGO | Chinese | Spanish now | proposed | reason |
|---|---|---|---|---|---|
| 34 SEED |  | 其他人在这里的时候他不想安静。 | Él no quiere estar callado cuando otras personas están aquí. | (same) | The Chinese has 这里/这附近: keep. |
| 34 L04 #9 U | 安静\|callado | 其他人在这里的时候他不想安静。 | Él no quiere estar callado cuando otras personas están aquí. | (same) | The Chinese has 这里/这附近: keep. |
| 34 L05 LEGO |  | 她们在这里 | están aquí | (same) | The Chinese has 这里/这附近: keep. |
| 34 L05 #2 C | 她们在这里\|están aquí | 在这里 | aquí | (same) | The Chinese has 这里/这附近: keep. |
| 34 L05 #3 B | 她们在这里\|están aquí | 她们在这里 | están aquí | (same) | The Chinese has 这里/这附近: keep. |
| 34 L05 #4 B | 她们在这里\|están aquí | 其他人在这里。 | otras personas están aquí | (same) | The Chinese has 这里/这附近: keep. |
| 34 L05 #5 B | 她们在这里\|están aquí | 更多人在这里。 | más personas están aquí | (same) | The Chinese has 这里/这附近: keep. |
| 34 L05 #6 B | 她们在这里\|están aquí | 说西班牙语的人在这里。 | personas que hablan español están aquí | (same) | The Chinese has 这里/这附近: keep. |
| 34 L05 #7 U | 她们在这里\|están aquí | 当其他人在这里，他不想安静。 | cuando otras personas están aquí, él no quiere estar callado | (same) | The Chinese has 这里/这附近: keep. |
| 34 L05 #8 U | 她们在这里\|están aquí | 更多说西班牙语的人在这里。 | más personas que hablan español están aquí | (same) | The Chinese has 这里/这附近: keep. |
| 34 L05 #9 U | 她们在这里\|están aquí | 他不想安静当其他人在这里。 | él no quiere estar callado cuando otras personas están aquí | (same) | The Chinese has 这里/这附近: keep. |
| 34 L05 #10 U | 她们在这里\|están aquí | 我喜欢认识人当他们在这里。 | me gusta conocer a personas cuando están aquí | (same) | The Chinese has 这里/这附近: keep. |
| 34 L05 #11 U | 她们在这里\|están aquí | 因为更多人在这里了。 | porque más personas están aquí | (same) | The Chinese has 这里/这附近: keep. |
| 36 L01 #10 U | 打断\|interrumpir | 当其他人在这里时，她不想打断。 | ella no quiere interrumpir cuando otras personas están aquí | (same) | The Chinese has 这里/这附近: keep. |
| 53 L01 #2 B | 把信放在这里\|poner | 想放在这里 | quería poner aquí | (same) | The Chinese has 这里/这附近: keep. |
| 53 L01 #3 B | 把信放在这里\|poner | 想放信在这里 | quería poner una carta aquí | (same) | The Chinese has 这里/这附近: keep. |
| 53 L01 #4 U | 把信放在这里\|poner | 我想把信放在这里。 | quiero poner una carta aquí | (same) | The Chinese has 这里/这附近: keep. |
| 53 L01 #5 U | 把信放在这里\|poner | 我上星期想把信放在这里。 | la semana pasada quería poner una carta aquí | (same) | The Chinese has 这里/这附近: keep. |
| 53 L01 #6 U | 把信放在这里\|poner | 我在试着把信放在这里。 | estoy intentando poner una carta aquí | (same) | The Chinese has 这里/这附近: keep. |
| 53 L01 #7 U | 把信放在这里\|poner | 他上星期想把信放在这里。 | la semana pasada él quería poner una carta aquí | (same) | The Chinese has 这里/这附近: keep. |
| 53 L01 #8 U | 把信放在这里\|poner | 你想把信放在这里吗？ | ¿quieres poner una carta aquí? | (same) | The Chinese has 这里/这附近: keep. |
| 53 L03 #4 B | 他的信\|su carta | 放他的信在这里 | poner su carta aquí | (same) | The Chinese has 这里/这附近: keep. |
| 53 L03 #6 U | 他的信\|su carta | 我想放他的信在这里。 | quiero poner su carta aquí | (same) | The Chinese has 这里/这附近: keep. |
| 53 L03 #10 U | 他的信\|su carta | 你想把他的信放在这里吗？ | ¿quieres poner su carta aquí? | (same) | The Chinese has 这里/这附近: keep. |
| 70 L02 #8 U | 任何人\|nadie | 任何人都不想在这里 | nadie quiere estar aquí | (same) | The Chinese has 这里/这附近: keep. |
| 70 L03 #8 U | 听到\|escuchara | 我不想让任何人在这里听到 | no quería que nadie escuchara aquí | (same) | The Chinese has 这里/这附近: keep. |
| 79 L01 #9 U | 会准备好\|estaré | 我明天会在这里。 | estaré aquí mañana | (same) | The Chinese has 这里/这附近: keep. |
| 84 L02 #10 U | 我不认识\|no conozco | 我不认识这里的任何人 | no conozco a nadie aquí | (same) | The Chinese has 这里/这附近: keep. |
| 89 L02 #6 B | 这会很棒\|sería genial | 在这里就太好了 | sería genial estar aquí | (same) | The Chinese has 这里/这附近: keep. |
| 89 L02 #10 U | 这会很棒\|sería genial | 明天能在这里就太好了 | sería genial estar aquí mañana | (same) | The Chinese has 这里/这附近: keep. |
| 93 L01 #5 U | 唯一\|única | 她是这里唯一的人。 | ella es la única persona aquí | (same) | The Chinese has 这里/这附近: keep. |
| 101 L01 #1 B | 我们\|estamos | 我们在这里 | estamos aquí | (same) | The Chinese has 这里/这附近: keep. |
| 101 L01 #7 U | 我们\|estamos | 我们在这里帮你 | estamos aquí para ayudarte | (same) | The Chinese has 这里/这附近: keep. |
| 107 L02 #9 U | 半夜\|en medio de la noche | 半夜在这里很难 | es difícil estar aquí en medio de la noche | (same) | The Chinese has 这里/这附近: keep. |
| 117 L01 #1 B | 当时\|estábamos | 我们当时在这里吗？ | ¿estábamos aquí? | (same) | The Chinese has 这里/这附近: keep. |
| 117 L01 #4 U | 当时\|estábamos | 我觉得比我们在这里的时候好。 | me siento mejor que cuando estábamos aquí | (same) | The Chinese has 这里/这附近: keep. |
| 117 L01 #7 U | 当时\|estábamos | 我们是什么时候在这里的？ | ¿cuándo estábamos aquí? | (same) | The Chinese has 这里/这附近: keep. |
| 126 L01 #7 U | 见你\|verte | 我可以在这里见你。 | podría verte aquí | (same) | The Chinese has 这里/这附近: keep. |
| 127 L01 #7 U | 你是\|eres | 你在这里很重要 | eres muy importante aquí | (same) | The Chinese has 这里/这附近: keep. |
| 135 L01 #6 U | 当然\|por supuesto | 当然你可以来这里 | por supuesto que puedes ir aquí | (same) | KEEP aquí. Seen but not fixed: "ir aquí" should be "venir aquí" (来这里). |
| 145 L02 #9 U | 自从\|desde | 我从以前就在这里了 | estoy aquí desde antes | (same) | The Chinese has 这里/这附近: keep. |
| 170 L02 #6 U | 找到它\|buscarlo | 我可以在这里找到它。 | podría buscarlo aquí | (same) | The Chinese has 这里/这附近: keep. |
| 172 L01 #9 U | 自己能行\|solo | 我独自在这里。 | estoy aquí solo | (same) | The Chinese has 这里/这附近: keep. |
| 184 L01 #8 U | 它们\|los | 我觉得我在这里见过它们 | creo que los vi aquí | (same) | The Chinese has 这里/这附近: keep. |
| 184 L02 #10 U | 留下了\|dejaste | 你把重要的东西放在这里了 | dejaste algo importante aquí | (same) | The Chinese has 这里/这附近: keep. |
| 196 L02 #7 U | 工作当\|trabaja | 你知道我儿子在这里工作吗？ | ¿sabes que mi hijo trabaja aquí? | (same) | The Chinese has 这里/这附近: keep. |
| 208 L01 #8 U | 开会\|reuniéndose | 他们明天在这里开会 | están reuniéndose aquí mañana | (same) | The Chinese has 这里/这附近: keep. |
| 212 L01 #8 U | 我们知道\|sabemos | 我们知道你在这里 | sabemos que estás aquí | (same) | The Chinese has 这里/这附近: keep. |
| 213 L02 #8 U | 周末\|fin de semana | 我周末在这里 | estaba aquí el fin de semana | (same) | The Chinese has 这里/这附近: keep. |
| 276 SEED |  | 不，我还能在这里待一会儿。 | No, puedo quedarme aquí un poco más. | (same) | The Chinese has 这里/这附近: keep. |
| 276 L01 #2 B | 待一会儿\|quedarme | 能在这里待一会儿 | puedo quedarme aquí | (same) | The Chinese has 这里/这附近: keep. |
| 276 L01 #3 B | 待一会儿\|quedarme | 还能在这里待一会儿 | puedo quedarme aquí un poco más | (same) | The Chinese has 这里/这附近: keep. |
| 276 L01 #4 U | 待一会儿\|quedarme | 我还能在这里待一会儿 | puedo quedarme aquí un poco más aquí | puedo quedarme aquí un poco más | Keep the first aquí (这里). The second, doubled aquí at the end is dropped. Spanish twin of #3 (还能在这里待一会儿 \| puedo quedarme aquí un poco más) — Chinese differs: keep, flag. |
| 276 L01 #10 U | 待一会儿\|quedarme | 不，我还能在这里待一会儿。 | No, puedo quedarme aquí un poco más. | (same) | The Chinese has 这里/这附近: keep. |
| 293 L02 #4 B | 见我\|quedar conmigo | 在这里见我 | quedar conmigo aquí | (same) | The Chinese has 这里/这附近: keep. |
| 293 L02 #8 U | 见我\|quedar conmigo | 他要在这里见我。 | él quiere quedar conmigo aquí | (same) | The Chinese has 这里/这附近: keep. |
| 506 SEED |  | 多年前我们搬走之前，我曾住在这附近。 | Vivía por aquí hace años antes de que nos mudáramos. | (same) | The Chinese has 这里/这附近: keep. |
| 521 SEED |  | 我担心你会忘记我们为什么需要留在这里。 | Me temo que olvidarás por qué necesitábamos quedarnos aquí. | (same) | The Chinese has 这里/这附近: keep. |
| 582 SEED |  | 在这里长大是什么感觉？ | ¿Cómo es crecer aquí? | (same) | The Chinese has 这里/这附近: keep. |

## The two LEGOs

**S0051L03 · 西班牙语 | amigo → 朋友 | amigo.** Seed 51 is 我喜欢和朋友做有趣的事 | Disfruto haciendo cosas interesantes con mis amigos. All 8 of its rows already say 朋友 in the Chinese (和朋友说西班牙语 | hablar español con un amigo, and so on), so **no practice row's Chinese changes.** The LEGO clash with S0265L01 "朋友那个|amigo" goes away, since both will say 朋友 → amigo. S0051L04 和朋友们|con mis amigos stays distinct (the plural, with mis). Re-record: the LEGO's Chinese clip (朋友, 2 characters). The intro also needs re-recording: it currently says 西班牙语里。「事」。如「我喜欢和朋友做有趣的事。」。是： ("thing"), and should be **西班牙语里。「朋友」。是：** (about 12 characters). 0 Spanish characters.

**S0122L02 · 主意 | buena → 好 | buena.** Seed 122 is 我觉得那是个好主意 | Creo que es una buena idea. S0122L01 is already 主意|idea, so today 主意 points at two Spanish words (a ZUT fault). 好 fits all 7 of its rows: 好主意 | buena idea, 那是个好主意, 很好的主意 | una idea muy buena, 你的主意很好 | tu idea es buena, and so on. **No practice row's Chinese changes.** Watch: 好 is already the component 好|bien in S0013L02 很好|muy bien, S0128 and S0140, so a bare 好 prompt can mean bien or buena. **Proposed intro:** **西班牙语里。「好」。如「好主意」。是：** (about 19 characters). It disambiguates by example (K23). The current intro says 「经过」 ("passed by"), which is wrong. **Alternative:** 好主意 | buena idea would avoid the 好 clash, but 2 rows (很好的主意 | una idea muy buena, 你的主意很好 | tu idea es buena) would no longer contain the LEGO and would need rewording. Recommendation: 好 | buena with the example intro. Re-record: the LEGO's Chinese clip (1 character) and the intro. 0 Spanish characters.

## How this was made
One read of the QA copy with the committed `tools/course-optimization/course-dump-readonly-2026-10-14.cjs`, run unchanged. Every row containing "aquí" was pulled from the dump file. Each one was sorted by whether its Chinese has 这里/这儿/这边/这附近 or 那里/那儿/那边, and then **all 379 were read**. Hand calls are listed as overrides in the plan script. "Taught" means the first seed where the exact Spanish word appears in a seed sentence, a LEGO or a component. Duplicates were checked within the same basket after the rewrites, with punctuation and case folded.
