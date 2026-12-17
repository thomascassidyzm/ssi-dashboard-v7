# Japanese call E: thinning and refilling the over-heavy rows (cs #960, Kai's yes on 16 Dec)

**This is the plan, published before any write.** Everything is checked against the live course as of 17 Dec 2026.

## 1. Cause: why the rows are over-heavy
The 601 template rows in seeds 301–668 ("…かもしれない", "…か気になる", "…かどうか分からない", "…か聞いてみる", "…と思う", "…って言ってた", "he mentioned …") come from the **phrase-v4 door brief**. The brief is live today in `services/course-builder/lib/phrase-generation-v4.cjs` (`buildV4Section`, lines 51–54). For each new LEGO it tells the model:
> "use as many DIFFERENT frames as the basket allows; give no two USE phrases the same frame while an unused frame still fits."

By seed 300+ most of the frames the course offers are carried by a few short taught tails (かもしれない, か気になる, かどうか分からない, か聞いてみる, と思う, って言ってた). To score a new frame, the model staples one of those tails onto the bare LEGO, so every basket gets the same five or six rows. The #247/#248 rebuild (`tools/course-optimization/jpn-kor-rebuild-247.cjs`, gen mode) called this door once per LEGO. It also kept baskets that failed **only** the door's frame-diversity floors (`floorsOnly`). Those floors push in the same direction. Its padding check (`padReasons`) catches tails the English does not say. It does **not** catch a tail the English does say ("I wonder if X"), so these rows passed.
**The door still produces these rows.** This pass repairs the content only. It does not change the brief: that is generator behaviour and a methodology question for Kai/Tom. For the 15-row June remainder, see the #300 plan.

## 2. The plan (starting from #300's draft, branch cs/300, re-checked against live today)
| | Rows |
|---|---|
| Template rows deleted (live row matches the plan, not hand-edited) | **585** |
| Delete held (S0642L01: the LEGO changed live to "how is it, madam?") | 1 |
| Template rows kept (judged natural) | 15 |
| New rows added | **426** |
| New rows dropped: basket would go past 10 | 68 |
| New rows dropped: duplicate of a row already in the basket | 5 |
| New rows held (live ZUT clash, ZUT clash between new rows, LEGO not contained, dangling particle, or my own hand read) | 33 |
| Baskets touched | 348 |
| Basket rows before → after | 3,758 → 3,617 |
| Baskets ending under 10 | 15 (9 rows: 12; 8 rows: 2), all caused by holds |

Pre-check rules (`precheck.py`; rows held by hand are in `hand-holds.tsv`):
- **Delete:** the row exists live with the same known and target texts, and is not hand-edited.
- **Add:** the LEGO's live text equals the plan's LEGO, and the target contains the LEGO target. The row is not a duplicate in its basket. The known side does not already map to a different target anywhere in the course or among the new rows (ZUT). The target tiles from taught chunks. The basket is capped at 10.
- Any mismatch is held, never forced. Holds are listed in full below.

## 3. Audio price (new rows only; deleted rows' clips are left in place and nothing is removed)
426 rows × 3 slots = **1,278 clips at most**. They render through `POST :3470/api/audio/render` with the course's existing cast, the same route and voices as call F: Cartesia known `d293d509…`, target1 `cb21b4af…` and target2 `33658a29…`.
- Cartesia English (known): **10,419 characters**
- Cartesia Japanese (target1 + target2): 3,499 × 2 = **6,998 characters**
- **Ceiling: 17,417 Cartesia characters** (1.7% of Kai's daily 1,000,000). Clips already in the library cost nothing.
- **Voice decision held for Kai:** if the route answers EXISTS_IN_LANGUAGE (the text is already recorded in another voice and needs a re-record grant), that clip is not forced. Its row is **not inserted** and is listed for Kai in January.

## 4. Order (make before break, thin beats silent)
1. Delete batches of 25 rows through the admin edit door, signed `kai-jpn-e`. Each op carries the expected texts. Load gate green, at least 2 s between batches.
2. Render the clips for each new row, one call each, with no retries. Any 402, cap or NOT_IN_CHAIN refusal stops all audio.
3. Insert only fully voiced rows (phrase.insert + 3× audio.link), in batches of 25.
No clip is deleted, no learner data is touched, and no tests are run.

## Holds (34)
- S0407L01 add: a good idea = 良いアイデア — ZUT: course already says 'a good idea' = いいアイデア
- S0408L04 add: the most important = 一番大事 — ZUT: course already says 'the most important' = 一番大事だと思う
- S0412L03 add: I don't know the reason = わけが分からない — ZUT between new rows: その理由を知らない / わけが分からない / 理由を知らない
- S0413L01 add: the edge of the table = テーブルの端に — target ends on a bare particle
- S0436L01 add: at least = 最低でも — hand read: same prompt as the LEGO, different target (ZUT)
- S0444L02 add: I thought so = そう思った — ZUT: course already says 'I thought so' = そうだと思った。
- S0447L01 add: after the meal = 食事のあと — target ends on a bare particle
- S0450L01 add: they went home by train = 電車で帰った — hand read: "they" not in target (ZUT with "I went home by train")
- S0455L03 add: I don't know what wasn't ok = 何がいけなかったか知らない — hand read: awkward
- S0455L03 add: they said what wasn't ok = 何がいけなかったか彼らが言った — hand read: awkward word order
- S0457L02 add: a new field = 新しい分野 — ZUT: course already says 'a new field' = 新しいフィールド
- S0457L02 add: the same field = 同じ分野 — ZUT: course already says 'the same field' = 同じフィールド
- S0464L02 add: they forgot the reason = 理由を忘れられた — hand read: 忘れられた is passive/potential, not "they forgot"
- S0464L02 add: they forgot the train time = 電車の時間を忘れられた — hand read: 忘れられた is passive/potential, not "they forgot"
- S0472L01 add: part of the facts = 事実の一部 — ZUT: course already says 'part of the facts' = 事実の一部があると言ってた
- S0472L03 add: I don't know the reason = その理由を知らない — ZUT between new rows: その理由を知らない / わけが分からない / 理由を知らない
- S0473L01 add: I don't need a part = 一部いらない — hand read: unnatural
- S0473L01 add: I didn't think I'd not need it = いらないとは思わなかった — hand read: unnatural English
- S0475L02 add: I don't know the reason = 理由を知らない — ZUT between new rows: その理由を知らない / わけが分からない / 理由を知らない
- S0477L01 add: the holiday was easy = 休みは簡単だった — hand read: unnatural
- S0486L01 add: you're very kind = 君はとても優しい — ZUT: course already says "you're very kind" = あなたは親切だ
- S0491L03 add: they try to come to someone's aid = 彼らは助けようとする — hand read: untaught known-side gloss
- S0492L04 add: not interesting = 面白くない — LEGO target not contained
- S0498L01 add: they're standing near the entrance = 彼らは入り口の近くに立ってる — ZUT: course already says "they're standing near the entrance" = 彼ら入り口の近くに立ってる
- S0505L01 add: next time I won't be left behind = 次は置いていかれない — ZUT: course already says "next time I won't be left behind" = 次に置いていかれない
- S0520L02 add: what happened? = 何が起きた？ — ZUT: course already says 'what happened?' = 何があった？
- S0524L01 add: three (things) = 三つ — hand read: parentheses on the known side
- S0530L01 add: I'll count the people = 人たちを数える — hand read: 人たちを数える unnatural
- S0573L03 add: I want to make the holidays special with my family = 家族と休みを特別にしたい — LEGO target not contained
- S0628L01 add: tea, do you like it? or coffee? = お茶、好き？コーヒー？ — hand read: unnatural
- S0628L01 add: my mother's friend likes tea = 母の友だちはお茶、好き — hand read: comma frame misused
- S0629L01 add: tea with milk = お茶はミルク入りで — hand read: お茶はミルク入りで does not mean "tea with milk"
- S0642L01 delete: was told how is it = いかがですかって言われてた — LEGO drift: live how is it, madam? = いかがですか
- S0642L01 add: would you like some tea? = お茶はいかがですか — LEGO drift: live how is it, madam? = いかがですか
