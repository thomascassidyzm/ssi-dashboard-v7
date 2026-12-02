# ita_for_jpn Q14 (cs #947): untaught-word rows + 2 mismatches — APPLIED

Kai Y 2 Dec 13:04Z (audit d/db923b9c Q14). Edit event a108e6f2 (undo kept on Popty: 2026-12-02T13-34-58-051Z-a108e6f2…json). 14 new clips, 408 chars via /api/audio/render. Listening page (UNHEARD): https://watson.saysomethingin.app/k/YfmCi0fw72TeMJjHg17sIf/d/eb4005ff

| row | action | before | after | chars |
|---|---|---|---|---|
| S0200L01B02 → S0200L02U06 | moved to S0200L02 (vogliono) | 彼らは来たいと言っています。 / Dicono che vogliono venire | 彼らは来たいと言っています。 / Dicono che vogliono venire | 0 |
| S0200L01U01 → S0200L02U07 | moved to S0200L02 (vogliono) | 彼らは全部終わらせたいと言っています。 / Dicono che vogliono fare tutto | 彼らは全部終わらせたいと言っています。 / Dicono che vogliono fare tutto | 0 |
| S0200L01U03 → S0200L02U08 | moved to S0200L02 (vogliono) + Japanese fixed | 彼らは明日来ると言っています。 / Dicono che vogliono venire domani | 彼らは明日来たいと言っています。 / Dicono che vogliono venire domani | 16 |
| S0200L01U04 → S0200L02U09 | moved to S0200L02 (vogliono) | 彼らは一緒に働きたいと言っています。 / Dicono che vogliono lavorare insieme | 彼らは一緒に働きたいと言っています。 / Dicono che vogliono lavorare insieme | 0 |
| S0200L01U05 → S0200L02U10 | moved to S0200L02 (vogliono) | 彼らはイタリア語を学びたいと言っています。 / Dicono che vogliono imparare italiano | 彼らはイタリア語を学びたいと言っています。 / Dicono che vogliono imparare italiano | 0 |
| S0047L01U03 | reworded (both sides) | うまく学んでいると思います。 / penso che stia imparando bene | あなたはイタリア語を学ばなければならないと思います。 / penso che tu debba imparare l'italiano | 102 |
| S0047L01U04 | reworded (both sides) | 昨夜より良く感じていると思います。 / penso che mi senta meglio di ieri sera | あなたは昨夜より上手に話していると思います。 / penso che tu parli meglio di ieri sera | 98 |
| S0047L01U05 | reworded (both sides) | 話を中断したくないと思います。 / non penso che voglia interrompere la storia | あなたが話を中断しなければならないとは思いません。 / non penso che tu debba interrompere la storia | 115 |
| S0128L01B01 | Japanese fixed | 知っていた人 / conoscevo qualcuno | 誰かを知っていた / conoscevo qualcuno | 8 |
| S0032L01U04 | Japanese fixed | イタリア語をもっと上手に話す方法を見せてほしいです。 / volevi mostrarmi come parlare italiano meglio? | イタリア語をもっと上手に話す方法を見せたかったですか？ / volevi mostrarmi come parlare italiano meglio? | 27 |
| S0182L03B04 | Italian fixed | どこかに行くつもりですか / cosa vai a fare da qualche parte? | どこかに行くつもりですか / vai da qualche parte? | 42 |
| S0128L01B02 | no change — qualcuno already taught (component of S0005L03, K29) | あなたのような人を知っていた / conoscevo qualcuno come te | unchanged | 0 |
| S0128L01U01 | no change — qualcuno already taught (component of S0005L03, K29) | イタリア語を学びたい人を知っていた / conoscevo qualcuno che voleva imparare l'italiano | unchanged | 0 |
| S0128L01U02 | no change — qualcuno already taught (component of S0005L03, K29) | そんな人を知っていたかどうかわからない / non so se conoscevo qualcuno così | unchanged | 0 |

Read back live 2026-12-02T13:35:03.806Z: 11 changed rows served, 0 silent slots, 0 wrong.

Notes: S0200L01 (dicono) now has 2 rows left (B01, B03) — a thin basket after the moves. Why S0182L03B04's Italian changed and not the Japanese: 'cosa vai a fare da qualche parte?' is not natural Italian; the Japanese 'どこかに行くつもりですか' is fine. Why S0032L01U04's Japanese changed: the Italian follows the seed (volevi mostrarmi …?), the Japanese said 'I want you to show me'.
