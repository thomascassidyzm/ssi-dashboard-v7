# spa_for_zho stray aquí fix — what was applied (cs #300, 3 Dec)

Plan: cs #193 (d/4a111d69), Kai "Y" 3 Dec 09:44Z. Every planned row was checked against the live text first: **0 drift**. Rows were written first, audio after.

- **Rows changed: 298**. 271 DROP aquí, 26 THERE (24 Chinese 那里→这里 + S0289L01 #4; S0258 drops its trailing aquí), and 1 KEEP row (S0276L01 #4 loses its second aquí). The 6 plan rewordings are included.
- **Rows deleted: 19**: 18 that became exact duplicates of a sibling (sibling confirmed live), plus S0246L01U03.
- **LEGOs: 2**. S0051L03 西班牙语→**朋友**|amigo, S0122L02 主意→**好**|buena.
- **Held by ruling: 4** 来/来了 rows, untouched: S0156L01U02, S0156L01U04, S0181L03U05, S0196L01U01.
- **Edit events:** a29c29aa, 6c2b13a5, 5221e68e, 4dd593a7, ff4dacaa, f342f68e, 938fe8e2, 8616eb1a, dce46e49, 3e9a2185, 6ad8f0d3, af0a65a1, 20e7f95b, eddbd82b. **Link events:** 290f83b8, b311e849, bb731d07, 7b60818f, 3b79f7ca (404 slots linked).
- **Audio:** 10,108 characters (9,900 Spanish, 208 Chinese), Cartesia, course cast voices. Answers: {'EXISTS_IN_LANGUAGE': 65, 'library': 18, 'rendered': 386, 'VOICE_NOT_CAST': 2}. Every new clip is **UNHEARD**.
- **Silent before → after (live reads):** phrases 0 → 33, LEGOs 0 → 0, seeds 365 → 365 (the seed sentences carry no clips in this course; this job touched none).

**Tiles.** A phrase text edit does not refresh its tiles, so every op also wrote the row's tiles with the dropped aquí taken out. For the 6 rewordings and S0181L04U02 ("están aquí" was one LEGO tile), each LEGO tile still in the sentence was kept and the other words became plain (ghost) tiles. After the LEGO edits, Popty refreshed 64 tiles. It could not place 2 rows and flagged them for a person: S0123L03C01, S0124L01C03.

## Slots left empty (refusals are the answer; none retried)

| row | empty | Chinese | Spanish | why |
|---|---|---|---|---|
| S0168L01U05 | target1, target2 | 你今天想让我做什么? | ¿qué quieres que haga hoy? | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0174L01U02 | target1, target2 | 你今天想做什么 | ¿qué quieres hacer hoy? | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0180L01U01 | target1, target2 | 我妈妈想来 | mi madre quiere venir | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0182L02U04 | target1, target2 | 我今天见过她们 | las he visto | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0191L01U02 | target1, target2 | 我今天很忙 | estoy ocupado hoy | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0194L02U02 | target1, target2 | 那个钱在哪里？ | ¿dónde está el dinero? | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0206L01U05 | target1, target2 | 你完成了你需要做的吗 | ¿has hecho lo que necesitabas? | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0212L01U02 | target1, target2 | 我们知道那很重要 | sabemos que es importante | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0215L01U05 | target1, target2 | 我昨晚见了朋友 | vi a unos amigos anoche | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0216L02U03 | target1, target2 | 你想要水吗 | ¿quieres agua? | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0216L02U04 | target1, target2 | 我需要水 | necesito agua | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0216L03U04 | target1, target2 | 我想要一杯水 | quiero un vaso de agua | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0218L02U03 | target1, target2 | 那很好能放松一下 | fue agradable relajarse | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0222L01U05 | target1, target2 | 她会问你那个 | te va a preguntar eso | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0224L02U01 | target1, target2 | 他会给你一个答案 | te daría una respuesta | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0224L03B03 | target1, target2 | 他能的话他会给你答案 | daría una respuesta si pudiera | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0224L03U03 | target1, target2 | 如果他能的话他会帮你 | te daría ayuda si pudiera | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0228L03U04 | target1, target2 | 她如果能的话会帮你 | te ayudaría si pudiera | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0241L01U04 | target1, target2 | 我想给她那个答案 | quiero darle la respuesta | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0244L01U01 | target1, target2 | 我很高兴做了这么多 | estoy contento con cuánto he hecho | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0245L02U01 | target1, target2 | 但是她太忙了 | pero estaba demasiado ocupada | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0245L02U02 | target1, target2 | 我以为她太忙了 | pensé que estaba demasiado ocupada | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0256L01U04 | target1, target2 | 我不到一个小时准备好那个 | creo que estaré listo para hacer eso | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0265L01U01 | target1, target2 | 我认识一个朋友 | conozco a un amigo | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0267L01U01 | target1, target2 | 你有你朋友的消息吗 | ¿has sabido de tu amigo? | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0268L03U01 | target1, target2 | 她上周给我发了两封邮件 | ella me envió dos correos la semana pasada | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0270L01U05 | target1, target2 | 因为我会迟到那个 | porque voy a llegar tarde | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0277L01U01 | target1, target2 | 我下周初有个重要会议 | tengo una reunión importante temprano la próxima semana | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0277L01U03 | target1, target2 | 你有个重要会议吗 | ¿tienes una reunión importante? | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0279L01U02 | target2 | 我以为时间不多了 | pensé que no quedaba mucho tiempo | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0281L02U01 | target1, target2 | 你介意我喝完咖啡吗 | ¿te importa si termino mi café? | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0281L03U03 | target1, target2 | 我喝完咖啡你再开始 | termino mi café antes de que empieces | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0299L02U03 | target1, target2 | 你想付一半吗 | ¿quieres pagar la mitad? | EXISTS_IN_LANGUAGE: this Spanish is already recorded in other courses, in Azure voices. A new Cartesia take needs a re-record grant (Kai's token). Linking the Azure take was refused (VOICE_MISMATCH). |
| S0051L03 | presentation | 朋友 | amigo | VOICE_NOT_CAST: the course config names Azure Xiaochen for intros, and zho is cast in Cartesia. Which Cartesia voice reads spa_for_zho intros is the course's call, so it was not picked here. |
| S0122L02 | presentation | 好 | buena | VOICE_NOT_CAST: the course config names Azure Xiaochen for intros, and zho is cast in Cartesia. Which Cartesia voice reads spa_for_zho intros is the course's call, so it was not picked here. |

## Applied, op by op

| op | id | before (Chinese / Spanish) | after |
|---|---|---|---|
| phrase.update | S0168L01U05 | 你今天想让我做什么? / ¿qué quieres que haga hoy aquí? | 你今天想让我做什么? / ¿qué quieres que haga hoy? |
| phrase.update | S0174L01U02 | 你今天想做什么 / ¿qué quieres hacer aquí hoy? | 你今天想做什么 / ¿qué quieres hacer hoy? |
| phrase.update | S0176L01U02 | 你想去哪里 / ¿adónde quieres ir aquí? | 你想去哪里 / ¿adónde quieres ir? |
| phrase.update | S0177L02U02 | 虽然我想来 / aunque quería venir aquí | 虽然我想来 / aunque quería venir |
| phrase.update | S0178L01U02 | 你今天要做什么? / ¿qué vas a hacer hoy aquí? | 你今天要做什么? / ¿qué vas a hacer hoy? |
| phrase.update | S0178L01U05 | 你要做别的事情吗 / ¿vas a hacer otra cosa aquí? | 你要做别的事情吗 / ¿vas a hacer otra cosa? |
| phrase.update | S0179L01U04 | 你想看书吗 / ¿quieres leer mi libro aquí? | 你想看书吗 / ¿quieres leer mi libro? |
| phrase.update | S0180L01U01 | 我妈妈想来 / mi madre quiere venir aquí | 我妈妈想来 / mi madre quiere venir |
| phrase.update | S0181L01U03 | 我看见了那本书 / he visto ese libro aquí | 我看见了那本书 / he visto ese libro |
| phrase.update | S0181L04U01 | 你有没有看到我的钥匙 / ¿has visto mis llaves aquí? | 你有没有看到我的钥匙 / ¿has visto mis llaves? |
| phrase.update | S0181L04U02 | 我的钥匙不见了 / mis llaves no están aquí | 我的钥匙不见了 / mis llaves no están |
| phrase.update | S0181L05U02 | 它在某处 / está en alguna parte aquí | 它在某处 / está en alguna parte |
| phrase.update | S0182L02U04 | 我今天见过她们 / las he visto aquí | 我今天见过她们 / las he visto |
| phrase.update | S0191L01U02 | 我今天很忙 / estoy ocupado hoy aquí | 我今天很忙 / estoy ocupado hoy |
| phrase.update | S0194L02U02 | 那个钱在哪里？ / ¿dónde está el dinero aquí? | 那个钱在哪里？ / ¿dónde está el dinero? |
| phrase.update | S0194L02U05 | 那个钱不见了 / el dinero no está aquí | 那个钱不见了 / el dinero no está |
| phrase.update | S0196L01B03 | 我儿子在那里 / mi hijo está aquí | 我儿子在这里 / mi hijo está aquí |
| phrase.update | S0196L02B03 | 我儿子在那里工作当 / mi hijo trabaja aquí | 我儿子在这里工作当 / mi hijo trabaja aquí |
| phrase.update | S0197L01B03 | 我女儿在那里工作 / mi hija trabaja aquí | 我女儿在这里工作 / mi hija trabaja aquí |
| phrase.update | S0197L01U01 | 我女儿今天在那里 / mi hija está aquí hoy | 我女儿今天在这里 / mi hija está aquí hoy |
| phrase.update | S0197L01U03 | 我女儿很好 / mi hija es buena aquí | 我女儿很好 / mi hija es buena |
| phrase.update | S0198L01B02 | 朋友以前在那里工作 / solía trabajar aquí | 朋友以前在这里工作 / solía trabajar aquí |
| phrase.update | S0198L01U02 | 我朋友以前在那里工作 / mi amigo solía trabajar aquí | 我朋友以前在这里工作 / mi amigo solía trabajar aquí |
| phrase.update | S0199L01B03 | 他们说今天在那里 / dicen que están aquí hoy | 他们说今天在这里 / dicen que están aquí hoy |
| phrase.update | S0199L01U04 | 他们说那很有趣 / dicen que es interesante aquí | 他们说那很有趣 / dicen que es interesante |
| phrase.update | S0199L02U01 | 他们想来帮忙 / quieren venir a ayudar aquí | 他们想来帮忙 / quieren venir a ayudar |
| phrase.update | S0199L02U02 | 他们想知道那个 / quieren saber eso aquí | 他们想知道那个 / quieren saber eso |
| phrase.update | S0199L02U04 | 他们说他们想帮忙 / dicen que quieren ayudar aquí | 他们说他们想帮忙 / dicen que quieren ayudar |
| phrase.update | S0202L01U05 | 我不知道你会怎么做 / no sabía qué harías aquí | 我不知道你会怎么做 / no sabía qué harías |
| phrase.update | S0202L02U01 | 如果我请你帮忙你会怎么做 / ¿qué harías si te pidiera ayudar aquí? | 如果我请你帮忙你会怎么做 / ¿qué harías si te pidiera ayudar? |
| phrase.update | S0203L01U01 | 我想让她帮你处理那个 / quería que ella te ayudara a hacer eso aquí | 我想让她帮你处理那个 / quería que ella te ayudara a hacer eso |
| phrase.update | S0204L01U02 | 我忘了你的名字 / he olvidado tu nombre aquí | 我忘了你的名字 / he olvidado tu nombre |
| phrase.update | S0205L01U02 | 那是个好机会 / es una buena oportunidad aquí | 那是个好机会 / es una buena oportunidad |
| phrase.update | S0205L01U04 | 这是个练习说话的机会 / es la oportunidad de practicar hablar aquí | 这是个练习说话的机会 / es la oportunidad de practicar hablar |
| phrase.update | S0206L01B03 | 那就是你需要做的 / lo que necesitabas hacer aquí | 那就是你需要做的 / lo que necesitabas hacer |
| phrase.update | S0206L01U03 | 你以为你需要做的是那个吗？ / ¿es eso lo que necesitabas hacer aquí? | 你以为你需要做的是那个吗？ / ¿es eso lo que necesitabas hacer? |
| phrase.update | S0206L01U05 | 你完成了你需要做的吗 / ¿has hecho lo que necesitabas aquí? | 你完成了你需要做的吗 / ¿has hecho lo que necesitabas? |
| phrase.update | S0207L01U02 | 我不知道怎么说那个 / no sabía cómo decirlo aquí | 我不知道怎么说那个 / no sabía cómo decirlo |
| phrase.update | S0207L01U04 | 我想学怎么说那个 / quería aprender cómo decirlo aquí | 我想学怎么说那个 / quería aprender cómo decirlo |
| phrase.update | S0208L01U01 | 他们想花更多时间开会 / quieren pasar más tiempo reuniéndose aquí | 他们想花更多时间开会 / quieren pasar más tiempo reuniéndose |
| phrase.update | S0210L01U01 | 他们不想来帮忙 / no querían venir a ayudar aquí | 他们不想来帮忙 / no querían venir a ayudar |
| phrase.update | S0210L01U02 | 我以为他们不想那个 / pensé que no querían eso aquí | 我以为他们不想那个 / pensé que no querían eso |
| phrase.update | S0210L01U05 | 他们不想解释那个问题 / no querían explicar el problema aquí | 他们不想解释那个问题 / no querían explicar el problema |
| phrase.update | S0210L02U03 | 我以为他们告诉我们那个 / pensé que nos dijeron eso aquí | 我以为他们告诉我们那个 / pensé que nos dijeron eso |
| phrase.update | S0210L02U04 | 你知道他们告诉我们什么吗 / ¿sabes lo que nos dijeron aquí? | 你知道他们告诉我们什么吗 / ¿sabes lo que nos dijeron? |
| phrase.update | S0211L01U01 | 他们想请人做那个 / querían pedir eso aquí | 他们想请人做那个 / querían pedir eso |
| phrase.update | S0211L01U04 | 你需要请人帮那个吗 / ¿necesitas pedir eso aquí? | 你需要请人帮那个吗 / ¿necesitas pedir eso? |
| phrase.update | S0211L01U05 | 我们需要请人那个 / necesitamos pedir eso aquí | 我们需要请人那个 / necesitamos pedir eso |
| phrase.update | S0211L02U02 | 我需要你的帮忙 / necesito tu ayuda aquí | 我需要你的帮忙 / necesito tu ayuda |
| phrase.update | S0211L02U03 | 谢谢你的帮忙 / gracias por tu ayuda aquí | 谢谢你的帮忙 / gracias por tu ayuda |
| phrase.update | S0211L02U05 | 我们不需要你的帮忙 / no necesitamos tu ayuda aquí | 我们不需要你的帮忙 / no necesitamos tu ayuda |
| phrase.update | S0212L01U02 | 我们知道那很重要 / sabemos que es importante aquí | 我们知道那很重要 / sabemos que es importante |
| phrase.update | S0212L01U04 | 我们不知道怎么说那个 / no sabemos cómo decirlo aquí | 我们不知道怎么说那个 / no sabemos cómo decirlo |
| phrase.update | S0212L02U02 | 你想做那个吗 / ¿quieres lograr eso aquí? | 你想做那个吗 / ¿quieres lograr eso? |
| phrase.update | S0213L01B03 | 你那里过得开心吗 / ¿lo pasaste bien aquí antes? | 你以前在这里过得开心吗 / ¿lo pasaste bien aquí antes? |
| phrase.update | S0213L01U01 | 你在那里过得开心吗 / ¿lo pasaste bien aquí? | 你在这里过得开心吗 / ¿lo pasaste bien aquí? |
| phrase.update | S0213L01U05 | 我不知道你过得开心不开心 / no sabía si lo pasaste bien aquí | 我不知道你过得开心不开心 / no sabía si lo pasaste bien |
| phrase.update | S0213L02B03 | 你在周末过得开心吗 / ¿lo pasaste bien el fin de semana aquí? | 你在周末过得开心吗 / ¿lo pasaste bien el fin de semana? |
| phrase.update | S0213L02U04 | 你周末在那里吗 / ¿estás aquí el fin de semana? | 你周末在这里吗 / ¿estás aquí el fin de semana? |
| phrase.update | S0214L01U02 | 我今晚出去了 / salí esta noche aquí | 我今晚出去了 / salí esta noche |
| phrase.update | S0214L01U04 | 我昨晚出去了 / salí anoche aquí | 我昨晚出去了 / salí anoche |
| phrase.update | S0215L01U01 | 我见了几个朋友 / vi a unos amigos aquí | 我见了几个朋友 / vi a unos amigos |
| phrase.update | S0215L01U05 | 我昨晚见了朋友 / vi a unos amigos anoche aquí | 我昨晚见了朋友 / vi a unos amigos anoche |
| phrase.update | S0216L01U02 | 我以为我喝了那个 / pensé que tomé eso aquí | 我以为我喝了那个 / pensé que tomé eso |
| phrase.update | S0216L01U03 | 我昨晚喝了那个 / tomé eso anoche aquí | 我昨晚喝了那个 / tomé eso anoche |
| phrase.update | S0216L01U04 | 你喝了吗？ / ¿tomaste eso aquí? | 你喝了吗？ / ¿tomaste eso? |
| phrase.update | S0216L01U05 | 我以前也喝了那个 / tomé eso antes aquí | 我以前也喝了那个 / tomé eso antes |
| phrase.update | S0216L02U01 | 我喝了水 / tomé agua aquí | 我喝了水 / tomé agua |
| phrase.update | S0216L02U02 | 那是水 / es agua aquí | 那是水 / es agua |
| phrase.update | S0216L02U03 | 你想要水吗 / ¿quieres agua aquí? | 你想要水吗 / ¿quieres agua? |
| phrase.update | S0216L02U04 | 我需要水 / necesito agua aquí | 我需要水 / necesito agua |
| phrase.update | S0216L03U01 | 我喝了一杯水 / tomé un vaso de agua aquí | 我喝了一杯水 / tomé un vaso de agua |
| phrase.update | S0216L03U02 | 那是一杯水 / es un vaso de agua aquí | 那是一杯水 / es un vaso de agua |
| phrase.update | S0216L03U04 | 我想要一杯水 / quiero un vaso de agua aquí | 我想要一杯水 / quiero un vaso de agua |
| phrase.update | S0216L03U05 | 你要一杯水吗 / ¿quieres un vaso de agua aquí? | 你要一杯水吗 / ¿quieres un vaso de agua? |
| phrase.update | S0216L04U02 | 我喝了两杯水 / tomé un vaso o dos de agua aquí | 我喝了两杯水 / tomé un vaso o dos de agua |
| phrase.update | S0216L04U03 | 我以为那是两个 / pensé que son dos aquí | 我以为那是两个 / pensé que son dos |
| phrase.update | S0216L04U05 | 你要两杯吗 / ¿quieres dos aquí? | 你要两杯吗 / ¿quieres dos? |
| phrase.update | S0217L01U01 | 我星期天没做什么 / no hice mucho el domingo aquí | 我星期天没做什么 / no hice mucho el domingo |
| phrase.update | S0217L01U02 | 我以为我做了那个 / pensé que hice eso aquí | 我以为我做了那个 / pensé que hice eso |
| phrase.update | S0217L01U05 | 我以前也没有做什么 / no hice mucho antes aquí | 我以前也没有做什么 / no hice mucho antes |
| phrase.update | S0217L02U02 | 我星期天在家 / estaba aquí el domingo | 我星期天在家 / estaba en casa el domingo |
| phrase.update | S0217L02U04 | 你星期天在那里吗 / ¿estás aquí el domingo? | 你星期天在这里吗 / ¿estás aquí el domingo? |
| phrase.update | S0218L01B03 | 那次很好 / fue agradable aquí antes | 那次很好 / fue agradable antes |
| phrase.update | S0218L01U01 | 那很好 / fue agradable aquí | 那很好 / fue agradable |
| phrase.update | S0218L01U02 | 我以为那很好 / pensé que fue agradable aquí | 我以为那很好 / pensé que fue agradable |
| phrase.update | S0218L01U03 | 在那里工作很好 / fue agradable trabajar aquí | 在这里工作很好 / fue agradable trabajar aquí |
| phrase.update | S0218L01U04 | 昨晚很好 / fue agradable anoche aquí | 昨晚很好 / fue agradable anoche |
| phrase.update | S0218L02U03 | 那很好能放松一下 / fue agradable relajarse aquí | 那很好能放松一下 / fue agradable relajarse |
| phrase.update | S0219L01U01 | 你看了那个吗 / ¿viste eso aquí? | 你看了那个吗 / ¿viste eso? |
| phrase.update | S0219L01U02 | 你以为你看了那个 / pensé que viste eso aquí | 你以为你看了那个 / pensé que viste eso |
| phrase.update | S0219L01U03 | 你昨晚看了吗 / ¿viste eso anoche aquí? | 你昨晚看了吗 / ¿viste eso anoche? |
| phrase.update | S0219L01U05 | 你以前看了吗 / ¿viste eso antes aquí? | 你以前看了吗 / ¿viste eso antes? |
| phrase.update | S0219L02B03 | 看了一点电视 / viste un poco de televisión aquí | 看了一点电视 / viste un poco de televisión |
| phrase.update | S0219L02U02 | 那是电视 / es televisión aquí | 那是电视 / es la televisión |
| phrase.update | S0219L02U03 | 我以为你看了电视 / pensé que viste televisión aquí | 我以为你看了电视 / pensé que viste televisión |
| phrase.update | S0219L02U04 | 我喜欢看电视 / disfruto la televisión aquí | 我喜欢看电视 / disfruto la televisión |
| phrase.update | S0220L01U02 | 那是足球 / es el fútbol aquí | 那是足球 / es el fútbol |
| phrase.update | S0220L01U04 | 我喜欢看足球 / disfruto el fútbol aquí | 我喜欢看足球 / disfruto el fútbol |
| phrase.update | S0220L02U03 | 我做了那个然后出去 / hice eso y luego salí aquí | 我做了那个然后出去 / hice eso y luego salí |
| phrase.update | S0220L03U02 | 那是电影 / es una película aquí | 那是电影 / es una película |
| phrase.update | S0222L01U03 | 你知道他会问你什么吗 / ¿sabes qué te va a preguntar aquí? | 你知道他会问你什么吗 / ¿sabes qué te va a preguntar? |
| phrase.update | S0222L01U04 | 他今天会问你 / te va a preguntar hoy aquí | 他今天会问你 / te va a preguntar hoy |
| phrase.update | S0222L01U05 | 她会问你那个 / te va a preguntar eso aquí | 她会问你那个 / te va a preguntar eso |
| phrase.update | S0223L01U03 | 她刚开始学说话 / acaba de empezar a hablar aquí | 她刚开始学说话 / acaba de empezar a hablar |
| phrase.update | S0224L01U01 | 他会给你那个 / te daría eso aquí | 他会给你那个 / te daría eso |
| phrase.update | S0224L01U02 | 我以为他会给你那个 / pensé que te daría eso aquí | 我以为他会给你那个 / pensé que te daría eso |
| phrase.update | S0224L01U04 | 如果你要他会给你那个 / te daría eso si quieres aquí | 如果你要他会给你那个 / te daría eso si quieres |
| phrase.update | S0224L01U05 | 我以前会给你那个 / te daría eso antes aquí | 我以前会给你那个 / te daría eso antes |
| phrase.update | S0224L02U01 | 他会给你一个答案 / te daría una respuesta aquí | 他会给你一个答案 / te daría una respuesta |
| phrase.update | S0224L02U02 | 那是个好答案 / es una buena respuesta aquí | 那是个好答案 / es una buena respuesta |
| phrase.update | S0224L02U04 | 你知道那个答案吗 / ¿sabes la respuesta aquí? | 你知道那个答案吗 / ¿sabes la respuesta? |
| phrase.update | S0224L02U05 | 我需要一个答案 / necesito una respuesta aquí | 我需要一个答案 / necesito una respuesta |
| phrase.update | S0224L03B03 | 他能的话他会给你答案 / daría una respuesta si pudiera aquí | 他能的话他会给你答案 / daría una respuesta si pudiera |
| phrase.update | S0224L03U03 | 如果他能的话他会帮你 / te daría ayuda si pudiera aquí | 如果他能的话他会帮你 / te daría ayuda si pudiera |
| phrase.update | S0225L01U02 | 那个男人在那里 / el hombre está aquí | 那个男人在这里 / el hombre está aquí |
| phrase.update | S0225L01U05 | 那个男人是我的朋友 / el hombre es mi amigo aquí | 那个男人是我的朋友 / el hombre es mi amigo |
| phrase.update | S0227L01U04 | 她刚开始练习那个 / acaba de empezar a practicar eso aquí | 她刚开始练习那个 / acaba de empezar a practicar eso |
| phrase.update | S0227L01U05 | 我们想开始练习说话 / queremos empezar a practicar hablar aquí | 我们想开始练习说话 / queremos empezar a practicar hablar |
| phrase.update | S0228L01B03 | 那女人在那里 / la mujer está aquí | 那女人在这里 / la mujer está aquí |
| phrase.update | S0228L01U01 | 那个女人在那里工作 / la mujer trabaja aquí | 那个女人在这里工作 / la mujer trabaja aquí |
| phrase.update | S0228L01U03 | 那个女人是我的朋友 / la mujer es mi amiga aquí | 那个女人是我的朋友 / la mujer es mi amiga |
| phrase.update | S0228L02B03 | 那个女人在那里 / esa mujer está aquí | 那个女人在这里 / esa mujer está aquí |
| phrase.update | S0228L02U01 | 那个女人会帮你 / esa mujer te ayuda aquí | 那个女人会帮你 / esa mujer te ayuda |
| phrase.update | S0228L02U02 | 那个是好的 / esa es buena aquí | 那个是好的 / esa es buena |
| phrase.update | S0228L02U04 | 那个女人在那里工作 / esa mujer trabaja aquí | 那个女人在这里工作 / esa mujer trabaja aquí |
| phrase.update | S0228L02U05 | 那个女人是我的朋友 / esa mujer es mi amiga aquí | 那个女人是我的朋友 / esa mujer es mi amiga |
| phrase.update | S0228L03B03 | 那个女人如果能的话会帮你 / esa mujer te ayudaría si pudiera aquí | 那个女人如果能的话会帮你 / esa mujer te ayudaría si pudiera |
| phrase.update | S0228L03U02 | 我以为她会帮你 / pensé que te ayudaría aquí | 我以为她会帮你 / pensé que te ayudaría |
| phrase.update | S0228L03U03 | 她以前会帮你 / te ayudaría antes aquí | 她以前会帮你 / te ayudaría antes |
| phrase.update | S0228L03U04 | 她如果能的话会帮你 / te ayudaría si pudiera aquí | 她如果能的话会帮你 / te ayudaría si pudiera |
| phrase.update | S0229L01U02 | 我认识一个人在那里工作 / conozco a un hombre que trabaja aquí | 我认识一个人在这里工作 / conozco a un hombre que trabaja aquí |
| phrase.update | S0229L01U04 | 我认识一个人想帮忙 / conozco a un hombre que quiere ayudar aquí | 我认识一个人想帮忙 / conozco a un hombre que quiere ayudar |
| phrase.update | S0229L01U05 | 我认识一个年轻人在那里 / conozco a un hombre joven aquí | 我认识一个年轻人在这里 / conozco a un hombre joven aquí |
| phrase.update | S0230L01U02 | 那个老人在那里 / ese hombre viejo está aquí | 那个老人在这里 / ese hombre viejo está aquí |
| phrase.update | S0230L01U04 | 那个老人是我的朋友 / ese hombre viejo es mi amigo aquí | 那个老人是我的朋友 / ese hombre viejo es mi amigo |
| phrase.update | S0233L01U01 | 我昨晚见了一个在那里工作的人 / conocí a alguien anoche que trabaja aquí | 我昨晚见了一个在这里工作的人 / conocí a alguien anoche que trabaja aquí |
| phrase.update | S0233L01U02 | 我昨晚见了一个人 / conocí a alguien anoche aquí | 我昨晚见了一个人 / conocí a alguien anoche |
| phrase.update | S0233L01U04 | 我昨晚见了一个好人 / conocí a alguien bueno anoche aquí | 我昨晚见了一个好人 / conocí a alguien bueno anoche |
| phrase.update | S0233L02U02 | 那是你哥哥吗? / ¿es tu hermano aquí? | 那是你哥哥吗? / ¿es tu hermano? |
| phrase.update | S0233L02U04 | 你哥哥在那里吗? / ¿tu hermano está aquí? | 你哥哥在这里吗? / ¿tu hermano está aquí? |
| phrase.update | S0234L01U02 | 我以为他想告诉你那个 / pensé que quería decirte eso aquí | 我以为他想告诉你那个 / pensé que quería decirte eso |
| phrase.update | S0234L01U04 | 我不知道他想告诉你什么 / no sabemos lo que quería decirte aquí | 我不知道他想告诉你什么 / no sabemos lo que quería decirte |
| phrase.update | S0234L01U05 | 他以前想告诉你那个 / quería decirte eso antes aquí | 他以前想告诉你那个 / quería decirte eso antes |
| phrase.update | S0235L01U02 | 我以为她会试着帮忙 / pensé que iba a intentar ayudar aquí | 我以为她会试着帮忙 / pensé que iba a intentar ayudar |
| phrase.update | S0235L01U03 | 她说她会试着来 / dijo que iba a intentar venir aquí | 她说她会试着来 / dijo que iba a intentar venir |
| phrase.update | S0236L01U01 | 他想让我告诉你那个 / quería que te dijera eso aquí | 他想让我告诉你那个 / quería que te dijera eso |
| phrase.update | S0236L01U02 | 我以为他想让我告诉你 / pensé que quería que te dijera aquí | 我以为他想让我告诉你 / pensé que quería que te dijera |
| phrase.update | S0236L01U04 | 他想让我告诉你那个答案 / quería que te dijera la respuesta aquí | 他想让我告诉你那个答案 / quería que te dijera la respuesta |
| phrase.update | S0236L02U03 | 我们想周末以前完成 / queremos terminar antes del fin de semana aquí | 我们想周末以前完成 / queremos terminar antes del fin de semana |
| phrase.update | S0238L01U03 | 妈妈喜欢那里 / a mi madre le gusta aquí | 妈妈喜欢这里 / a mi madre le gusta aquí |
| phrase.update | S0238L01U05 | 妈妈喜欢说话 / a mi madre le gusta hablar aquí | 妈妈喜欢说话 / a mi madre le gusta hablar |
| phrase.update | S0239L01U03 | 爸爸不喜欢那里 / a mi padre no le gusta aquí | 爸爸不喜欢这里 / a mi padre no le gusta aquí |
| phrase.update | S0239L01U05 | 爸爸不喜欢那个问题 / a mi padre no le gusta el problema aquí | 爸爸不喜欢那个问题 / a mi padre no le gusta el problema |
| phrase.update | S0240L01B03 | 我不想给他那个 / no quiero dárselo aquí | 我不想给他那个 / no quiero dárselo |
| phrase.update | S0240L01U03 | 你想给他吗 / ¿quieres dárselo aquí? | 你想给他吗 / ¿quieres dárselo? |
| phrase.update | S0241L01U03 | 你想给她更多吗 / ¿quieres darle más aquí? | 你想给她更多吗 / ¿quieres darle más? |
| phrase.update | S0241L01U04 | 我想给她那个答案 / quiero darle la respuesta aquí | 我想给她那个答案 / quiero darle la respuesta |
| phrase.update | S0241L01U05 | 我们想给她帮忙 / quiero darle ayuda aquí | 我们想给她帮忙 / quiero darle ayuda |
| phrase.update | S0242L01U01 | 我想吃那个 / quiero comer eso aquí | 我想吃那个 / quiero comer eso |
| phrase.update | S0242L01U03 | 你想吃什么? / ¿qué quieres comer aquí? | 你想吃什么? / ¿qué quieres comer? |
| phrase.update | S0242L01U04 | 我们需要吃那个 / necesitamos comer eso aquí | 我们需要吃那个 / necesitamos comer eso |
| phrase.update | S0242L02U04 | 我会要帮忙 / voy a pedir ayuda aquí | 我会要帮忙 / voy a pedir ayuda |
| phrase.update | S0243L01U03 | 你已经学了那个吗 / ¿has aprendido eso aquí? | 你已经学了那个吗 / ¿has aprendido eso? |
| phrase.update | S0243L01U05 | 我以前已经学了那个 / ya he aprendido eso antes aquí | 我以前已经学了那个 / ya he aprendido eso antes |
| phrase.update | S0244L01U01 | 我很高兴做了这么多 / estoy contento con cuánto he hecho aquí | 我很高兴做了这么多 / estoy contento con cuánto he hecho |
| phrase.update | S0244L01U04 | 我已经做了这么多了 / ya he hecho mucho aquí | 我已经做了这么多了 / ya he hecho mucho |
| phrase.update | S0244L01U05 | 我做了这么多在短时间内 / he hecho en poco tiempo aquí | 我做了这么多在短时间内 / he hecho mucho en poco tiempo |
| phrase.update | S0245L01U01 | 我想让她帮你 / quería que te ayudara aquí | 我想让她帮你 / quería que te ayudara |
| phrase.update | S0245L01U02 | 我以为我想让她帮你 / pensé que quería que te ayudara aquí | 我以为我想让她帮你 / pensé que quería que te ayudara |
| phrase.update | S0245L01U04 | 我想让她帮你做那个 / quería que te ayudara con eso antes aquí | 我想让她帮你做那个 / quería que te ayudara con eso antes |
| phrase.update | S0245L02U01 | 但是她太忙了 / pero estaba demasiado ocupada aquí | 但是她太忙了 / pero estaba demasiado ocupada |
| phrase.update | S0245L02U02 | 我以为她太忙了 / pensé que estaba demasiado ocupada aquí | 我以为她太忙了 / pensé que estaba demasiado ocupada |
| phrase.update | S0245L02U04 | 她以前太忙了 / estaba demasiado ocupada antes aquí | 她以前太忙了 / estaba demasiado ocupada antes |
| phrase.update | S0245L02U05 | 她太忙了帮我 / estaba demasiado ocupada para ayudarme aquí | 她太忙了帮我 / estaba demasiado ocupada para ayudarme |
| phrase.update | S0246L01U02 | 我以为那本书挺好的 / pensé que era bastante bueno aquí | 我以为那本书挺好的 / pensé que era bastante bueno |
| phrase.update | S0247L01U01 | 我觉得那部电影很差 / pensé que la película era una basura total aquí | 我觉得那部电影很差 / pensé que la película era una basura total |
| phrase.update | S0247L01U02 | 我以为那部电影很差 / pensé que la película era una basura total antes aquí | 我以为那部电影很差 / pensé que la película era una basura total antes |
| phrase.update | S0247L01U03 | 那部电影很差 / la película era una basura total aquí | 那部电影很差 / la película era una basura total |
| phrase.update | S0247L02U01 | 我想把钱要回来 / quiero que me devuelvan el dinero aquí | 我想把钱要回来 / quiero que me devuelvan el dinero |
| phrase.update | S0247L02U04 | 我想把那个要回来 / quiero que me devuelvan eso aquí | 我想把那个要回来 / quiero que me devuelvan eso |
| phrase.update | S0248L01U01 | 我想让你帮我 / quiero que me ayudes aquí | 我想让你帮我 / quiero que me ayudes |
| phrase.update | S0249L01U01 | 你能在我回答以前告诉我吗? / ¿puedes decirme algo más antes de que responda aquí? | 你能在我回答以前告诉我吗? / ¿puedes decirme algo más antes de que responda? |
| phrase.update | S0249L01U03 | 我回答以前你能帮我吗？ / ¿puedes ayudarme antes de que responda aquí? | 我回答以前你能帮我吗？ / ¿puedes ayudarme antes de que responda? |
| phrase.update | S0249L01U04 | 在我回答以前我想知道那个 / antes de que responda quiero saber eso aquí | 在我回答以前我想知道那个 / antes de que responda quiero saber eso |
| phrase.update | S0249L01U05 | 我回答以前我需要更多时间 / antes de que responda necesito más tiempo aquí | 我回答以前我需要更多时间 / antes de que responda necesito más tiempo |
| phrase.update | S0250L01U01 | 我不想我们完成以前知道 / no quiero enterarme hasta después de que terminemos aquí | 我不想我们完成以前知道 / no quiero enterarme hasta después de que terminemos |
| phrase.update | S0252L01U01 | 你什么时候准备好开始？ / ¿cuándo estarás listo para empezar aquí? | 你什么时候准备好开始？ / ¿cuándo estarás listo para empezar? |
| phrase.update | S0252L01U03 | 你什么时候准备好那个? / ¿cuándo estarás listo para hacer eso aquí? | 你什么时候准备好那个? / ¿cuándo estarás listo para hacer eso? |
| phrase.update | S0252L01U04 | 你什么时候准备好帮我？ / ¿cuándo estarás listo para ayudarme aquí? | 你什么时候准备好帮我？ / ¿cuándo estarás listo para ayudarme? |
| phrase.update | S0253L01U01 | 我几分钟以后应该准备好 / debería estar listo en unos minutos aquí | 我几分钟以后应该准备好 / debería estar listo en unos minutos |
| phrase.update | S0254L01U01 | 我从今天早上就准备好了 / he estado listo desde esta mañana aquí | 我从今天早上就准备好了 / he estado listo desde esta mañana |
| phrase.update | S0254L01U04 | 我从早上准备好了那个 / he estado listo para hacer eso aquí | 我从早上准备好了那个 / he estado listo para hacer eso |
| phrase.update | S0256L01U01 | 我觉得我不到一个小时就准备好 / creo que estaré listo en menos de una hora aquí | 我觉得我不到一个小时就准备好 / creo que estaré listo en menos de una hora |
| phrase.update | S0256L01U04 | 我不到一个小时准备好那个 / creo que estaré listo para hacer eso aquí | 我不到一个小时准备好那个 / creo que estaré listo para hacer eso |
| phrase.update | S0257L01U01 | 我喜欢那个蓝色的东西 / me gusta esa cosa azul aquí | 我喜欢那个蓝色的东西 / me gusta esa cosa azul |
| phrase.update | S0258L01U01 | 那边那个蓝色的东西是什么 / ¿qué es esa cosa azul de ahí aquí? | 那边那个蓝色的东西是什么 / ¿qué es esa cosa azul de ahí? |
| phrase.update | S0260L01U01 | 我一点都不知道那个 / no tengo la más mínima idea de eso aquí | 我一点都不知道那个 / no tengo la más mínima idea de eso |
| phrase.update | S0260L01U03 | 你一点都不知道吗 / ¿no tienes la más mínima idea aquí? | 你一点都不知道吗 / ¿no tienes la más mínima idea? |
| phrase.update | S0260L01U04 | 我一点都不知道怎么做那个 / no tengo la más mínima idea de cómo hacer eso aquí | 我一点都不知道怎么做那个 / no tengo la más mínima idea de cómo hacer eso |
| phrase.update | S0260L01U05 | 我以前一点都不知道 / no tengo la más mínima idea de eso antes aquí | 我以前一点都不知道 / no tengo la más mínima idea de eso antes |
| phrase.update | S0261L01U02 | 我以为它可能是件重要的事 / pensé que podría ser algo importante aquí | 我以为它可能是件重要的事 / pensé que podría ser algo importante |
| phrase.update | S0262L01U01 | 你昨天在跟那个男人说话吗 / estabas hablando con ese hombre ayer aquí | 你昨天在跟那个男人说话吗 / ¿estabas hablando con ese hombre ayer? |
| phrase.update | S0262L01U02 | 我以为你昨天在说话 / pensé que estabas hablando ayer aquí | 我以为你昨天在说话 / pensé que estabas hablando ayer |
| phrase.update | S0262L01U05 | 你昨天在跟我说话吗 / estabas hablando conmigo ayer aquí | 你昨天在跟我说话吗 / ¿estabas hablando conmigo ayer? |
| phrase.update | S0262L02U01 | 你昨天在跟哪个男人说话？ / ¿quién era ese hombre con quien estabas hablando ayer aquí? | 你昨天在跟哪个男人说话？ / ¿quién era ese hombre con quien estabas hablando ayer? |
| phrase.update | S0263L01U01 | 我不知道你指的是谁 / no sé a quién te refieres aquí | 我不知道你指的是谁 / no sé a quién te refieres |
| phrase.update | S0264L01U01 | 我认识一个老人 / conozco a un hombre viejo aquí | 我认识一个老人 / conozco a un hombre viejo |
| phrase.update | S0265L01U01 | 我认识一个朋友 / conozco a un amigo aquí | 我认识一个朋友 / conozco a un amigo |
| phrase.update | S0265L01U02 | 我以为那是我的朋友 / pensé que ese era un amigo bastante bueno aquí | 我以为那是我的朋友 / pensé que ese era un amigo bastante bueno |
| phrase.update | S0265L01U03 | 那个朋友很好 / ese amigo era bastante bueno aquí | 那个朋友很好 / ese amigo era bastante bueno |
| phrase.update | S0266L01U01 | 他是我父亲的老朋友 / era un viejo amigo de mi padre aquí | 他是我父亲的老朋友 / era un viejo amigo de mi padre |
| phrase.update | S0266L01U02 | 我以为他是我父亲的老朋友 / pensé que era un viejo amigo de mi padre aquí | 我以为他是我父亲的老朋友 / pensé que era un viejo amigo de mi padre |
| phrase.update | S0266L01U04 | 他以前是我父亲的老朋友 / era un viejo amigo de mi padre desde antes aquí | 他以前是我父亲的老朋友 / era un viejo amigo de mi padre desde antes |
| phrase.update | S0266L01U05 | 我父亲的老朋友很好 / ese viejo amigo de mi padre era bastante bueno aquí | 我父亲的老朋友很好 / ese viejo amigo de mi padre era bastante bueno |
| phrase.update | S0267L01U01 | 你有你朋友的消息吗 / ¿has sabido de tu amigo aquí? | 你有你朋友的消息吗 / ¿has sabido de tu amigo? |
| phrase.update | S0267L01U03 | 你有那个朋友的消息吗 / ¿has sabido de ese amigo antes aquí? | 你有那个朋友的消息吗 / ¿has sabido de ese amigo antes? |
| phrase.update | S0267L01U05 | 你以前有你朋友的消息吗 / ¿has sabido de tu amigo desde antes aquí? | 你以前有你朋友的消息吗 / ¿has sabido de tu amigo desde antes? |
| phrase.update | S0268L01U02 | 我以为她给我发了那个 / pensé que ella me envió eso aquí | 我以为她给我发了那个 / pensé que ella me envió eso |
| phrase.update | S0268L01U04 | 她以前给我发了那个 / ella me envió eso antes aquí | 她以前给我发了那个 / ella me envió eso antes |
| phrase.update | S0268L02U01 | 她给我发了两封邮件 / ella me envió dos correos aquí | 她给我发了两封邮件 / ella me envió dos correos |
| phrase.update | S0268L02U02 | 我以为她给我发了两封邮件 / pensé que ella me envió dos correos aquí | 我以为她给我发了两封邮件 / pensé que ella me envió dos correos |
| phrase.update | S0268L02U03 | 你给我发了两封邮件吗？ / ¿me enviaste dos correos antes aquí? | 你给我发了两封邮件吗？ / ¿me enviaste dos correos antes? |
| phrase.update | S0268L03U01 | 她上周给我发了两封邮件 / ella me envió dos correos la semana pasada aquí | 她上周给我发了两封邮件 / ella me envió dos correos la semana pasada |
| phrase.update | S0268L03U02 | 我以为她上周发了那个 / pensé que la semana pasada ella me envió eso aquí | 我以为她上周发了那个 / pensé que la semana pasada ella me envió eso |
| phrase.update | S0269L01U01 | 你为什么不想等你爸爸 / ¿por qué no quieres esperar a tu padre aquí? | 你为什么不想等你爸爸 / ¿por qué no quieres esperar a tu padre? |
| phrase.update | S0269L01U03 | 你想等你爸爸吗 / ¿quieres esperar a tu padre aquí? | 你想等你爸爸吗 / ¿quieres esperar a tu padre? |
| phrase.update | S0269L01U04 | 你以前不想等你爸爸 / antes no querías esperar a tu padre aquí | 你以前不想等你爸爸 / antes no querías esperar a tu padre |
| phrase.update | S0270L01U05 | 因为我会迟到那个 / porque voy a llegar tarde aquí | 因为我会迟到那个 / porque voy a llegar tarde |
| phrase.update | S0271L01U01 | 你愿意下个月和我们一起去吗 / ¿te gustaría venir con nosotros el próximo mes aquí? | 你愿意下个月和我们一起去吗 / ¿te gustaría venir con nosotros el próximo mes? |
| phrase.update | S0271L01U02 | 我以为你愿意和我们一起去 / pensé que te gustaría venir con nosotros aquí | 我以为你愿意和我们一起去 / pensé que te gustaría venir con nosotros |
| phrase.update | S0271L01U03 | 你愿意和我们一起去吗 / ¿te gustaría venir con nosotros aquí? | 你愿意和我们一起去吗 / ¿te gustaría venir con nosotros? |
| phrase.update | S0271L01U05 | 那个和我们一起去很好 / venir con nosotros sería bastante bueno aquí | 那个和我们一起去很好 / venir con nosotros sería bastante bueno |
| phrase.update | S0272L01U03 | 你觉得那个听起来怎么样？ / ¿cómo te suena eso aquí? | 你觉得那个听起来怎么样？ / ¿cómo te suena eso? |
| phrase.update | S0272L01U05 | 那个以前听起来很好 / eso suena como una buena idea desde antes aquí | 那个以前听起来很好 / eso suena como una buena idea desde antes |
| phrase.update | S0272L02U01 | 好啊听起来很棒 / sí eso suena como una gran idea aquí | 好啊听起来很棒 / sí eso suena como una gran idea |
| phrase.update | S0272L02U02 | 我以为那是个很棒的主意 / pensé que era una gran idea aquí | 我以为那是个很棒的主意 / pensé que era una gran idea |
| phrase.update | S0272L02U03 | 那是个很棒的主意 / eso era una gran idea aquí | 那是个很棒的主意 / eso era una gran idea |
| phrase.update | S0272L02U04 | 你觉得那是个很棒的主意吗？ / ¿crees que era una gran idea aquí? | 你觉得那是个很棒的主意吗？ / ¿crees que era una gran idea? |
| phrase.update | S0273L01U03 | 很遗憾我没有时间 / desafortunadamente no tengo tiempo para eso aquí | 很遗憾我没有时间 / desafortunadamente no tengo tiempo para eso |
| phrase.update | S0273L01U04 | 很遗憾那个以前不行 / desafortunadamente eso no era posible antes aquí | 很遗憾那个以前不行 / desafortunadamente eso no era posible antes |
| phrase.update | S0273L01U05 | 很遗憾我不能去 / desafortunadamente no puedo ir aquí | 很遗憾我不能去 / desafortunadamente no puedo ir |
| phrase.update | S0274L01U01 | 你几天后就得走吗 / tienes que irte en unos días aquí | 你几天后就得走吗 / ¿tienes que irte en unos días? |
| phrase.update | S0274L01U03 | 你几天后能帮我吗? / ¿puedes ayudarme en unos días aquí? | 你几天后能帮我吗? / ¿puedes ayudarme en unos días? |
| phrase.update | S0275L01U04 | 那个更久 / eso era más largo que antes aquí | 那个更久 / eso era más largo que antes |
| phrase.update | S0276L01U01 | 我还能在这里待一会儿 / puedo quedarme aquí un poco más aquí | 我还能在这里待一会儿 / puedo quedarme aquí un poco más |
| phrase.update | S0277L01U01 | 我下周初有个重要会议 / tengo una reunión importante temprano la próxima semana aquí | 我下周初有个重要会议 / tengo una reunión importante temprano la próxima semana |
| phrase.update | S0277L01U03 | 你有个重要会议吗 / ¿tienes una reunión importante aquí? | 你有个重要会议吗 / ¿tienes una reunión importante? |
| phrase.update | S0277L01U05 | 那个重要会议很好 / esa reunión importante era bastante buena aquí | 那个重要会议很好 / esa reunión importante era bastante buena |
| phrase.update | S0278L01U01 | 你昨晚必须把一切都完成吗 / ¿tuviste que terminar todo anoche aquí? | 你昨晚必须把一切都完成吗 / ¿tuviste que terminar todo anoche? |
| phrase.update | S0278L01U02 | 我以为你必须把一切都完成 / pensé que tuviste que terminar todo aquí | 我以为你必须把一切都完成 / pensé que tuviste que terminar todo |
| phrase.update | S0278L01U03 | 你昨晚必须完成吗 / ¿tuviste que terminar eso anoche aquí? | 你昨晚必须完成吗 / ¿tuviste que terminar eso anoche? |
| phrase.update | S0278L01U04 | 你以前必须把一切都完成 / tuviste que terminar todo antes aquí | 你以前必须把一切都完成 / tuviste que terminar todo antes |
| phrase.update | S0279L01U01 | 因为剩下的时间不多了 / porque no quedaba mucho tiempo aquí | 因为剩下的时间不多了 / porque no quedaba mucho tiempo |
| phrase.update | S0279L01U02 | 我以为时间不多了 / pensé que no quedaba mucho tiempo aquí | 我以为时间不多了 / pensé que no quedaba mucho tiempo |
| phrase.update | S0279L01U03 | 你觉得时间不多了吗？ / ¿crees que no quedaba mucho tiempo aquí? | 你觉得时间不多了吗？ / ¿crees que no quedaba mucho tiempo? |
| phrase.update | S0279L01U04 | 那时候剩下的时间不多 / no quedaba mucho tiempo antes aquí | 那时候剩下的时间不多 / no quedaba mucho tiempo antes |
| phrase.update | S0279L01U05 | 我以前觉得时间不多了 / pensé que no quedaba mucho tiempo desde antes aquí | 我以前觉得时间不多了 / pensé que no quedaba mucho tiempo desde antes |
| phrase.update | S0280L01U01 | 我只需要做最重要的工作 / solo tuve que hacer el trabajo más importante aquí | 我只需要做最重要的工作 / solo tuve que hacer el trabajo más importante |
| phrase.update | S0280L01U02 | 我以为只需要做最重要的工作 / pensé que solo tuve que hacer el trabajo más importante aquí | 我以为只需要做最重要的工作 / pensé que solo tuve que hacer el trabajo más importante |
| phrase.update | S0280L01U04 | 那个最重要的工作是什么？ / ¿cuál era el trabajo más importante aquí? | 那个最重要的工作是什么？ / ¿cuál era el trabajo más importante? |
| phrase.update | S0280L01U05 | 我以前只需要做最重要的工作 / solo tuve que hacer el trabajo más importante desde antes aquí | 我以前只需要做最重要的工作 / solo tuve que hacer el trabajo más importante desde antes |
| phrase.update | S0281L01U01 | ¿你介意我喝完那个吗? / ¿te importa si termino eso aquí? | ¿你介意我喝完那个吗? / ¿te importa si termino eso? |
| phrase.update | S0281L01U03 | 你介意我喝完吗 / ¿te importa si termino algo aquí? | 你介意我喝完吗 / ¿te importa si termino algo? |
| phrase.update | S0281L02U01 | 你介意我喝完咖啡吗 / ¿te importa si termino mi café aquí? | 你介意我喝完咖啡吗 / ¿te importa si termino mi café? |
| phrase.update | S0281L03U01 | 你介意我喝完咖啡你再开始吗 / ¿te importa si termino mi café antes de que empieces aquí? | 你介意我喝完咖啡你再开始吗 / ¿te importa si termino mi café antes de que empieces? |
| phrase.update | S0281L03U03 | 我喝完咖啡你再开始 / termino mi café antes de que empieces aquí | 我喝完咖啡你再开始 / termino mi café antes de que empieces |
| phrase.update | S0282L01U03 | 你觉得那没问题吗？ / ¿crees que eso no es un problema aquí? | 你觉得那没问题吗？ / ¿crees que eso no es un problema? |
| phrase.update | S0284L01U01 | 你认识我妹妹的朋友吗 / ¿conoces al amigo de mi hermana aquí? | 你认识我妹妹的朋友吗 / ¿conoces al amigo de mi hermana? |
| phrase.update | S0285L01U05 | 那个老朋友会说西班牙语吗? / ¿ese viejo amigo habla español aquí? | 那个老朋友会说西班牙语吗? / ¿ese viejo amigo habla español? |
| phrase.update | S0287L02U01 | 你认识多少喜欢看电视的人？ / ¿cuántas personas conoces a quienes les gusta ver la televisión aquí? | 你认识多少喜欢看电视的人？ / ¿cuántas personas conoces a quienes les gusta ver la televisión? |
| phrase.update | S0287L02U03 | 你认识喜欢看电视的人吗 / ¿conoces a quienes les gusta ver la televisión aquí? | 你认识喜欢看电视的人吗 / ¿conoces a quienes les gusta ver la televisión? |
| phrase.update | S0289L01U01 | 我想知道她今天下午会不会在那里 / me pregunto si ella va a estar esta tarde aquí | 我想知道她今天下午会不会在这里 / me pregunto si ella va a estar esta tarde aquí |
| phrase.update | S0289L01U04 | 我想知道他会不会帮我 / me pregunto si él va a ayudarme aquí | 我想知道他会不会帮我 / me pregunto si él va a ayudarme |
| phrase.update | S0290L01U01 | 我想知道他知不知道答案 / me pregunto si él sabe la respuesta aquí | 我想知道他知不知道答案 / me pregunto si él sabe la respuesta |
| phrase.update | S0291L01U01 | 我希望我很快就能说得更好 / espero poder hablar mejor pronto aquí | 我希望我很快就能说得更好 / espero poder hablar mejor pronto |
| phrase.update | S0294L01U01 | 我今晚没足够时间 / no tengo suficiente tiempo esta noche aquí | 我今晚没足够时间 / no tengo suficiente tiempo esta noche |
| phrase.update | S0294L01U04 | 我没足够时间那个 / no tengo suficiente tiempo para hacer eso aquí | 我没足够时间那个 / no tengo suficiente tiempo para hacer eso |
| phrase.update | S0294L02U01 | 我今晚没足够时间给你打电话 / no tengo suficiente tiempo para llamarte esta noche aquí | 我今晚没足够时间给你打电话 / no tengo suficiente tiempo para llamarte esta noche |
| phrase.update | S0295L01U01 | 我没说我想一天就完成 / no dije que quería terminar en un día aquí | 我没说我想一天就完成 / no dije que quería terminar en un día |
| phrase.update | S0295L01U02 | 我以为我没说那个 / pensé que no dije eso aquí | 我以为我没说那个 / pensé que no dije eso |
| phrase.update | S0296L01U01 | 我说我需要多一点时间 / dije que necesitaba un poco más de tiempo aquí | 我说我需要多一点时间 / dije que necesitaba un poco más de tiempo |
| phrase.update | S0296L01U02 | 我以为我需要多一点时间 / pensé que necesitaba un poco más de tiempo aquí | 我以为我需要多一点时间 / pensé que necesitaba un poco más de tiempo |
| phrase.update | S0296L01U03 | 你需要多一点时间吗？ / ¿necesitas un poco más de tiempo aquí? | 你需要多一点时间吗？ / ¿necesitas un poco más de tiempo? |
| phrase.update | S0296L01U04 | 我以前需要多一点时间 / necesitaba un poco más de tiempo desde antes aquí | 我以前需要多一点时间 / necesitaba un poco más de tiempo desde antes |
| phrase.update | S0299L01U01 | 他想付那个 / él quiere pagar eso aquí | 他想付那个 / él quiere pagar eso |
| phrase.update | S0299L01U03 | 你想付多少？ / ¿cuánto quieres pagar aquí? | 你想付多少？ / ¿cuánto quieres pagar? |
| phrase.update | S0299L01U04 | 他以前想付那个 / él quería pagar eso antes aquí | 他以前想付那个 / él quería pagar eso antes |
| phrase.update | S0299L01U05 | 我想付那个 / yo quiero pagar eso aquí | 我想付那个 / yo quiero pagar eso |
| phrase.update | S0299L02U01 | 他想付一半 / él quiere pagar la mitad aquí | 他想付一半 / él quiere pagar la mitad |
| phrase.update | S0299L02U03 | 你想付一半吗 / ¿quieres pagar la mitad aquí? | 你想付一半吗 / ¿quieres pagar la mitad? |
| phrase.update | S0299L02U05 | 他以前也想付一半 / él quería pagar la mitad antes aquí | 他以前也想付一半 / él quería pagar la mitad antes |
| phrase.update | S0300L01U03 | 你不想显得那个吗 / ¿no quieres parecer así aquí? | 你不想显得那个吗 / ¿no quieres parecer así? |
| phrase.update | S0300L01U04 | 她以前不想显得那个 / ella no quería parecer así antes aquí | 她以前不想显得那个 / ella no quería parecer así antes |
| phrase.update | S0300L01U05 | 我不想显得那个 / yo no quiero parecer así aquí | 我不想显得那个 / yo no quiero parecer así |
| phrase.update | S0300L02U01 | 她不想显得不友好 / ella no quiere parecer antipática aquí | 她不想显得不友好 / ella no quiere parecer antipática |
| phrase.update | S0300L02U04 | 她以前不想显得不友好 / ella no quería parecer antipática antes aquí | 她以前不想显得不友好 / ella no quería parecer antipática antes |
| phrase.update | S0300L02U05 | 我也不想显得不友好 / yo no quiero parecer antipática aquí | 我也不想显得不友好 / yo no quiero parecer antipática |
| phrase.delete | S0181L02U01 | 你有没有看到那个? / ¿has visto eso aquí? | (deleted) |
| phrase.delete | S0181L03U01 | 你看到我的东西了吗 / ¿has visto mis cosas aquí? | (deleted) |
| phrase.delete | S0196L01U03 | 我儿子很好 / mi hijo es bueno aquí | (deleted) |
| phrase.delete | S0202L01U01 | 你会怎么做? / ¿qué harías aquí? | (deleted) |
| phrase.delete | S0202L02U02 | 如果我请你那个 / si te pidiera eso aquí | (deleted) |
| phrase.delete | S0211L02B03 | 他们想请人帮忙 / querían pedir ayuda aquí | (deleted) |
| phrase.delete | S0212L01U01 | 我们不知道那个 / no sabemos eso aquí | (deleted) |
| phrase.delete | S0216L01U01 | 我喝了那个 / tomé eso aquí | (deleted) |
| phrase.delete | S0217L01U03 | 我昨晚没有做什么 / no hice mucho anoche aquí | (deleted) |
| phrase.delete | S0218L02B03 | 放松一会儿很好 / fue agradable relajarse un rato aquí | (deleted) |
| phrase.delete | S0243L01B03 | 我已经学了很多了 / ya he aprendido mucho aquí | (deleted) |
| phrase.delete | S0245L02U03 | 她太忙了做那个 / estaba demasiado ocupada para hacer eso aquí | (deleted) |
| phrase.delete | S0246L01U03 | 你觉得挺好的吗 / ¿pensé que era bastante bueno antes aquí? | (deleted) |
| phrase.delete | S0261L01U01 | 我觉得它可能是件重要的事 / creo que podría ser algo importante aquí | (deleted) |
| phrase.delete | S0268L01U01 | 她给我发了两封 / ella me envió dos aquí | (deleted) |
| phrase.delete | S0272L01U01 | 那个听起来很好 / eso suena como una buena idea aquí | (deleted) |
| phrase.delete | S0287L01U03 | 你认识多少人? / ¿cuántas personas conoces aquí? | (deleted) |
| phrase.delete | S0298L01U01 | 我没什么好说的了 / no me queda nada que decir aquí | (deleted) |
| phrase.delete | S0300L01U01 | 她不想显得那个 / ella no quiere parecer así aquí | (deleted) |
| lego.update | S0051L03 | 西班牙语 / amigo | 朋友 / amigo |
| lego.update | S0122L02 | 主意 / buena | 好 / buena |
