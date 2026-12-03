# ara_for_eng: untaught Arabic words, hand-checked list (card 6)

**Read-only plan. Nothing has been changed, rendered or priced through the audio route.** Source: the committed nightly scanner, re-run unchanged on the 3 Dec 03:30Z QA copy (`ssi_copy_20261203t033000z`). Every flag was then checked against that copy's dump file.

## Headline

**210 flagged rows → 189 false positives → 21 real rows, 17 distinct words.**

The card estimated about 120 real rows. The true number is much lower. The main reason is something the card missed: **the scanner counts only LEGO targets as teaching a word. It ignores component tiles.** K29 counts a word on a tile as taught. For example, أُمارِسُ "I practise" is the tile of سَأُمارِسُ at seed 5, and تُساعِدُ "you help" is a tile at seed 63.

Why the 189 were dismissed (counted by flagged word; a row can carry two):

| Reason | Word hits |
|---|---|
| Taught as a component tile, which the scanner does not read | 125 |
| Attached prefix or suffix on a taught word (و ف ب ل ال لل س; ـه ـها ـهم ـنا ـهما) | 37 |
| Case ending only (هادِئاً vs LEGO هادئ; نَبيذاً vs نَبيذٍ), which K8 allows | 19 |
| Vowel or hamza spelling only (إِنَّنا vs أَنَّنا) | 12 |

This overturns three of the card's four "real" examples:
- **تساعد**: the tile "you help = تُساعِدُ" is taught at S0063L01, before all 24 rows (the first is at seed 65). 12 of these rows mean "she helps", which is written and sounds the same (K21 keys on surface form).
- **هادئاً**: S0034L02 already teaches هادئ "quiet" at seed 34. The rows differ only in the case ending.
- **أمارس**: taught as a tile at seed 5.
- **بالفوز**: this is ب attached to الفَوْزِ, which S0412L01 teaches before the rows that use it.

## The 21 real rows

### A. Seed sentence sits under an earlier LEGO than the one that teaches its word: rehome (5 rows, 0 chars)

In each case the word is a LEGO of the **same seed**. Kai's rule is already met, because the LEGO is at that seed. But the seed's own sentence was placed in the basket of an **earlier** LEGO, so it is heard before that word is taught. Fix (P26: a seed sentence goes under the seed's last new LEGO): **move the row** into the teaching LEGO's basket and reuse its clips. The later basket's near-copy has different English, so these are distinct pairs and none is deleted. Every source basket stays at or above its floor (USE 5).

| Row | Word | Gloss | Taught at | Move to | USE count of source after the move |
|---|---|---|---|---|---|
| S0025L02U06 | سَتُساعِدُني | will you help me | S0025L03 | S0025L03 | 6→5 |
| S0268L01U06 | رِسالَتَيْنِ | two letters | S0268L02 | S0268L02 | 6→5 |
| S0277L01U06 | بِدايَةِ | beginning | S0277L02 | S0277L02 | 6→5 |
| S0521L02U06 | احْتَجْنا | we needed | S0521L03 | S0521L03 | 6→5 |
| S0603L01U07 | لِنَعيشَ | (for us) to live | S0603L02 | S0603L02 | 7→6 |

### B. A LEGO at that seed (Kai's rule): seed 228 يُمارِسُ "he practises" (1 row, about 120 chars)

Seed 228's sentence has يمارس, and so does its LEGO **S0228L02, but that LEGO is marked not-new**. It is therefore never introduced, and its 7 practice rows are never played. The scanner's own notnew_untaught check also lists it. The seed sentence row S0228L01U05 uses the word under L01.
- Make **S0228L02 a debut** (is_new → true). Its debut row and its 3 BUILD + 4 USE rows already exist and would start playing. It needs an introduction clip (estimated up to about 60 chars).
- **Move the seed sentence row** S0228L01U05 «ذٰلِكَ الرَّجُلُ بَدَأَ لِلتَّوِّ يُمارِسُ التَّكَلُّم» into the S0228L02 basket (P26), reusing its clips.
- L01 would then drop to 4 USE, below its floor of 5. To keep it at 5, **add one L01 row**: "that man has just started here = ذٰلِكَ الرَّجُلُ بَدَأَ لِلتَّوِّ هُنا" (68 chars).
- The other reading would be to leave it alone under L17 ("a familiar pattern": يـ third person). But that leaves 7 rows dark and the word never introduced, so I don't recommend it.

### C. Reword downward: no earlier seed sentence has the word (15 rows, 1,036 chars)

For each word I checked every seed sentence, allowing for attached prefixes and suffixes: none says it before the row. Deleting is not an option, because each basket is at or below its USE floor of 5 (S0211L01 and S0410L01 are already at 4). Every new target below passes the same taught-word check, against LEGOs and tiles up to that row's LEGO. Each one also keeps the row's own LEGO.

| Row | Word (why it's new) | Now | Proposed known | Proposed target | Chars (target + known) |
|---|---|---|---|---|---|
| S0211L01U07 | يعودوا (they come back; only يَعودُ "he" is taught, at seed 16) | they told us that they want to come back later | they told us that they want him to come back later | أَخْبَرونا أَنَّهُمْ يُريدونَ أَنْ يَعودَ لاحِقاً | 99 |
| S0410L01U02 | يكونوا (they be; never taught) | she was right that they should be with each other | she was right that they are with each other | كانَتْ عَلى حَقٍّ أَنَّهُمْ مَعَ بَعْضِهِمْ | 86 |
| S0454L04U04 | جاءوا (they came; only جاءَ "he came" is taught) | she knows they came at about six o'clock | she knows he came at about six o'clock | تَعْرِفُ أَنَّهُ جاءَ حَوالَيِ السّاعَةِ السّادِسَةِ | 90 |
| S0462L02U02 | حاربوا (they fought; only حارَبَ is taught) | she said they fought in Italy | she said my grandfather fought in Italy | قالَتْ إِنَّ جَدّي حارَبَ في إِيطاليا | 76 |
| S0470L02U02 | يتسلق (he climbs; only تَتَسَلَّقَ "you" is taught) | she asked how high he wants to climb | she asked how high you want to climb | سَأَلَتْ إِلى أَيِّ ارْتِفاعٍ تُريدُ أَنْ تَتَسَلَّقَ | 89 |
| S0499L02U05 | يفتح (he opens; only نَفْتَحَ and تَفْتَحَ are taught) | he needs to open the door inside | maybe we need to open the door now | رُبَّما نَحْتاجُ أَنْ نَفْتَحَ البابَ الآنَ | 77 |
| S0589L01U05 | تبقى (she stays; only نَبْقى "we" is taught, at seed 403) | she told me she wanted to stay here | she told me she wanted us to stay here | أَخْبَرَتْني أَنَّها تُريدُ أَنْ نَبْقى هُنا | 82 |
| S0595L01U04 | تستلقي (you lie down; only أَسْتَلْقِيَ "I" is taught) | do you need to lie down now? | do I need to lie down now? | هَلْ أَحْتاجُ أَنْ أَسْتَلْقِيَ الآنَ؟ | 64 |
| S0661L02U03 | تفعلوا (after أَنْ; only تَفْعَلونَ is taught) | you all can do something for me | you're all doing something for me | أَنْتُمْ تَفْعَلونَ شَيْئاً لي | 63 |
| S0661L02U05 | تفعلوا | do you all want to do that? | are you all doing that? | هَلْ تَفْعَلونَ ذلِكَ؟ | 45 |
| S0662L01B03 | تتكلموه (after أَنْ; only تَتَكَلَّمونَهُ is taught) | can you all speak it? | do you all speak it? | هَلْ تَتَكَلَّمونَهُ؟ | 41 |
| S0662L01U02 | تتكلموه | do you all want to speak it? | do you all speak it well? | هَلْ تَتَكَلَّمونَهُ جَيِّداً؟ | 55 |
| S0662L01U03 | تتكلموه | you all can speak it very well | you all speak it very well | تَتَكَلَّمونَهُ جَيِّداً جِدّاً | 57 |
| S0662L01U04 | تتكلموه | she asked if you all can speak it | she asked if you all speak it | سَأَلَتْ هَلْ تَتَكَلَّمونَهُ | 58 |
| S0664L01U05 | تكونوا (after أَنْ; never taught) | I hope you all are ready | I hope you all are ready | أَرْجو أَنَّكُمْ مُسْتَعِدّونَ | 54 |

Grammar notes:
- After أَنَّ / إِنَّ the predicate stays nominative (مُسْتَعِدّونَ). I used إِنَّ after قالَتْ, which is the standard construction. أَنْ + subjunctive appears only where the course already teaches that exact form (يَعودَ, تَتَسَلَّقَ, نَفْتَحَ, نَبْقى, أَسْتَلْقِيَ).
- يُريدونَ أَنْ يَعودَ = "they want him to come back". The subject switches, so the verb is singular.
- أَنَّكُمْ (S0664) is أَنَّ + ـكُمْ. Both are taught: أَنَّكَ at seed 63, and ـكُمْ in يُمْكِنُكُمْ at seed 662. This is the same attached-ending reading used to dismiss flags above.
- The English was kept as close to the old row as possible. The known side was not re-run through a checker.

## Total characters (estimated)

About **1,160 characters**: 1,036 for C, plus 68 and up to about 60 for B, plus 0 for the 5 rehomes. This is an upper bound from text length: the Arabic is counted with its vowel marks, and the render route checks the clip library first. Target voices follow the course's live settings (card 1 named Cartesia Maryam and Hassan); English is Tom-006.

## Side findings (not untaught words; outside card 6, listed so they are not lost)

- S0065L03U03 "help **your** friends" / أَصْدِقائي (**my** friends): the two sides disagree.
- Wrong first vowel, which TTS will read aloud: S0136L04U03 and S0147L02U02 تَساعِدَ → تُساعِدَ; S0148L02U03 أَساعِدَ → أُساعِدَ.
- S0090L02U03 لِأَنَّ الأَمْرَ رائِعاً: after أَنَّ this should be رائِعٌ.
- S0662L01 U8 أَرْجو أَنْ يُمْكِنُكُمْ تَتَكَلَّمونَهُ is ungrammatical (أَنْ before an indicative verb, and no أَنْ before تَتَكَلَّمونَهُ).
- S0170L01U07 ما تحتاجه لأن تقوله: this should be ما تحتاج أن تقوله.
- S0410L01 U7 and U8 use بَعْضِنا, not the LEGO بَعْضِهِمْ (P17).
- S0521L03's LEGO «إِلى البَقاءِ» does not match its seed «أَنْ نَبْقى» (L26).
- S0034L02's LEGO «هادئ» is unvowelled while its seed says هادِئاً. Rows are fine under K8, but the LEGO could match its seed.
- S0090L02U06 is a second copy of seed 90's sentence; S0090L03 U7 already plays it (a duplicate, not untaught).

## Gaps

- The normaliser and checks are small helpers that read the dump file only. They are not committed tools.
- Grammar was checked against standard MSA rules (best effort, no native-speaker hold).
- Rows changed after 03:30Z today are not seen. #304·AO (card 1, silent fill) is adding audio to ara_for_eng today, but it does not change text. The apply job should re-read each row before writing it.

## Appendix: the 189 dismissed rows, by word

| Word | Rows | Why dismissed | Taught at | Row ids |
|---|---|---|---|---|
| أمارس | 15 | taught as a component tile (the scanner reads LEGO targets only) | S0005L01 tile «أُمارِسُ» = I practise | S0005L02U02, S0005L02U03, S0011L01U04, S0012L01U03, S0013L01U03, S0013L02U03, S0020L01U05, S0022L01U04, S0051L01U03, S0052L03U05, S0056L02U02, S0059L02U01, S0062L02U02, S0118L01U03, S0119L01U05 |
| هادئا | 16 | case ending only (tanween), K8 | S0034L02 «هادئ» (rows say هادِئاً: case ending only) | S0034L02B02, S0034L02B03, S0034L02U01, S0034L02U02, S0034L02U03, S0034L02U04, S0034L03B02, S0034L03B03, S0034L03U01, S0034L03U02, S0034L03U03, S0034L03U04, S0034L03U05, S0069L01U05, S0069L02U03, S0069L04U03 |
| تساعد | 24 | taught as a component tile (the scanner reads LEGO targets only) | S0063L01 tile «تُساعِدُ» = you help | S0065L03U03, S0136L04U03, S0147L02U02, S0176L02U01, S0177L01U05, S0181L01U01, S0203L01U01, S0203L01U05, S0204L01B02, S0204L01U02, S0204L03U04, S0236L02B03, S0236L02U05, S0238L01U01, S0246L01U03, S0305L01U03, S0305L01U05, S0306L01U06, S0491L01U01, S0491L01U02, S0604L01B02, S0604L01U01, S0604L01U05, S0606L01U06 |
| لأن | 19 | taught as a component tile (the scanner reads LEGO targets only) | S0022L01 tile «لِأَنَّ» = because | S0076L02U02, S0090L02U03, S0094L01U05, S0094L05U05, S0103L01U01, S0122L04U03, S0123L01U05, S0123L02U05, S0126L03U05, S0139L01U05, S0149L01U03, S0155L02U05, S0170L01U07, S0273L01U05, S0277L01U04, S0277L01U05, S0455L02U02, S0455L03U01, S0548L02U06 |
| فذٰلك | 1 | attached prefix/suffix on a taught word | ذلك [ف-] taught S0037L01 «بَدَأْتُ أُفَكِّرُ في ذٰلِكَ» | S0090L02U06 |
| سيكون | 1 | attached prefix/suffix on a taught word | يكون [س-] taught S0034L01 «لا يُريدُ أَنْ يَكونَ» | S0090L02U06 |
| الذهاب | 25 | taught as a component tile (the scanner reads LEGO targets only) | S0025L02 tile «الذَّهاب» = to go | S0095L01U01, S0095L01U03, S0095L01U04, S0095L01U05, S0097L01B02, S0097L02U03, S0097L02U04, S0099L01U01, S0103L01U04, S0105L01U01, S0105L02U02, S0118L01U05, S0372L01U04, S0378L02U07, S0379L01U06, S0379L01U09, S0379L01U11, S0416L01U01, S0416L01U02, S0545L03U03, S0559L01U06, S0559L01U08, S0668L01U01, S0668L01U06, S0668L01U07 |
| اكتشاف | 3 | taught as a component tile (the scanner reads LEGO targets only) | S0101L02 tile «اكْتِشافِ» = discovering | S0102L01U04, S0103L02U03, S0162L01U09 |
| لنتعلم | 1 | attached prefix/suffix on a taught word | نتعلم [ل-] taught S0109L01 «نَتَعَلَّمَ» | S0109L02U06 |
| كأن | 3 | taught as a component tile (the scanner reads LEGO targets only) | S0026L03 tile «كَأَنَّ» = as if | S0114L01U02, S0114L02U01, S0114L02U05 |
| أرى | 8 | taught as a component tile (the scanner reads LEGO targets only) | S0127L02 tile «أَرى» = I see | S0140L01B03, S0140L01U01, S0140L01U02, S0148L02U04, S0164L01U04, S0216L01B04, S0488L01U07, S0567L01U04 |
| أساعد | 8 | taught as a component tile (the scanner reads LEGO targets only) | S0062L01 tile «أُساعِدُ» = I help | S0148L02U03, S0168L03B02, S0176L02U05, S0193L01B03, S0206L01U01, S0237L01B02, S0237L01U05, S0501L01U02 |
| الفكرة | 5 | taught as a component tile (the scanner reads LEGO targets only) | S0196L02 tile «الفكرة» = the idea | S0202L02U02, S0247L01U04, S0272L01U02, S0346L02U05, S0346L03U05 |
| صديقة | 6 | taught as a component tile (the scanner reads LEGO targets only) | S0136L05 tile «صَديقَة» = friend | S0266L02U01, S0284L01B02, S0284L01U01, S0284L01U03, S0285L01U02, S0290L01U02 |
| أتصل | 2 | taught as a component tile (the scanner reads LEGO targets only) | S0294L02 tile «أتصل» = I call | S0296L01U03, S0528L01B03 |
| تعرفهم | 1 | attached prefix/suffix on a taught word | تعرف [-هم] taught S0017L03 «تَعْرِفُ» | S0302L01U06 |
| إننا | 12 | vowel/hamza spelling only | S0200L05 «أننا» | S0401L02U02, S0402L02U03, S0404L03U03, S0405L03U02, S0407L02U05, S0411L03B03, S0412L04U05, S0412L05U04, S0413L02U02, S0413L02U05, S0413L03U01, S0413L04U04 |
| بعضنا | 2 | attached prefix/suffix on a taught word | بعض [-نا] taught S0190L02 «بعض الأسئلة» | S0410L01U03, S0410L01U04 |
| بالفوز | 13 | attached prefix/suffix on a taught word | فوز [بال-] taught S0412L01 «الفَوْزِ» | S0412L04B02, S0412L04U01, S0412L04U02, S0412L04U03, S0412L04U04, S0412L04U05, S0412L04B04, S0412L05B02, S0412L05U01, S0412L05U02, S0412L05U03, S0412L05U04, S0412L05U05 |
| الأحمر | 4 | attached prefix/suffix on a taught word | احمر [ال-] taught S0414L02 «أَحْمَرَ» | S0414L02U01, S0414L02U04, S0414L02U05, S0414L03U05 |
| نبيذا | 3 | case ending only (tanween), K8 | S0414L03 «نَبيذٍ» (rows say نَبيذاً: case ending only) | S0414L03U02, S0414L03U03, S0414L03U04 |
| النبيذ | 1 | attached prefix/suffix on a taught word | نبيذ [ال-] taught S0414L03 «نَبيذٍ» | S0414L03U05 |
| أسئلة | 1 | taught as a component tile (the scanner reads LEGO targets only) | S0190L02 tile «أسئلة» = questions | S0423L01U03 |
| قالوه | 1 | attached prefix/suffix on a taught word | قالوا [-ه(+wiqaya alef)] taught S0449L01 «قالوا» | S0451L01U01 |
| التفكير | 1 | attached prefix/suffix on a taught word | تفكير [ال-] taught S0475L02 «لِلتَّفْكيرِ في الاِنْتِظارِ» | S0475L02B02 |
| الداخل | 5 | attached prefix/suffix on a taught word | داخل [ال-] taught S0498L02 «داخِلَ» | S0498L02B02, S0498L02B03, S0498L02U04, S0498L02U05, S0500L01U03 |
| نغلق | 3 | attached prefix/suffix on a taught word | S0499L03 «وَنُغْلِقَ النّافِذَةَ» (و + نغلق) | S0499L03U03, S0499L03U04, S0499L03U05 |
| إيقاف | 1 | attached prefix/suffix on a taught word | S0510L02 «لِإِيقافِ» (لِ + إيقاف) | S0510L02U03 |
| أنهما | 1 | attached prefix/suffix on a taught word | أَنَّ taught S0047L02 «لِأَنَّني أَظُنُّ أَنَّ»; ـهُما taught S0356L02 «عِنْدَهُما» | S0516L01U03 |
| أعرفها | 1 | attached prefix/suffix on a taught word | اعرف [-ها] taught S0045L01 «لا أَحْتاجُ أَنْ أَعْرِفَ» | S0573L02B03 |
| ترى | 5 | taught as a component tile (the scanner reads LEGO targets only) | S0584L03 tile «تَرى» = you see | S0585L01U01, S0585L01U05, S0585L01U06, S0594L01B02, S0661L02U02 |
| نعيش | 1 | taught as a component tile (the scanner reads LEGO targets only) | S0603L02 tile «نَعيشَ» = to live | S0614L01U05 |


## Decision

**Apply the 21-row fix: 5 rehomes, the seed 228 debut, and 15 rewordings, about 1,160 characters? I recommend Y.** Every row in the list is a real P1 fault. None of the 189 good rows is touched.
