# Tamil (tam_for_eng) pass 4 — fix plan, one Y/N per family

**Cost first.** No extra LLM or TTS spend. The scan is a deterministic script plus one reader (this job's single session). Nothing touches Popty, the database or audio. Every change below is a **proposal** in a dry-run file (`seeds-2026-12-16-pass4-proposed.json`, `changes4.json`).

**Already clean (no action):** the 8-syllable cap and tiling pass on all 668 seeds. The 12 accepted clashes and your kinship ruling are untouched. Pass 1–3 fixes are not re-proposed.

84 changes in total. 13 seeds change their Tamil (mostly reorders); 28 change their English.

---

### A. "…" gaps in a known prompt (L35, hard rule) — 53 seeds
**What:** a LEGO glossed like "she … to move" has a hole in it, which L35 forbids. 74 gapped LEGOs → 9 remain (the 7 seeds in A-held).
**Fix by:** splitting (27), merging into a piece that still fits 8 syllables (6), rewording the English with the seed's own words (13), or reordering the Tamil (6).
- 319 *She needs to move to a different country*: `அவா மாறிப்போக = she … to move` → `அவா = she · மாறிப்போக = to move`
- 620 *It's a ~~very~~ long time since we last saw each other*: `சரியான` drops, giving `கன காலம் ஆச்சுது = it's a long time`. **This loses "very".**
- 34 *He doesn't want to be quiet when ~~other~~ people are here*: `ஆக்கள் இஞ்சை இருக்கேக்கை = when people are here`. **This loses "other".**

**A: Y/N?**

### A-held. Gaps with no clean fix — 7 seeds (485, 501, 524, 573, 587, 599, 614)
Every fix would break 8 syllables or the meaning. The default is to leave these for the builder.
**Leave them: Y/N?**

### B. Tags in glosses — 3 kinship seeds (284, 316, 332)
**What:** `நண்பரை = friend (object)`. Brackets in a gloss are diagnosis, not English. The gloss alone changes to `friend`; the kinship words stay exactly as you ruled.
**B: Y/N?**

### C. எண்டு glossed "that" when the English has no "that" — 19 fixed, 16 held
**Questions:** எண்டு rides with its verb. 12 *I wouldn't like to guess what's going to happen tomorrow*: `எண்டு · ஊகிக்க` → `எண்டு ஊகிக்க = to guess`.
**Statements:** the English gains "that". 185 *I think **that** you left them at work*; 421 *they already know **that** he's getting weak*.
**Watch:** 123 becomes *I think that that's a good idea*. It is correct but clunky; say if you want it held.
**Held, unchanged:** 56, 57, 70, 76, 170, 208, 222, 263, 290, 317, 404, 492, 561, 569, 581, 601 (every fix opened a new clash or read wrong).
**C: Y/N?**

### D. Indian/standard form → Jaffna — 2 seeds (NATIVE CHECK)
510 `தேடி போயிட்டா` → `தேடி போட்டா` (*she's gone to look for*); 517 `போயிட்டினம்` → `போட்டினம்` (*they left*).
**D: Y/N?**

### E. Syllable counts written wrong — seeds 233, 284 and 594 (pass-3 kinship edits)
These are bookkeeping fixes only: the stated count is restated to the real count. No words change.
**E: Y/N?**

### F. Bare "to" in a gloss where the seed has none — 6 seeds (10, 62, 98, 99, 403, 534)
10 *I'm not sure if I can remember…*: `ஞாபகம் வைச்சிருக்க = to remember` → `= remember`.
**F: Y/N?**

### G. (Optional, default N) Early words with two meanings (K24)
43 Tamil words carry two glosses in the first 60 seeds: கெதியாய் quickly/soon (seeds 20/23), போக to go/to leave (26/139), இன்னும் yet/still, தெரிய to know/to seem. I propose nothing; this is your call.
**Open G: Y/N?**
