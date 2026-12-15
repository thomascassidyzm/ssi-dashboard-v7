# Polish (pol_for_eng): is the 7 Dec fix plan still right? Re-checked 15 Dec

**Short answer: yes, all of it still holds.** Nobody has applied any of it. Since 7 Dec, no LEGO and no practice row in seeds 1-300 has been edited. What changed: seeds 301-668 now have LEGOs and practice rows. That adds new cases to some of the same families, and one new fault like item 7.

- What I read: the nightly copy `ssi_copy_20261215t033000z` (15 Dec), through the committed dump tool, run unchanged. Today's course has 668 seeds, 1,483 LEGOs and 15,263 practice rows. On 7 Dec it had 748 LEGOs and 5,978 rows.
- The 7 Dec plan: https://watson.saysomethingin.app/k/woPoBNsdZMFOMuBTAPCkXC/d/73687569
- Nothing was written and nothing was rendered.
- Audio cost: rows in seeds 301-668 have no audio yet (0 of 9,285), so fixing them now costs nothing; they are voiced when the course is built. Seeds 1-300 cost the same as on 7 Dec: **2,942 characters**, or **≤ 3,824** with the knock-on rows.

## Checking the "never taught" claims first
- **chcę ("I want") is taught.** LEGO S0001L01 "I want = chcę" is still there, new, with its clips and intro. It has **0 practice rows**, which is why a scanner that reads only rows thinks chcę is missing.
- **New: a second one.** S0332L01 "he can = on może" (seed 332) is also a new LEGO with **0 rows**. Every other LEGO with no rows is a reused one, which is expected.
- **The 18 rows of item 6** were checked against every LEGO in the course, not just rows. Their words are still not taught by the time the row uses them. Six words are not taught anywhere in the 668 seeds: też, uczy, by, zaczęła, niego, żadnych. The others are taught, but later (for example przed at seed 237, tata at 240, nią only at 385).

## How each 7 Dec item stands today

| # | Family | Items | Still valid | Already fixed | Changed since | Gone |
|---|---|---|---|---|---|---|
| 1 | Rows whose English says something else | 11 | 11 | 0 | 0 | 0 |
| 2 | Thesaurus English instead of the seed's English | 19 | 19 | 0 | 0 | 0 |
| 3 | LEGO not in its seed sentence | 10 | 10 | 0 | 0 | 0 |
| 4 | A word taught twice as new | 3 | 3 | 0 | 0 | 0 |
| 5 | Duplicate rows | 5 | 5 | 0 | 0 | 0 |
| 6 | Words used before they are taught | 18 | 18 | 0 | 0 | 0 |
| 7 | "I want = chcę" has no rows | 1 | 1 | 0 | 0 | 0 |
| 8 | Seed sentence never practised (1-300) | 114 | 114 | 0 | 0 | 0 |
| 9 | Seed 108: 13 rows with no second Polish voice | 1 | 1 | 0 | 0 | 0 |

How I decided: an item is "still valid" when today's LEGO or row reads exactly what the plan quoted as current. If it read what the plan proposed, I would have counted it "already fixed". Nothing in 1-300 has an edit time after the 7 Dec copy.

## The families, one at a time

### 1. Rows whose English says something else (11; none new)
**What it is.** The learner hears one English sentence and is marked against a different Polish one.
**Examples.**
- "I'm glad you have understood this = znam młodą kobietę która zna ten problem" → English becomes "I know a young woman who knows this problem"
- "I'm going home on the next bus = znam kogoś kto lubi rozmawiać" → "I know someone who likes talking"

**Size.** 11 rows, 449 characters.
**SETTLED BY CANON** (ZUT: the English prompt says what the Polish says). **Recommend: apply.**

### 2. Thesaurus English instead of the seed's English (19 in 1-300; 9 more in 301-668)
**What it is.** The English of a LEGO is a synonym the seed never uses.
**Examples.**
- "therefore = więc" → "so = więc" (seed 56 says "So I can remember")
- "an elderly man = starszy mężczyzna" → "an old man"
- "I noticed = zobaczyłem" → "I saw"

**Size.** 19 items, 50 rows, 1,603 characters.
**Knock-on, updated.** The plan said 2 rows outside seed 264 still say "elderly". Now it is **6**: seeds 307 and 369 add 4. "I noticed" appears in 4 rows of 301-668. All 0 characters.
**SETTLED BY CANON** (L11/L26: a LEGO's English is the seed's own English). **Recommend: apply.**

**New in 301-668, (9).** Same kind:
- "TV set = telewizora"; the seed says "television"
- "to attempt = próbować"; the seed says "try"
- "for a moment = na chwilę"; the seed says "for a while"
- also "to pose" (seed: ask), "to place it" (put it), "she only wanted" (just wanted), "what was about to happen" (going to), "to speak a lot" (talking a lot), and "your female friend" (seed: your friend).

Same canon, so **recommend: apply** these too, at build time, 0 characters.

**Also new in 301-668: 12 where the Polish seed says something different from the English seed.** For example:
- "hundreds of stories = setki historii"; the English seed says "a hundred stories"
- "I travelled = pojechałem"; the English seed says "to travel"
- "an attempt = próba"; the English seed says "try and breathe"

**PRINCIPLE CALL FOR KAI.** Canon L25: when a LEGO cannot match its seed, try a bigger LEGO first; if that fails, changing the seed is yours to decide. 0 characters.

**The full 301-668 list, item by item** (all 62 LEGOs whose English is not word-for-word in the seed's English, each read by eye):

*Synonym English: fix the LEGO's English (9, settled by canon):*
S0320L03 TV set → television · S0348L02 what was about to happen → going to · S0357L01 she only wanted → just wanted · S0358L01 your female friend → your friend · S0363L01 to speak a lot → talking a lot · S0382L03 to place it → put it · S0407L02 to attempt → try · S0423L02 to pose → ask · S0596L02 for a moment → for a while

*The Polish seed says something different from the English seed (12, call for Kai, L25):*
S0309L01 I haven't seen her before (seed: I've never seen) · S0311L02 to believe in · S0378L02 a lot of money (seed: enough money) · S0379L02 I travelled (seed: to travel) · S0411L03 for four people (seed: for four) · S0413L02 if we get close (seed: go too close) · S0501L03 you all will · S0511L01 the news reaching (seed: took … to reach) · S0541L02 an attempt (seed: try and) · S0541L03 breathing slowly (seed: breathe slowly) · S0597L03 hundreds of stories (seed: a hundred) · S0618L02 it was a long time (seed: doesn't feel like a long time)

*Fine, no fix (41):* the English is in the seed but split, inflected or missing a "to"/"that" (e.g. S0310L02 to write a story, seed "could write a story"; S0496L03 it matters, seed "it really matters"; S0644L01 could you sir, seed "Could you say that sir"), plus the 9 "I'm" scanner misfires. The full scanner output is kept with the notes.

### 3. LEGO not in its seed sentence (10; none new)
**What it is.** The Polish of the LEGO is not what the seed sentence says.
**Examples.**
- "most people I know = większość osób które znam"; seed 288 says ludzi, których
- "before long = wkrótce"; seed 291 says niedługo
- "this evening = dzisiaj wieczorem"; seed 294 says dziś wieczorem

**Size.** 10 items, 16 rows, 792 characters.
**Knock-on, updated.** On 7 Dec: 9 rows of dzisiaj. Seeds 301-668 now add about **67 rows** that use the old forms, all 0 characters: jeszcze trochę 47, osób które 10, dzisiaj 9, wczoraj w nocy 1. No later seed teaches these forms, so these rows need rewording at apply time too.
**New in 301-668:** none. Every new LEGO there uses Polish from its own seed.
**SETTLED BY CANON** (L26: a LEGO holds only words its seed says). **Recommend: apply.**

### 4. A word taught twice as new (3 in 1-300; 4 new pairs in 301-668)
**What it is.** The same Polish is introduced as new a second time.
**Examples (7 Dec).** spróbować (S0008, S0236), zrobić (twice in seed 59), zamierzam (S0005, S0243).
**Size.** 3 items, 17 rows, 98 characters. **SETTLED BY CANON** (one Polish form, one new LEGO). **Recommend: apply.**

**New in 301-668.**
- "part of the problem = część problemu" at S0457L01 and again at S0472L03: an exact repeat. **Settled: make the second one a reuse.**
- Same Polish, different English (3): czy widziałeś "have you seen" (182) / "did you see" (372); czy musimy "do we need to" (397) / "if we have to" (405); w ogóle "at all" (191) / "in the first place" (602).

**PRINCIPLE CALL FOR KAI** on those 3 (L20: one Polish word with two English meanings is decided pair by pair). Keep both meanings, or make the second a reuse? 0 characters.

### 5. Duplicate rows (5; none new)
**What it is.** The same practice row twice under one LEGO.
**Examples.** "what are you looking for? = czego szukasz?"; "I don't know what he wants = nie wiem czego chce".
**Size.** 5 rows, 0 characters (only deleting). **SETTLED BY CANON.** **Recommend: apply.**

### 6. Words used before they are taught (18; none new)
**What it is.** A row uses a Polish word no LEGO has taught by then.
**Examples.**
- "the man is also learning Polish = ten mężczyzna też uczy się polskiego" (też is never taught)
- "I'd like to wait for her = chciałbym poczekać na nią" (nią only at seed 385)

**Size.** 18 rows deleted, 0 characters.
**SETTLED BY CANON** (S3/P2: rows use only taught pieces). **Recommend: apply.**

### 7. LEGOs with no practice rows (1 in 1-300; 1 new)
- S0001L01 "I want = chcę": add one first-meeting row, reusing its clips. 1 row, 0 characters.
- **New:** S0332L01 "he can = on może": same fault. Needs its rows built, at build time, 0 characters.

**SETTLED BY CANON** (P25: only rows under a new LEGO reach the learner, so a new LEGO with no rows is never practised). **Recommend: apply both.**

### 8. Seed sentence never practised as a whole (114 in 1-300; 351 of 368 in 301-668)
**What it is.** The learner never says the whole seed sentence as a practice row.
**Example.** Seed 4 and 113 others in 1-300: the full sentence is not a row.
**Size.**
- Seeds 1-300: 114 rows, 0 characters (they reuse the seed's own clips).
- Seeds 301-668: 351 rows, voiced when the course is built.

**What changed since 7 Dec.** The plan called this optional. It is not: canon **P26** (your ruling, 28 Sep) says every seed sentence sits in a practised group of rows. **SETTLED BY CANON. Recommend: apply, after families 1-4.** The 301-668 gap is the same as Hindi's, so it is better fixed in the build than row by row.

### 9. Seed 108: 13 rows with no second Polish voice (unchanged)
Still 13 rows. This is audio, not text: 489 characters if an audio pass is queued. **SETTLED** (every row has both voices). **Recommend: queue it with the audio pass.**

## Also new in 301-668: question marks
6 rows have a Polish "?" but no English "?", for example "why do you want to put it here = dlaczego chcesz to położyć tu?". There were none in 1-300. **SETTLED BY CANON** (punctuation matches the type of sentence). **Recommend: apply.** 0 characters.

## Gaps
- **Does the player play a LEGO with no rows?** Still open, as on 7 Dec. Canon P25 says it does not, but I did not trace it through the player.
- **Family 2 in 301-668** is a by-eye judgement on each of the 62 scanner hits (listed above). Its 9 "tag" hits in 301-668 were all false alarms (the "m" in "I'm").
- **Knock-on rows** are counted, not reworded, the same as on 7 Dec; the rewording is drafted at apply time, once Kai says yes.
- **The player** lives in ssi-learning-app, outside this workspace; canon P25 (Kai's ruling) is the source for 'a LEGO with no rows is never played'.
