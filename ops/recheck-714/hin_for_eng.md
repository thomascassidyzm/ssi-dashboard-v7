# Hindi (hin_for_eng): is the 7 Dec fix plan still right? Re-checked 15 Dec

**Short answer: yes, all of it still holds.** Nobody has applied any of it. Since 7 Dec just one practice row in seeds 1-300 has been edited, and it is not one the plan touches. Only one thing changed: seeds 301-668 now have LEGOs and practice rows. That adds a few new cases to the same families, and one big new item (family 8 below).

- What I read: the nightly copy `ssi_copy_20261215t033000z`, built 15 Dec 04:11Z, through the committed dump tool, run unchanged. Today's course has 668 seeds, 1,406 LEGOs and 13,571 practice rows. On 7 Dec it had 772 LEGOs and 5,647 rows.
- The 7 Dec plan: https://watson.saysomethingin.app/k/E6zwM4oa-6VP7SnfzjiSRE/d/70a71385
- Nothing was written and nothing was rendered.
- Audio cost: rows in seeds 301-668 have no audio yet, so fixing them now costs nothing. They are voiced when the course is built. Seeds 1-300 cost the same as on 7 Dec: **6,514 characters**, or **≤ 17,644** with the knock-on rows.

## Checking the "never taught" claims first
- **मैं ("I") is taught.** LEGO S0001L01 "I = मैं" is still there, with its clips and its intro. It has **0 practice rows**, which is why a scanner that reads only rows thinks it is missing.
- **That is the only LEGO in the course with no rows.** S0654L01 "I'm not sure" also has none, but it is a reused LEGO, so that is expected.
- **Words a row uses before any LEGO teaches them:** I checked against LEGOs and their parts, not just rows. Seeds 301-668 add **none**. In 1-300 there are still the two from 7 Dec:
  - पक्का (sure): 2 rows, at seeds 63 and 202. It is never a LEGO.
  - तो (then): 5 rows at seed 49, before LEGO S0056L01 teaches it.

## How each 7 Dec item stands today

| # | Family | Items | Still valid | Already fixed | Changed since | Gone |
|---|---|---|---|---|---|---|
| 1 | Grammar tags spoken as English | 77 | 77 | 0 | 0 | 0 |
| 2 | LEGO not in its seed sentence | 31 | 31 | 0 | 0 | 0 |
| 3 | Thesaurus English instead of the seed's English | 26 | 26 | 0 | 0 | 0 |
| 4 | Duplicate rows | 18 | 18 | 0 | 0 | 0 |
| 5 | Questions ending "।", and seed 8 | 5 | 5 | 0 | 0 | 0 |
| 6 | Words used before they are taught | 2 | 2 | 0 | 0 | 0 |
| 7 | "I = मैं" has no practice rows | 1 | 1 | 0 | 0 | 0 |
| 8 | Seed sentence never practised (1-300) | 80 | 78 | 2 | 0 | 0 |

How I decided: an item is "still valid" when today's LEGO or row reads exactly what the plan quoted as current. If it read what the plan proposed, I would have counted it "already fixed". The one row edited since 7 Dec is S0229L01U06 "Woman. = औरत।", changed 7 Dec 21:40Z; no plan item touches it. Family 8 says 78 because the check now finds the whole sentence in 2 of the 80 seeds; which two is not traced.

## The families, one at a time

### 1. Grammar tags spoken as English (77 in 1-300; none new in 301-668)
**What it is.** A LEGO's English prompt is a grammar label, not English. The intro clip says it aloud too: "The Hindi for: 'yest'…".
**Examples.**
- "yest = कल" → "yesterday = कल"
- "f-prog = रही" → "she was saying = वो कह रही थी"
- "my-cash = पैसा" → "my money = अपने पैसे"

**Size.** 77 items, 252 rows, 3,492 characters.
**Seeds 301-668.** The scanner flagged 8, but all 8 were false alarms: the "m" in "I'm" matched its tag pattern. There are no real tags in the new seeds.
**SETTLED BY CANON** (L11: a LEGO's English is never a grammar label). **Recommend: apply.**

### 2. LEGO not in its seed sentence (31 in 1-300; 8 to look at in 301-668)
**What it is.** The Hindi in the LEGO is not what the seed sentence says. It might be the dictionary form, or a different word.
**Examples.**
- "to go = जाना", but the seed says जाने
- "more = अधिक", but the seed says ज़्यादा
- "just = केवल", but the seed says बस

**Size.** 31 items, 75 rows, 1,441 characters.
**Knock-on, updated.** Other rows still use the old words. My recount finds about the same in 1-300 as on 7 Dec. Seeds 301-668 add about **60 more rows**, for example 42 that use उसके and 12 that use खेलना. They are fixed at build time, so they cost nothing.
**SETTLED BY CANON** (L26: a LEGO holds only words its seed says). **Recommend: apply.**

**New in 301-668: a different kind.** In these 8, every word is in the seed, but split up by other words.
- "to lose hope = उम्मीद खोना"; the seed says उम्मीद **नहीं** खोना
- "near the edge = किनारे के पास"; the seed says किनारे के **बहुत** पास
- "let's not go outside = चलिए बाहर नहीं जाते"; the seed says चलिए **इस भयानक मौसम में** बाहर नहीं जाते

**PRINCIPLE CALL FOR KAI.** Is a LEGO whose words are split up in the seed acceptable, or should it grow to cover the whole stretch? The canon does not say. 8 LEGOs, about 107 rows, 0 characters.

### 3. Thesaurus English instead of the seed's English (26 in 1-300; about 25 to look at in 301-668)
**What it is.** The English prompt is a synonym the seed never uses.
**Examples.**
- "approximately = करीब" → "about a week = करीब एक हफ़्ते"
- "elderly = बुज़ुर्ग" → "an old man = बुज़ुर्ग आदमी"
- "session = बैठक" → "meeting = बैठक"

**Size.** 26 items, 66 rows, 1,379 characters.
**SETTLED BY CANON** (L11: match the seed's own English as closely as possible). **Recommend: apply.**

**New in 301-668.** The scanner found 81 LEGOs whose English is not in the seed's English. Most are fine, just worded slightly differently. About 25 are cases where **the Hindi seed itself says something different from the English seed**:
- "ability = क्षमता"; the English seed says "couldn't afford", and the Hindi says "didn't have the ability to buy"
- "cat = बिल्ली"; the English seed says "kitten"
- "narrated = सुनाई"; the English seed says "told"
- "how does it feel = कैसा लगता है"; the English seed says "what's it like"

**PRINCIPLE CALL FOR KAI.** Fix the English of the LEGO, or fix the seed? Canon L25 says that when a LEGO cannot match its seed, a bigger LEGO comes first. If that is still too big, changing the seed comes to you. These are all at the build stage, so 0 characters. I have not listed all 25; listing them comes next if you want this one done.

### 4. Duplicate rows (18 in 1-300; none in 301-668)
**What it is.** The same practice row appears twice under one LEGO.
**Examples.**
- "I'm afraid = मुझे डर है।"
- "yes I'm ready = हाँ मैं तैयार हूँ।"

**Size.** 18 rows, 0 characters (deleting them only).
**SETTLED BY CANON.** **Recommend: apply.**

### 5. Question marks (5 in 1-300; 28 new in 301-668)
**What it is.** The Hindi and the English disagree about whether the row is a question.
**Examples.**
- "what is his answer? = उसका जवाब क्या है।" (a question ending in ।)
- New: "why does this towel matter? = यह तौलिया क्यों मायने रखता है" (the Hindi has no ?)
- New: "why do you want to sit down = आप बैठना क्यों चाहते हैं?" (the English has no ?)

**Size.**
- Seeds 1-300: 7 rows, 162 characters.
- Seeds 301-668: 28 rows (18 with the Hindi ? missing, 10 with the English ? missing), 0 characters.

**SETTLED BY CANON** (punctuation matches the type of sentence). **Recommend: apply, including the 28 new ones.**

### 6. Words used before they are taught (2 in 1-300; none new)
- पक्का "sure" becomes a new LEGO at seed 63.
- The 5 rows at seed 49 that use तो are taken out.

**Size.** 7 rows, 40 characters.
**SETTLED BY CANON** (S3: every word of a seed is taught). **Recommend: apply.**

### 7. "I = मैं" has no practice rows (1)
Add the one first-meeting row for S0001L01, reusing the clips it already has. 1 row, 0 characters.
**SETTLED BY CANON** (every new LEGO is met with practice). **Recommend: apply.**

### 8. Seed sentence never practised as a whole (78 in 1-300, 359 of 368 in 301-668)
**What it is.** The learner never says the whole seed sentence as a practice row.
**Example.** Seed 302, "She said that she doesn't want to live in a city. = उसने कहा कि वो किसी शहर में नहीं रहना चाहती।": none of its 10 rows is that sentence.
**Size.**
- Seeds 1-300: 78 rows, 0 characters (they reuse the seed's own clips).
- Seeds 301-668: 359 rows, voiced when the course is built.

**What changed since 7 Dec.** The 7 Dec plan called this optional. It is not: canon **P26** (your ruling, 28 Sep) says every seed sentence sits in a practised group of rows. So this is now **SETTLED BY CANON. Recommend: apply, after families 1-3.** The 301-668 gap looks like a habit of the generator, so it is better fixed in the build than row by row.

## Also new in 301-668: one prompt, two Hindi forms
- "on the first day" is पहले दिन ही at S0514L01 and पहले दिन at S0515L02.
- **PRINCIPLE CALL FOR KAI** (same English, two Hindi words: decided pair by pair). Merge them, separate them, or keep both with context?

## Gaps
- **Does the player play a LEGO that has no rows?** Still open, as on 7 Dec. Canon P25 says rounds are built only for new LEGOs, but I did not trace this LEGO through the player.
- **Families 2 and 3 in 301-668** are grouped from a scanner list I read by eye. The counts there (8 and about 25) are estimates, not items listed one by one.
- **Knock-on rows** are counted, not reworded, the same as on 7 Dec.
