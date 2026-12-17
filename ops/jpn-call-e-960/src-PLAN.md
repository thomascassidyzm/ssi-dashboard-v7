# jpn_for_eng call E: thin the template rows and refill to 10 (plan, not applied)

Job #288 → #300 for Kai, 16 Dec 2026. **Nothing has been written and nothing has been rendered.** The applied version waits for Kai's yes.

## What the plan does
For seeds 301–668, 601 "template" practice rows came from the phrase-v4 rebuild (jobs 247/248, plus 115 from June). They use stock frames: かもしれない, か気になる, かどうか分からない, か聞いてみる, と思う, って言ってた. Every template row is **deleted** unless it is clearly good and natural (marked keep). Each basket is then **refilled to 10 rows**, the median new-LEGO basket in seeds 1–300 (mean 10.2, n 503). New rows are varied, natural lines built from whole taught chunks, with no fixed frames. Third-person wants use たがってる and never bare たい. ZUT holds: one English known, one Japanese target.

## Counts per band

| Band | Template rows | Kept | Deleted | Added | Basket rows before → after |
|---|---|---|---|---|---|
| 301–400 | 150 | 0 | 150 | 71 | 1016 → 937 |
| 401–500 | 262 | 5 | 257 | 243 | 1359 → 1345 |
| 501–600 | 148 | 10 | 138 | 201 | 1039 → 1102 |
| 601–668 | 41 | 0 | 41 | 17 | 344 → 320 |
| **All** | **601** | **15** | **586** | **532** | 3758 → 3704 |

The row-by-row CSV has band, seed, LEGO, row id, action, old known and target, new known and target, and a K57 flag. Every basket in these bands ends at **10 or more** rows. A basket can drop under 10 after the deletes only where it already had more than 10 non-template rows; no basket ends under 10.

## Re-record cost (count only, nothing priced or rendered)
Only the 532 new rows need audio. Kept rows keep their clips, and deleted rows need none.
- **Cartesia, English known:** 13,381 characters
- **Cartesia, Japanese target ×2 voices:** 4,513 × 2 = 9,026 characters
- **Total: 22,407 Cartesia characters**, about 2% of Kai's daily 1,000,000.

## Checks
- **Tiling** (`tile.py`, whole taught chunks at or before the LEGO): 426 OK, 107 SPLIT, 1 NO.
  - Every SPLIT row uses a one-character word that is itself a taught LEGO, such as 端, 数, 左, 馬, 緑, 昔, 店, 次, 君, 目, 上, 嫌, 番, 運 or 母. tile.py marks any one-character piece as SPLIT. The live hand-made rows in those baskets show SPLIT in the same way.
  - The one NO is the logged familiar pattern below.
- **Familiar target pattern (K57):** 1 row, S0334L01 "I don't want to sell the kitten = 子猫を売りたくない" (売る taught at S0326, plus たくない).
- **Third-person want:** たがってる is only taught as 知りたがってる at these seeds. So a third person's want is either 知りたがってる or reported speech (〜って言ってた). The new rows have no bare たい for he/she/they.
- **Open items from link 1, now done:** S0332L01 +1, S0351L01 +1, S0347L04 trimmed to 2.

## Things to decide or watch when applying
- **Overfill:** the 501–600 drafter counted from what the dump showed, not from the live basket. So some baskets end above 10; for example S0508L03 goes from 10 to 12. This is harmless, but the apply step could drop the extras.
- **Second draft for 450–500:** an automatic re-run (#308·AY) drafted 450–500 a second time. The plan uses the first draft (#306·AY); the second stays on its own branch and is not used.

## Six baskets, before → after

### S0351L01 — alone = 一人

**Before (10)**

- ~~might be alone = 一人かもしれない~~ (delete)
- works alone = 一人で働いてる
- might be alone tomorrow = 明日一人かもしれない
- ~~I'll ask if she's alone = 一人か聞いてみる~~ (delete)
- ~~I'm not sure if she's alone = 一人かどうか分からない~~ (delete)
- ~~I thought you were alone = 一人だと思った~~ (delete)
- my mother might be alone tomorrow = 母、明日一人かもしれない
- I wonder if my father is alone = 父、一人か気になる
- my daughter works alone = 娘、一人で働いてる
- I'll ask if my son is alone tomorrow = 息子、明日一人か聞いてみる

**After (10)**

- works alone = 一人で働いてる
- might be alone tomorrow = 明日一人かもしれない
- my mother might be alone tomorrow = 母、明日一人かもしれない
- I wonder if my father is alone = 父、一人か気になる
- my daughter works alone = 娘、一人で働いてる
- I'll ask if my son is alone tomorrow = 息子、明日一人か聞いてみる
- **new:** I want to live alone = 一人で住みたい
- **new:** I can do it alone = 一人でできる
- **new:** I can't open it alone = 一人で開けられない
- **new:** I don't want to live alone = 一人で住みたくない

### S0413L01 — edge = 端

**Before (10)**

- it might be this edge = この端かもしれない
- the person who is at the edge = 端にいる人
- I thought it was the same edge = 同じ端だと思った
- ~~I'm not sure if it's the edge = 端かどうか分からない~~ (delete)
- I didn't think it was this edge = この端とは思わなかった
- I know the young man who's standing near the edge = 端の近くに立ってる若い男性を知ってる
- I want to put it near the same edge = 同じ端の近くに置きたい
- ~~I heard that it was the edge = 端って聞いた~~ (delete)
- I'll ask later if it's the edge = あとで端か聞いてみる
- I have never seen this edge = この端見たことない

**After (10)**

- it might be this edge = この端かもしれない
- the person who is at the edge = 端にいる人
- I thought it was the same edge = 同じ端だと思った
- I didn't think it was this edge = この端とは思わなかった
- I know the young man who's standing near the edge = 端の近くに立ってる若い男性を知ってる
- I want to put it near the same edge = 同じ端の近くに置きたい
- I'll ask later if it's the edge = あとで端か聞いてみる
- I have never seen this edge = この端見たことない
- **new:** the edge of the table = テーブルの端に
- **new:** she's standing at the edge = 端に立ってる

### S0451L01 — they = 彼ら

**Before (6)**

- because they want to = 彼らがしたいから
- they did it = 彼らがした
- she talked about them = 彼らのことを話してた
- are they here? = 彼らがいる？
- what they did is important = 彼らがしたのは大事だ
- ~~he mentioned them = 彼らのことを聞いた~~ (delete)

**After (10)**

- because they want to = 彼らがしたいから
- they did it = 彼らがした
- she talked about them = 彼らのことを話してた
- are they here? = 彼らがいる？
- what they did is important = 彼らがしたのは大事だ
- **new:** with them = 彼らと
- **new:** they came = 彼らが来た
- **new:** I heard they're coming = 彼らが来るって聞いた
- **new:** they went home = 彼らが帰った
- **new:** I talked with them last night = 昨夜彼らと話した

### S0504L02 — on top = 上

**Before (7)**

- because it's on top = 上にあるから
- ~~about above = 上のことを話した~~ (delete)
- it's on top = 上にある
- ~~she asked about above = 上のことを聞いた~~ (delete)
- on top of the grass = 草の上にある
- ~~he mentioned on top = 上のことを話してた~~ (delete)
- on top of the wall = 壁の上にある

**After (10)**

- because it's on top = 上にあるから
- it's on top = 上にある
- on top of the grass = 草の上にある
- on top of the wall = 壁の上にある
- **new:** on top of the wall = 壁の上
- **new:** on the table = テーブルの上
- **new:** above the shop = 店の上
- **new:** the keys are on the table = 鍵はテーブルの上にある
- **new:** I'm sitting on the grass = 草の上に座ってる
- **new:** I put the keys on top of the book = 鍵は本の上に置いた

### S0508L03 — no point = 意味がない

**Before (10)**

- no point = 意味がない
- ~~because there's no point = 意味がないから~~ (delete)
- because worrying has no point = 心配をしても意味がないから
- meaning = 意味
- doesn't exist = がない
- there's no point worrying about how you're going to pay = 支払いの心配をしても意味がない
- ~~she said there's no point = 意味がないと言ってた~~ (delete)
- is there any point? = 意味がない？
- ~~he mentioned there's no point = 意味がないと話してた~~ (delete)
- worrying has no point = 心配しても意味がないと思う

**After (12)**

- no point = 意味がない
- because worrying has no point = 心配をしても意味がないから
- meaning = 意味
- doesn't exist = がない
- there's no point worrying about how you're going to pay = 支払いの心配をしても意味がない
- is there any point? = 意味がない？
- worrying has no point = 心配しても意味がないと思う
- **new:** there's no point thinking about it on my own = 一人で考えても意味がない
- **new:** there's no point talking now = 今話しても意味がない
- **new:** there's no point practising on my own = 一人で練習しても意味がない
- **new:** there's no point looking = 探しても意味がない
- **new:** whatever you say, there's no point = 何を言っても意味がない

### S0603L01 — that time = その時

**Before (6)**

- ~~that time = その時から~~ (delete)
- that time we didn't know = その時知らなかったと言ってた
- that time it was fine = その時は大丈夫だったと言ってた
- that time everyone was tired = その時みんな疲れてたと言ってた
- she said that time was hard = その時はつらかったと言ってた
- that time she was here = その時はここにいたと思う

**After (10)**

- that time we didn't know = その時知らなかったと言ってた
- that time it was fine = その時は大丈夫だったと言ってた
- that time everyone was tired = その時みんな疲れてたと言ってた
- she said that time was hard = その時はつらかったと言ってた
- that time she was here = その時はここにいたと思う
- **new:** from that time = その時から
- **new:** I was a student at that time = その時は学生だった
- **new:** I didn't have money at that time = その時お金がなかった
- **new:** I was happy at that time = その時は幸せだった
- **new:** I was alone at that time = その時は一人だった

## Gaps (stated plainly)
- **Estate search was blocked:** the worker token was refused, so I could not search the estate for earlier work on these frames.
- **No native reader:** no native Japanese speaker has read the 532 new rows. They were judged for naturalness by the drafting model and checked for tiling only.
- **The checker is heuristic:** tile.py agrees with 99.6% of 8,210 live rows, but it cannot judge grammar or naturalness, and it over-flags single-kanji words.
- **Serving is unverified:** I have not checked whether seeds 301+ are actually being served to learners.
- **Out of scope here (call D):** rows that were never template rows but use the same frames, or bare 3rd-person たい. Examples in the baskets above: S0451L01 "because they want to = 彼らがしたいから", and several S0603L01 rows whose English drops the Japanese 〜と言ってた. These are left untouched.
- **Cause still open:** the current phrase-v4 door can still produce these rows. That finding went to Tom in link 1; this plan does not fix the door.
