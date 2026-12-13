# Hindi (hin_for_eng): the held phrase sets, ruled

**50 held sets read. Split: A 11, B 33, C 6. Only 10 of the 50 sit on the three seeds still unbuilt (418, 476, 502); on those: A 1, B 5, C 4.**

A = the phrases are poor and the gate was right. B = the phrases are good and the check is wrong. C = the LEGO or seed as specified cannot pass.

For Hindi the answer to Monday's question is: mostly the gate. Two thirds of the holds are sound phrase sets refused by a variety count that reads English word order, not Hindi. The builders' own faults are real but a minority (11 of 50), and 6 are LEGO cuts that no builder could get through.

## What I read

- The gate code: the v4 door, the one-retry rule, the hold store, the per-phrase checks (known side, opener, forward reference) and the variety floors in `tools/frame-layer/pattern-diversity.cjs` (frame 0.34, position 0.34, neighbour 0.30, junction 0.50).
- All 50 holds from Popty's held-sets route, every phrase in both languages, each against its seed sentence.
- The build grid: 668 seeds, 665 built. Unbuilt: 418, 476, 502. The other 40 holds sit on 28 seeds that have since been built with a different cut, so those holds are stale: the builder got round them by re-cutting.
- I re-ran the gate's own position, neighbour and junction functions on every set and reproduced the held numbers exactly. Then I ran the same functions on the Hindi side.

## Attempts

- Every one of the 50 sets had exactly 2 attempts: one generation, one retry, then held. That is the door's rule, not a builder choice. 100 Opus calls.
- The retry is not from scratch. It is the full original prompt plus the refused set and the gate's reasons, with the instruction "Rewrite the whole set. Keep what was fine, replace what is named below."
- A re-cut or re-named LEGO is a new hold and buys two more calls. Seed 476 was held 6 times under 5 names (12 calls), seed 511 6 times, seed 312 4 times, seeds 502 and 541 3 times each.
- Gap: the hold keeps only the second attempt. The first attempt's phrases are not stored, so I cannot say whether a retry improved anything.

## The arithmetic behind the B rulings

n = phrases in the set (BUILD + USE). The floor is 4 + 5 = 9; builders often write 10 to 13.

- **Position** = positions used (start, middle, end) ÷ 3, must reach 0.34. One position is 0.33 and fails.
- **Neighbour** = (distinct words before + distinct words after) ÷ 2n, must reach 0.30.
- **Junction** = distinct before-and-after pairs ÷ n, must reach 0.50.
- **Frame** = distinct main-clause shapes ÷ n, must reach 0.34.

All four are read on the **English** prompt. Three things follow for Hindi:

1. An English place or time phrase sits last in its sentence. The Hindi one sits before the verb, with a different word after it every time. The count sees only the English end-of-sentence.
2. English puts "the", "a", "it", "to" next to the LEGO. Those small words soak up the neighbour count while the real variety (the nouns and verbs) sits one word further out. Hindi has no articles, so on the Hindi side the variety touches the LEGO.
3. The neighbour and junction bars rise with n. A builder who writes 12 good phrases needs 8 distinct neighbours; the same builder stopping at 9 needs 6.

Same functions, same floors, read on the Hindi side: **42 of the 50 sets pass position, neighbour and junction.**

## B: phrases good, check wrong (33). The five clearest

**1. Seed 498, "inside the entrance | प्रवेश द्वार के अंदर".** Held on position alone: 1 of 3 = 0.33. Neighbour 0.45, junction 0.80, both pass.
- "is standing inside the entrance | प्रवेश द्वार के अंदर खड़ा है"
- "in the garden or inside the entrance | बग़ीचे में या प्रवेश द्वार के अंदर"
- "why is the man with the green shirt standing inside the entrance? | हरी शर्ट वाला आदमी प्रवेश द्वार के अंदर क्यों खड़ा है?"
- "they'll be able to carry that suitcase inside the entrance | वो सूटकेस प्रवेश द्वार के अंदर उठा पाएँगे"

In Hindi the LEGO is first, middle and last across the set: position 1.00, neighbour 0.80, junction 0.90. To pass in English the builder would have to write "inside the entrance, he is standing", which is the forced English nobody wants. Same story on seed 359 "to the left | बाईं तरफ" (English 0.33 / 0.40 / 0.70, Hindi 1.00 / 0.60 / 0.80), seed 413 "too close to the edge", seed 500 "between the two girls" and seed 620 "for a very long time". Five sets held on this one cause.

**2. Seed 418 (unbuilt), "need to serve | की सेवा करनी है".** n = 12, so neighbour needs 8 distinct words. It has 2 before and 4 after = 6 ÷ 24 = 0.25. Junction passes at 0.58.
- "need to serve the world | दुनिया की सेवा करनी है"
- "do they need to serve the company? | क्या उन्हें कंपनी की सेवा करनी है?"
- "before going they need to serve dad | जाने से पहले उन्हें पिताजी की सेवा करनी है"
- "they need to serve the family but it would be nice to stop somewhere for food | उन्हें परिवार की सेवा करनी है लेकिन खाने के लिए कहीं रुकना अच्छा होगा"

Six different things are served (world, dad, city, young woman, company, family) but English shows the count "the, this, that, dad". Hindi side: 0.67 / 0.38 / 0.67, passes. And the first 10 of these 12 phrases pass on the English count as it stands. The seed is unbuilt because the builder wrote two phrases too many.

**3. Seed 511, "news | खबर".** n = 12. Neighbour 7 of the 8 needed = 0.29. One word short.
- "the news came | खबर आई"
- "I think that the news will be important | मुझे लगता है कि खबर ज़रूरी होगी"
- "I'm looking forward to the news | खबर का इंतज़ार कर रहा हूँ"
- "she didn't want to tell anyone the news | किसी को खबर नहीं बताना चाहती थी"

The word before is "the" almost every time, because English needs it. Hindi side: 1.00 / 0.63 / 1.00. Drop the twelfth phrase and it passes in English too.

**4. Seed 481, "we have left | जो हमारे पास बची है".** Every variety number passes (0.67 / 0.61 / 0.89). Held because one USE phrase opened with "if you ask me":
- "if you ask me it would be better to send the bus we have left to them | मेरे हिसाब से बस जो हमारे पास बची है उन्हें भेजना बेहतर होगा"

The door drops that phrase, which leaves 4 USE, one under the floor of 5, and the whole set is held. Eight sound phrases lost to one opener the model had been taught earlier in the same course. Seed 621 "I wouldn't have dared | हिम्मत नहीं करता" went the same way, and there the refused opener was "I'm afraid that", which is a main clause, not a tag.

**5. Seed 301, "he said that | उसने कहा कि".** Position 1.00, neighbour 0.45, junction 0.90. Held on frame alone: 3 main-clause shapes ÷ 10 = 0.30.
- "he said that it will work but it's not working | उसने कहा कि काम करेगा लेकिन काम नहीं कर रहा।"
- "today he said that the doctor will meet with us | आज उसने कहा कि डॉक्टर हमसे मिलेगा।"
- "i know he said that he sent the email | मुझे पता है उसने कहा कि ईमेल भेजी।"

The LEGO is itself the main clause. Asking for four different main clauses around a LEGO that is one is asking for something the LEGO cannot give. Seed 617 "you thought that" and seed 312 "she said that" are the same case.

The other B sets are variations on 2 and 3: seed 314 "she could put" (7 of 8 neighbours, 5 of 6 junctions, n = 12), 332 "he can build" (always followed by "a"), 363 both sets, 461, 492, 514, 522 "was stupid" (always after "it"), 511 "took several hours" twice and "to reach everyone", 541 two sets, 562, 604, 607, 312 one set, and four of the six on seed 476.

## A: phrases poor, gate right (11). The five clearest

**1. Seed 476 (unbuilt), "the second half | दूसरे हाफ", the 13-phrase set.** Thirteen phrases, every one "during the second half". Neighbour 0.15, junction 0.15.
- "during the whole second half | पूरे दूसरे हाफ के दौरान"
- "it would be better to go straight home during the second half | बेहतर होगा दूसरे हाफ के दौरान सीधे घर जाना"
- "why was he quiet during the second half? | क्यों दूसरे हाफ के दौरान चुप था?"

One frame stamped thirteen times, and the Hindi word order in the last two is off (क्यों first, बेहतर होगा first). The gate was right. Note the Hindi-side count would have passed this set, so reading the target side is not a cure for everything.

**2. Seed 405, "should we ask | क्या हमें पूछना चाहिए".** Four phrases use "whether", which the learner has never been given:
- "I asked whether we should ask | मैंने पूछा कि क्या हमें पूछना चाहिए"
- "nobody told me whether we should ask | किसी ने मुझे नहीं बताया कि क्या हमें पूछना चाहिए"

The known-side check dropped all four and the set fell under the floor. Correct. Seed 644 "could you say that" (two "whether") and seed 301 "to show you something" (three untaught "had to") are the same fault.

**3. Seed 563, "any longer | और अधिक समय तक".** An English grammar error:
- "if you ask me, he can continue to play any longer | मेरे हिसाब से और अधिक समय तक खेलता रह सकता है"
- "need to stand any longer | और अधिक समय तक खड़े रहने की ज़रूरत"

"Any longer" needs a negative or a question. This fails Tom's bar of zero grammar errors in both languages; the gate caught it only by accident, through the opener.

**4. Seed 512, "the door open | दरवाज़ा खुला".** "Keep the door open" eleven times out of eleven. Neighbour 0.23, junction 0.36.
- "she ought to keep the door open | उसे दरवाज़ा खुला रखना चाहिए"
- "it would be perfect for them to keep the door open | उनके लिए दरवाज़ा खुला रखना परफेक्ट होगा"

The seed itself says "hold the door open", and "leave", "find", "the door is open" were all free. The builder did not look.

**5. Seed 513, "my head | अपना सिर".** "Put my head straight" or "put my head to the left" ten times.
- "to put my head straight | अपना सिर सीधे रखना"
- "if you ask me it wouldn't be a problem to slowly put my head straight | मेरे हिसाब से धीरे अपना सिर सीधे रखना कोई समस्या नहीं होगी"

Odd in both languages and one frame throughout. Seed 541 "breathing | साँस लेने" is the same: "I'm finding breathing hard | साँस लेने में मुश्किल लग रहा है" in 8 of 9.

The other A sets: seed 312 "the other room" (11-phrase set, "use the other room" every time though the cut is free), seed 511 "to reach" (a BUILD phrase uses "hours" before it is taught) and seed 511 "took" ("it took several hours" 9 of 11).

## C: cannot pass as cut (6). All six

**1 to 3. Seed 502 (unbuilt), "instead of right | दाएँ की जगह", three holds.** Seed: "She almost got lost because she turned left instead of right. | वो लगभग खो गई क्योंकि उसने दाएँ की जगह बाईं तरफ मोड़ लिया।"
- "to turn left instead of right at the next corner | अगले मोड़ पर दाएँ की जगह बाईं तरफ मुड़ना"
- "towards the bus instead of right | दाएँ की जगह बस की तरफ"
- "to go straight home instead of right | दाएँ की जगह सीधे घर जाना"

"Instead of right" only makes sense after "turn left". The builder said so 7 to 9 times per set, then padded with phrases that mean nothing. Renaming it "in place of right" on 12 December changed nothing. The LEGO has one context; no set of nine can vary it. It needs a wider or narrower cut. "दाएँ" is not yet in the course at seed 502, so "right | दाएँ" on its own is one honest piece. For the other piece, check ZUT first: the course already has "instead of | की बजाय" at seed 541, so "instead of | की जगह" here would give one English prompt two Hindi forms.

**4. Seed 476 (unbuilt), "for the end of | के ख़त्म होने का".** Seed: "I'm waiting for the end of the second half. | मैं दूसरे हाफ के ख़त्म होने का इंतज़ार कर रहा हूँ।"
- "to wait for the end of the party | पार्टी के ख़त्म होने का इंतज़ार करना"
- "it wouldn't be possible to wait for the end of the month | महीने के ख़त्म होने का इंतज़ार करना संभव नहीं होगा"

The trailing का belongs to इंतज़ार. With it inside the LEGO, the only thing that can follow is "wait". Ten phrases, ten "wait for the end of the X": neighbour 0.10, junction 0.10, and the Hindi side fails too. The cut "the end of | के ख़त्म होने" without का is the workable one, and it was tried: one of its two sets is sound and held on the English count (see below).

**5. Seed 312, "the other room | दूसरे कमरे का".** Same fault: का ties it to इस्तेमाल, so "use the other room" twelve times of twelve.
- "I couldn't use the other room | दूसरे कमरे का इस्तेमाल नहीं कर पाया"

**6. Seed 520, "to the whole family | पूरे परिवार के साथ".** Seed: "It might have happened to the whole family. | यह पूरे परिवार के साथ हो सकता था।"
- "they said that it happens to the whole family | उन्होंने कहा कि पूरे परिवार के साथ होता है"

के साथ means "to" only after "happen". Anywhere else it means "with the whole family". So all ten phrases use "happen", and must.

## Seed 476, the worst case

Six holds, twelve Opus calls, still unbuilt. In order: "the second half" (B: English 0.33 / 0.25 / 0.40, Hindi 0.67 / 0.40 / 0.70), "for the end of" (C), "the end of" with 12 phrases (B: 8 different nouns after it in Hindi, but English always shows "the"), "the second half" with "during" 13 times (A), "of the second half" (B: 7 of 8 neighbours, 6 of 7 junctions, the first 11 phrases pass), "the end of" with 10 phrases (B: position 1.00, 5 of 6 neighbours, 4 of 5 junctions; Hindi 1.00 / 0.40 / 0.70).

Four of the six were good enough to build the seed.

## The one change that would unblock the most

**Count position, neighbour and junction on the target side, the side the learner produces, and judge the best 4 + 5 inside the set, not the whole set.**

- It clears 25 of the 33 B holds, and 5 of the 10 on the unbuilt seeds. Seeds 418 and 476 would build.
- Of the 8 B holds it leaves: 4 are the frame count on a LEGO that is itself the main clause or sits one short (301, 617, 312, 604), 2 are the opener drop at the 4 + 5 floor (481, 621), 1 is a known-side flag I could not confirm (312), 1 fails position in Hindi too (476 "the end of", 12 phrases).
- It is not a cure for poor phrases: the "during" set would pass on the Hindi side. The gate still needs a plain repeat check on the known side (same word before the LEGO in more than, say, two thirds of the set).
- It does nothing for seed 502. That one needs a new cut, by a person or by a builder told that a one-context LEGO is not allowed.

A second, cheaper change: the hold is filed under the LEGO's name, so every re-cut pays two more Opus calls and can be held again for the same cause. Seeds 476, 502, 511, 312 and 541 account for 22 of the 50 holds.

## Gaps

- First-attempt phrases are not stored, so retries are counted but not compared.
- I did not recompute the frame count; it rests on the model's own tagging of clause shapes. I took the held numbers as given.
- Seed 312's 10-phrase set was held on a known-side flag reading "can't" as an unknown word "ca". It looks like a word-splitting fault in the check; I did not prove it.
- 40 of the 50 holds are on seeds already built. They are evidence about the gate, not work waiting.
