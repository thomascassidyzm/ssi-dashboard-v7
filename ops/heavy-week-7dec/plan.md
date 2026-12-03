# Heavy week from Sun 6 Dec: courses to take from 300 to 668, accounts, nightly scans

*Read-only plan, measured 3 Dec 2026 from the nightly QA copy (built 03:42Z today) and Popty. Nothing has been built, rendered or changed.*

**What the week can do.** 52 beta or live courses (and 11 drafts) stop at about seed 300. Popty's course builder can now extend any of them to 668 with the same route the Slovak build used, so no new tooling is needed. The Slovak build managed **about 21 seeds an hour** when it was running, so one course takes **about 18 hours**. With the weekly pace guard's pauses it took up to 2 days. The database rule allows **at most 3 builds at once**. I suggest **2 at a time**, which keeps one writer free for your daily fixes. That gives about **14 courses by Sat 12 Dec** if your accounts last (see "Accounts" below). Building costs **0 audio characters**. Audio is a separate Y for each course, at about **330k–920k characters per course**. Only about **one course's audio fits in a day** under the 1M daily cap, and about 5.8M Cartesia characters are left this cycle. So the audio for roughly the first 8–10 courses lands this cycle and the rest waits for the reset.

**Two things true of every line:**
- Seeds 1–300 of every course here were recorded in **Azure** voices. Where Popty now casts a **Cartesia** voice, seeds 301+ would come out in a different voice from 1–300. You said 1 Dec that mixing is OK for now. Re-voicing 1–300 to match roughly doubles that course's audio.
- Character figures are **upper estimates**: each course's own seeds 1–300 (distinct target texts × 2 voices + English known), averaged per seed and multiplied by 368. Library reuse of English known clips would lower them.

## Courses — answer Y or N per line

0. **Slovak (slk_for_eng)**: finish the build already running, 500 → 668. Stopped at 12:40Z today and won't restart by itself. 0 chars to build; **no Slovak voices are cast**, so there's no audio until they are. About 5–8 h. **Sun 6 Dec evening.**
1. **Bengali for English speakers (ben_for_eng)**, LIVE: 300 → 668 · audio ~509k (all Cartesia) · ~18 h · voice changes at 301 (Azure → Cartesia) · build **Sun 6 eve**, audio **Tue 8**
2. **Galician for English speakers (glg_for_eng)**, LIVE: 300 → 668 · audio ~441k (target voices Azure 289k, no Cartesia Galician voice cast) · ~18 h · none · build **Sun 6 eve**, audio **Wed 9**
3. **Croatian for English speakers (hrv_for_eng)**, LIVE: 300 → 668 · ~590k · ~18 h · voice change at 301; in August you said you'd rather Croatian wasn't raised unprompted, so say Y only if that has changed · build **Mon 7**, audio **Thu 10**
4. **Hindi for English speakers (hin_for_eng)**: 300 → 668 · ~400k · ~18 h · voice change at 301; Shuchita reads new Hindi · build **Mon 7**, audio **Fri 11**
5. **Polish for English speakers (pol_for_eng)**: 300 → 668 · ~603k · ~18 h · voice change at 301; 10 of seeds 1–300 have no practice · build **Tue 8**, audio **Sat 12**
6. **Russian for English speakers (rus_for_eng)**: 300 → 668 · ~506k · ~18 h · voice change at 301 · build **Tue 8**, audio **Sun 13**
7. **Turkish for English speakers (tur_for_eng)**: 300 → 668 · ~923k (largest; a whole day's cap on its own) · ~18 h · voice change at 301 · build **Wed 9**, audio after the Cartesia reset
8. **Ukrainian for English speakers (ukr_for_eng)**: 300 → 668 · ~558k · ~18 h · voice change at 301; **37 of seeds 1–300 have no practice** · build **Wed 9**, audio **Mon 14**
9. **Dutch for English speakers (nld_for_eng)**: 300 → 668 · ~391k · ~18 h · voice change at 301; **39 of seeds 1–300 have no practice** · build **Thu 10**, audio **Tue 15**
10. **Swedish for English speakers (swe_for_eng)**: 300 → 668 · ~434k · ~18 h · voice change at 301 · build **Thu 10**, audio after the reset
11. **Hebrew for English speakers (heb_for_eng)**: 300 → 668 · ~479k · ~18 h · voice change at 301 · build **Fri 11**, audio after the reset
12. **Czech for English speakers (ces_for_eng)**: 300 → 668 · ~497k · ~18 h · voice change at 301 · build **Fri 11**, audio after the reset
13. **Romanian for English speakers (ron_for_eng)**: 300 → 668 · ~574k · ~18 h · voice change at 301; 12 of seeds 1–300 have no practice · build **Sat 12**, audio after the reset
14. **Hungarian for English speakers (hun_for_eng)**: 300 → 668 · ~333k · ~18 h · voice change at 301 · build **Sat 12**, audio after the reset

**If the pace guard allows more, in this order (no day yet; all 300 → 668, ~18 h each):**

15. Thai (tha_for_eng) ~368k · voice change at 301
16. Danish (dan_for_eng) ~454k · voice change at 301
17. Norwegian (nor_for_eng) ~396k · voice change at 301
18. Bulgarian (bul_for_eng) ~371k · voice change at 301
19. Greek (ell_for_eng) ~768k · Azure only (no Cartesia Greek voice cast)
20. Persian (fas_for_eng) ~473k · Azure only
21. Catalan (cat_for_eng) ~443k · Azure only
22. Serbian (srp_for_eng) ~392k · Azure only
23. Estonian (est_for_eng) ~400k · Azure only
24. Latvian (lav_for_eng) ~449k · Azure only
25. Lithuanian (lit_for_eng) ~468k · Azure only
26. Icelandic (isl_for_eng) ~442k · Azure only
27. Swahili (swa_for_eng) ~473k · Azure only
28. Nepali (nep_for_eng) ~576k · Azure only
29. Basque (eus_for_eng) ~585k · Azure only
30. Afrikaans (afr_for_eng) 304 → 668 · ~406k · Azure only
31. Armenian (hye_for_eng) ~411k · Azure only; in October seeds 301–668 had no translation yet (not re-checked)
32. English for French / Italian / German / Portuguese / Arabic / Korean / Chinese / Japanese speakers (eng_for_fra, eng_for_ita, eng_for_deu, eng_for_por, eng_for_ara, eng_for_kor, eng_for_zho, eng_for_jpn): eight lines, ~450k–1,006k each (Japanese is the largest at ~1M). The known side is not English, so the builder's known-language checks are less proven here
33. English for Spanish speakers (eng_for_spa): 326 → 668 · ~564k
34. German / French for Japanese and Chinese speakers (deu_for_jpn, deu_for_zho, fra_for_jpn, fra_for_zho) ~359k–477k each; Chinese for Japanese speakers (zho_for_jpn) **55 of seeds 1–300 have no practice**, fix those first
35. Catalan / Basque for Spanish speakers (cat_for_spa, eus_for_spa) ~682k / ~509k · Azure only
36. **Hold:** Italian and Spanish for Japanese and Chinese speakers (ita_for_jpn, ita_for_zho, spa_for_jpn, spa_for_zho). Fixes are still being applied to their 1–300, so extend after they settle. **Hold:** Irish (gle_for_eng, ~1.58M, the Irish rulings are open). **Not this week:** draft courses with no voices cast (Breton for French, Cornish, Min Nan, Yoruba, Scottish Gaelic, Western Armenian, Maltese, Irish v2 / Connacht, Portuguese for Japanese, Welsh for Yoruba).

## Accounts (updated 3 Dec 13:30Z)

**Which account pays is set by the rules, not by a pin.** There are two kinds of work:
- **The course builds** (the numbered lines above) run inside Popty. By Tom's standing rule, Popty uses **claude@ and kai-gmail only** and paces itself across the week. Nothing moves them to another account. So the builds already land on your own two accounts, as you wanted for this week.
- **Everything else** (the nightly scan workers, fix jobs and the Slovak tidy-up) is dispatched from the surface. Since 24 Nov those jobs float across all six Claude accounts, with **no per-person pins**. The allocator sends new work to the pool that resets soonest, steered only by Tom's 10/7/4/1 ratings. **From Aran's Watson, 3 Dec 13:02Z.**

| Account | Who it serves next week | Left / resets | Source |
|---|---|---|---|
| kai-gmail | Your builds (always) + floating jobs | not readable by this job; your pool resets Sun ~10–11 UK | your word, 19 Nov |
| claude@ | Your builds (always) + floating jobs; counts as full at 85% (Aran's trial) | not readable by this job | — |
| Your one-off reset | — | **expires 10 Dec** | your word |
| mac.com (Tom's) | Floating jobs | **99% left, resets Wed 9 Dec 05:00Z**, ~90% likely to go unspent | Tom's Watson, 13:02Z (claim) |
| hey.com (Tom's) | Floating jobs | 61% left, resets Mon 7 Dec 20:00Z; Tom expects to use it | Tom's Watson (claim) |
| Codex (Tom's) | Self-contained mechanical work in the cloud | ~93% left, resets ~12 Dec | Tom's Watson (claim) |
| iCloud, gmail (Tom's) | — | full or nearly empty | Tom's Watson (claim) |

**Checked against the live gauges:** this job can see that all six accounts are signed in and none is blocked or benched. The surface showed it **no percentages or reset times** for any account, so none of the figures above could be confirmed. They are the two Watsons' word.

**Do the two clash with your wish?** Only partly. Your builds stay on kai-gmail / claude@ by rule, which is what you wanted. The floating jobs will drift onto mac.com Mon 7–Wed 9 Dec. **Any spend on Tom's accounts (mac.com, hey.com, Codex) needs Tom's yes, not yours.** So the scan nights and fix jobs in that window are **marked for Tom**. The builds can't use the mac.com window unless Tom changes the Popty rule, and that is his call too.

**The Mon 7–Wed 9 window.** Builds 1–8 above (Bengali through Ukrainian) fall Sun 6 eve–Wed 9 and run on your accounts. They pace at most 10 points ahead of each account's share of the week, roughly 54% by Wed midday, and last week the Slovak build alone hit that limit in about a day. The 9-a-night scans on Sun 6, Mon 7 and Tue 8 would draw on mac.com through the allocator: **Tom's yes needed.** Whether spending your one-off reset also resets the pace clock could not be checked.

**Codex-suitable mechanical pieces (Codex is Tom's: Tom's yes needed; each is a small code change, landed on Popty main like any other):**
- Stop the builder's "dry run" start from raising a course's seed count (a one-line ordering fix in the builder, plus its test).
- Add a read-only mode to the QA-copy reader that lists which of seeds 301–668 already have a translation. That closes the translation gap below before the builds start.
- Fix two scan detector false alarms already found: Spanish-for-Japanese seed 1 "quiero", and the Italian family-7 twins flag.

**Your question:** builds on your two accounts, scan and fix workers floating onto Tom's mac.com if Tom says yes. Is that split fine? **Y** = fine. **N** = keep everything on kai-gmail / claude@ and slow the scans to fit.

**Daily limits that bind the plan:** at most 3 writers to the live database (2 builds + 1 for your fixes); the load governor slows any writer when learners are busy; audio is capped at 1,000,000 characters a day (Azure 500,000). Today so far: 15,546 characters. Cartesia this cycle: 2,211,565 of 8,000,000 used, **5,788,435 left**. Popty says the cycle started 23 Nov; you remember the 26th. Not verified.

## Nightly scans: 9 courses a night (3 night workers instead of 1)

The scans read only the QA copy: **0 writers, 0 characters**. Any fix a scan finds is its own Y. Each night worker takes 30–45 min for 3 courses. Each course is scanned **the night before its build**, so faults in 1–300 are found before 368 more seeds are built on them. The current queue runs 3 a night up to Sun 6 Dec. These are proposals; nothing has been changed:

- **Sat 5 Dec** (6): jpn_for_eng, kor_for_eng, ara_lb_for_eng as already planned, **plus** ben, glg, hrv
- **Sun 6 Dec** (9) *(floats onto Tom's accounts, Tom's yes needed)*: zho_for_gle, zho_for_hin, zho_for_jpn + hin, pol, rus, tur, ukr, nld
- **Mon 7 Dec** (9) *(Tom's yes needed)*: swe, heb, ces, ron, hun, tha, dan, nor, bul
- **Tue 8 Dec** (9) *(Tom's yes needed)*: zho_for_tam + English for Gujarati, Hindi, Kannada, Marathi, Punjabi, Tamil, Telugu, Urdu speakers
- **Wed 9 Dec** (9): por_for_eng + English for Arabic, German, French, Italian, Japanese, Korean, Portuguese, Sinhala speakers
- **Thu 10 Dec** (9): English for Spanish and Chinese speakers, por_br, cym_n, cym_s, cym_anthem_for_jpn, fin, afr, cat
- **Fri 11 Dec** (9): cat_for_spa, ell, est, eus, eus_for_spa, fas, gle, hye, isl
- **Sat 12 Dec** (5): lav, lit, nep, srp, swa. **The whole queue is then done.**

That moves the courses being extended ahead of some paid courses in the queue. Welsh still comes after the other paid courses. It also means up to 9 tables in your room each morning.

## Gaps (could not be read; nothing here is a guess dressed as a fact)

- **Learner numbers:** no allowed route gives learners per course, so the order is live first, then beta, then by language reach (my judgement).
- **Account use and reset times:** the surface showed this job no percentages for any account. The mac.com / hey.com / Codex figures are Tom's Watson's word and could not be checked.
- **Aran's own answer** (as opposed to his Watson's) has not arrived yet.
- **Tokens per seed and per scan:** no record readable here. Build time comes from the Slovak build's saved-seed times; scan time comes from the night brief's 30–45 min budget.
- **Seeds 301–668 translations:** in October these courses already held draft translations for 301–668 (Armenian did not). Not re-checked today: the QA-copy reader only sees seeds that already have practice.
- **Learners seeing a half-built course:** whether the app shows seeds 301+ while a build is part-way through was not checked.
- **For whoever starts the builds:** the builder's "dry run" start still raises the course's seed count to 668, so don't use it as a harmless test.
