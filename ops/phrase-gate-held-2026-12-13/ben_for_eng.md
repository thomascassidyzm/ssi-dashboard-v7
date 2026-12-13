# Bengali (ben_for_eng): held phrase sets at the phrase gate

**47 held sets read, all 47 ruled: 16 A (phrases poor), 24 B (phrases good, check wrong), 7 C (LEGO or seed must change).** Only 5 of the 47 sit on the three seeds that are still unbuilt (305, 570, 656): 3 A and 2 B.

Read-only review, job #734·AV, 2026-12-13. Source: `GET /api/phrases/held/ben_for_eng`, the seed grid, seed and LEGO listings on :3471, and the gate code. No course data written, no build touched, no model called.

## What is actually stuck

The build stopped at "665 of 668" because three seeds have no phrases at all, not because the last three seeds failed. The three holes are seed 305 ("Woman." = মহিলা।), seed 570 ("How much are you willing to pay for your ticket?") and seed 656 ("with you all" = তোমাদের সাথে।). Each is one held LEGO. Seeds 666 to 668 are drafted.

The other 42 holds sit on seeds the builder later got past by redesigning the LEGO. That escape has a price: seed 321 now carries the LEGO "a book" with no phrases, seed 543 has one LEGO and no phrases, and seeds 436, 616 and 654 are thin (14, 23 and 15 phrases).

## How the gate decides, and how many tries each set had

- Every one of the 47 had exactly **2 attempts** (one Opus call, one retry). The retry is **not from scratch**: it sends the original brief plus the refused set and the gate's reasons, with "Rewrite the whole set. Keep what was fine, replace what is named below."
- After two refusals the set is held under a key made of seed, LEGO number and LEGO text. A builder that renumbers or rewords the LEGO gets a new key and two more Opus calls. That happened 8 times here (seed 570 three times; 390, 407, 429, 485, 502, 515 twice each): 39 distinct LEGOs, 47 holds, 94 Opus calls.
- **Gap:** the hold keeps only the last attempt's phrases and reasons. The first attempt's phrases are not stored, so I could not see what the retry changed.
- The variety floors that hold nearly everything are in `tools/frame-layer/pattern-diversity.cjs`: FRAME 0.34, POS 0.34, NEIGH 0.30, JUNCT 0.50. The code marks all four as a worker's numbers, not Tom's. Tom's floor (at least 4 BUILD and 5 USE) is met by every held set.
- All four are measured on the **English** prompt:
  - POS = distinct places the LEGO sits (start, middle, end) ÷ 3. One place = 0.33, which is under 0.34. So any LEGO that English always puts last fails, however varied the set.
  - NEIGH = (distinct words to the left + distinct words to the right) ÷ (2 × phrases). With 11 phrases it needs 7.
  - JUNCT = distinct left-and-right pairs ÷ phrases. With 11 phrases it needs 6.
  - FRAME = distinct main-clause shapes ÷ phrases. With 10 phrases it needs 4.

What blocked the 47 (last attempt; a set can have more than one): NEIGH or JUNCT 27, POS 16, FRAME 5, "stapled opener" 6, a hard gate 2.

## B: phrases good, the check is wrong (24)

**1. Seed 656, "with you all" = তোমাদের সাথে (unbuilt seed).** Sole reason: POS 0.33 < 0.34. Ten phrases, ten different words to the left: NEIGH (10+1)/20 = 0.55, JUNCT 10/10 = 1.00. English puts "with you all" last every time, so POS = 1/3.
- "I couldn't agree with you all" = আমি তোমাদের সাথে একমত হতে পারিনি
- "it'll be great with you all" = তোমাদের সাথে এটা দারুণ হবে
- "every morning with you all" = প্রতিদিন সকালে তোমাদের সাথে

In the Bengali the LEGO sits in the middle, at the start and at the end in those three. The learner produces Bengali; the check counted English.

**2. Seed 570, "for your ticket" = তোমার টিকিটের জন্য, first hold (unbuilt seed).** Sole reason: POS 0.33 < 0.34. NEIGH (5+1)/20 = 0.30 passes, JUNCT 5/10 = 0.50 passes.
- "why don't you want to wait for your ticket" = তুমি কেন তোমার টিকিটের জন্য অপেক্ষা করতে চাও না
- "I didn't have enough money for your ticket" = তোমার টিকিটের জন্য আমার যথেষ্ট টাকা ছিল না

The two later holds on this seed are worse sets (see A1): the builder, pushed off a set that failed on one third of a point, came back with narrower ones.

**3. Seed 515, "of the new year" = নতুন বছরের, second hold.** Sole reason: NEIGH 0.27 < 0.30. Thirteen phrases, 4 left words and 3 right words: 7/26 = 0.27. The same 7 over 11 phrases is 7/22 = 0.32, a pass. Writing two extra good phrases turned a pass into a hold.
- "the first week of the new year is the most important" = নতুন বছরের প্রথম সপ্তাহ সবচেয়ে গুরুত্বপূর্ণ
- "we moved to the city at the beginning of the new year" = আমরা নতুন বছরের শুরুতে শহরে চলে গিয়েছিলাম

**4. Seed 574, "very special for everyone" = সবার জন্য খুব বিশেষ.** POS 0.33, NEIGH (5+1)/22 = 0.27, JUNCT 5/11 = 0.45. The five left words are be, is, are, isn't, holidays: an English adjective phrase can only follow "to be". The subjects and frames vary freely.
- "I hope the holidays will be very special for everyone" = আমি আশা করি ছুটিগুলো সবার জন্য খুব বিশেষ হবে
- "they say the beach is very special for everyone" = তারা বলে সৈকত সবার জন্য খুব বিশেষ

**5. Seed 602, "in the first place" = প্রথমে.** Sole reason: three phrases refused as "stapled opener". The opener the check found is the LEGO itself. Scores: three positions, NEIGH (6+6)/20 = 0.60, JUNCT 9/10 = 0.90. POS asks for the LEGO at the start; the opener rule refuses it there.
- "in the first place we needed to stay here" = প্রথমে আমাদের এখানে থাকা দরকার ছিল (refused)
- "I didn't ask in the first place" = আমি প্রথমে জিজ্ঞাসা করিনি (accepted)

Also B: 302, 306, 310, 321, 343, 351, 353, 364, 390 (near the entrance; the one who, second hold), 398, 407 (shouldn't try), 429 (both), 462, 511, 515 (first hold), 615, 618. Seed 351 missed by one word: (4+3)/24 = 0.29 against 0.30.

## A: phrases genuinely poor (16)

Nearly all are **repetitive**. The Bengali is grammatical in every set but two (A5 and C1).

**1. Seed 570, "for your ticket", second hold (unbuilt seed): repetitive.** Eight of eleven phrases are "…pay for your ticket"; the other three are "…money for your ticket". NEIGH (2+3)/22 = 0.23.
- "i'm sure your friend is willing to pay for your ticket" = আমি নিশ্চিত তোমার টিকিটের জন্য তোমার বন্ধু টাকা দিতে রাজি
- "if we meet on friday night you're going to pay for your ticket" = শুক্রবার রাতে দেখা করলে তোমার টিকিটের জন্য টাকা দেবে

**2. Seed 502, "instead of right" = ডানদিকের বদলে, first hold: repetitive and wrong meaning.** Eight of eleven are "turn left instead of right"; the rest make no sense in English.
- "the boy with the green shirt is walking towards the bus instead of right" = সবুজ শার্ট পরা ছেলেটা ডানদিকের বদলে বাসের দিকে হেঁটে যাচ্ছে

**3. Seed 499, "to close the window" = জানালা বন্ধ করা: repetitive.** "she ought to close the window" in five of ten.
- "if you ask me she ought to close the window" = তুমি যদি আমাকে জিজ্ঞাসা করো তার জানালা বন্ধ করা উচিত
- "your friend said that she ought to close the window" = তোমার বন্ধু বলেছিল তার জানালা বন্ধ করা উচিত

**4. Seed 407, "setting" = স্থাপন করার, first hold: repetitive and unnatural.** Nine of ten are "…setting the company here", which is not English.
- "he wants a chance of setting the company here" = কোম্পানিটা এখানে স্থাপন করার সুযোগ সে চায়

**5. Seed 379, "to travel to Africa" = আফ্রিকায় ভ্রমণ করার জন্য: repetitive, one Bengali error.** "money to travel to Africa" in five of eleven, and one misspelt verb form (খুঁজার for খোঁজার).
- "i'm trying to find the money to travel to Africa" = আমি আফ্রিকায় ভ্রমণ করার জন্য টাকাটা খুঁজার চেষ্টা করছি

Also A: 305 ("the woman is…" nine times; unbuilt seed), 323, 390 (the one who, first hold: "the one who is…" nine of eleven), 418 (one phrase uses "serving", a form not yet taught), 436 ("the minimum money" four times), 485 (both), 490 and 508 (one faulty phrase each sinks an otherwise good set: 490 has exactly 5 USE, so losing one breaks Tom's floor; 508 has the same phrase twice), 529, 570 (third hold: nine phrases, all "money" or "pay for your ticket").

## C: cannot pass as specified (7)

**1. Seed 616, "to say you thought that" = এটা মনে করো বলার জন্য.** The Bengali LEGO is ungrammatical (a present-tense finite verb in front of বলার) and so is the seed's own Bengali: তুমি এটা মনে করো বলার জন্য তুমি খুব সাহসী ছিলে। Nine of eleven phrases are "brave to say you thought that" because nothing else fits. NEIGH (2+1)/22 = 0.14.
- "I heard you were brave to say you thought that" = আমি শুনেছি এটা মনে করো বলার জন্য তুমি সাহসী ছিলে

**2. Seed 654, "if I can help you sir" = আমি আপনাকে সাহায্য করতে পারব কিনা স্যার.** A LEGO ending in "sir" can only end a sentence, so POS can never pass, and the Bengali strands স্যার mid-sentence. The builder later dropped "sir" from the LEGO and got through.
- "I have to find out if I can help you sir" = আমি আপনাকে সাহায্য করতে পারব কিনা স্যার আমাকে জানতে হবে

**3. Seed 520, "to the whole family" = পুরো পরিবারের সাথে.** The Bengali says "with the whole family"; it only means "to" after "happen". So every phrase is "happening to the whole family" (nine of eleven), and "with the whole family" would be a second English prompt for the same Bengali.
- "we don't know what was happening to the whole family" = আমরা জানি না পুরো পরিবারের সাথে কী ঘটছিল

**4. Seed 502, "instead of right", second hold.** The LEGO only makes sense after "turn left". Chasing variety produced "i'm sure it would be better to go straight home instead of right" = আমি নিশ্চিত ডানদিকের বদলে সোজা বাড়ি যাওয়া ভালো হবে. The LEGO should be "left instead of right" or the pair split differently.

**5. Seed 407, "setting" = স্থাপন করার, second hold.** A genitive verbal noun: English must put "of" or "for" before it and, here, "a good example" after it. Eight of eleven are "of setting a good example".
- "he wants a chance of setting a good example" = সে একটা ভালো উদাহরণ স্থাপন করার সুযোগ চায়

Also C: 319 ("a different country" = একটা ভিন্ন দেশে; the Bengali carries "in", the English gloss does not, so "in" is the left word ten times of eleven) and 346 ("her to know" = সে জানুক, a form that only follows "want").

## The one change that would unblock the most sets

**Measure POS, NEIGH and JUNCT on the Bengali, not the English.** I recomputed the three scores on the Bengali side of every held set with a plain whole-word match: **43 of 47 pass all three**. Of the 36 sets held by those three axes and nothing else, 32 pass, so the change releases **32 of the 47**. The reason is structural: Bengali has no articles, puts the verb last and uses postpositions, so a LEGO that English pins to the end behind "the", "to" or "is" moves freely in Bengali.

Two honest limits on that number. First, it would also release repetitive sets I ruled A (seed 570's "pay for your ticket" eight times passes on the Bengali side), because the learner hears the English prompt and the repetition is in the English. Second, my word match is simpler than the gate's own tiler, and seed 353's split LEGO (তার … দরকার ছিল) does not match at all.

The smallest possible change, if Tom and Kai want less: let one position pass POS (floor 0.33 instead of 0.34). That alone releases the 9 sets whose only fault is POS, including seed 656 and the first, best set for seed 570: two of the three unbuilt seeds.

## Every held set

| Seed | LEGO | Blocked by | Ruling |
|---|---|---|---|
| 302 | she said that | FRAME 0.30 | B |
| 305 | woman | NEIGH 0.23, JUNCT 0.27 | A repetitive |
| 306 | who's talking to your friend | FRAME 0.30 | B |
| 310 | about that man | POS | B |
| 319 | a different country | NEIGH, JUNCT | C |
| 321 | book | NEIGH 0.27, JUNCT 0.45 | B |
| 323 | to walk to school | POS, NEIGH, JUNCT | A repetitive |
| 343 | about the economy | POS, one opener | B |
| 346 | her to know | NEIGH 0.23 | C |
| 351 | me on my own | NEIGH 0.29 | B |
| 353 | she needed | NEIGH 0.25, JUNCT 0.40 | B |
| 364 | I heard that | FRAME 0.30, one opener | B |
| 379 | to travel to Africa | POS, NEIGH 0.27, JUNCT 0.45 | A repetitive, one misspelling |
| 390 | near the entrance | POS | B |
| 390 | the one who (1st) | FRAME 0.18, JUNCT 0.45 | A repetitive |
| 390 | the one who (2nd) | FRAME 0.18 | B |
| 398 | with our children | POS | B |
| 407 | setting (1st) | NEIGH 0.20, JUNCT 0.30 | A repetitive, unnatural |
| 407 | setting (2nd) | NEIGH 0.23, JUNCT 0.36 | C |
| 407 | shouldn't try | NEIGH 0.27, JUNCT 0.45 | B |
| 418 | to serve the community | untaught English form | A one phrase |
| 429 | perfect (1st) | NEIGH 0.23, JUNCT 0.45 | B |
| 429 | perfect (2nd) | NEIGH 0.27, JUNCT 0.45 | B |
| 436 | minimum | NEIGH 0.23, JUNCT 0.27 | A repetitive |
| 462 | during the war | POS | B |
| 485 | than to get away | POS, NEIGH 0.20, JUNCT 0.30 | A repetitive |
| 485 | than getting away | NEIGH 0.18, JUNCT 0.27, one opener | A repetitive |
| 490 | ever again | one opener | A one phrase |
| 499 | to close the window | POS, NEIGH 0.25, JUNCT 0.40 | A repetitive |
| 502 | instead of right (1st) | NEIGH 0.27, JUNCT 0.45 | A repetitive, wrong meaning |
| 502 | instead of right (2nd) | POS | C |
| 508 | how you're going to pay | duplicate phrase, one opener | A one phrase |
| 511 | everyone in the office | NEIGH 0.27, JUNCT 0.45 | B |
| 515 | of the new year (1st) | NEIGH 0.27, JUNCT 0.45 | B |
| 515 | of the new year (2nd) | NEIGH 0.27 | B |
| 520 | to the whole family | NEIGH 0.27, JUNCT 0.45 | C |
| 529 | to put your hands up | JUNCT 0.40 | A repetitive |
| 570 | for your ticket (1st) | POS | B |
| 570 | for your ticket (2nd) | NEIGH 0.23, JUNCT 0.36 | A repetitive |
| 570 | for your ticket (3rd) | NEIGH 0.22, JUNCT 0.33 | A repetitive |
| 574 | very special for everyone | POS, NEIGH 0.27, JUNCT 0.45 | B |
| 602 | in the first place | opener (the LEGO itself) | B |
| 615 | to say that | POS | B |
| 616 | to say you thought that | POS, NEIGH 0.14, JUNCT 0.18 | C |
| 618 | a long time | JUNCT 0.40 | B |
| 654 | if I can help you sir | POS | C |
| 656 | with you all | POS | B |

## Gaps

- First-attempt phrases are not kept by the hold store, so "what did the retry change" is unanswered.
- FRAME scores are quoted from the gate; the frame tags sit in a model-written cache I did not re-derive.
- The Bengali grammar rulings are my own reading, not a native speaker's.
