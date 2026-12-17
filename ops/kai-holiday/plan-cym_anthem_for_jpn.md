# Fix plan (read-only): cym_anthem_for_jpn — Welsh anthem for Japanese speakers

Kai holiday runner, stream (e), link 2 (#882). Nothing applied. Source: nightly copy `ssi_copy_20261217t033000z`
(built 17 Dec 04:11Z), via committed `tools/qa/daily-course-check.cjs` unchanged; plus Popty read-only GETs on :3470.

## What is wrong
The daily course check (copy only) finds exactly two problems estate-wide, both on this course:
1. **No voice for target1, target2.** Live `GET /api/courses/cym_anthem_for_jpn/voice-config`: target1/target2 voiceId empty
   (known/presentation = Azure ja-JP-ShioriNeural). `humanVoiceOnly: true`, and the Welsh recording policy casts no booth voice
   onto this course's target slots.
2. **Booths have no lines** — zero rows in `course_running_order` for this course, so no booth can read it.

## Why it matters
Course is `released`, new-app `beta` (reachable), 7 seeds, 653 clips (354 human: legacy_import 319, catrin_human 35;
299 TTS). Existing human target clips still play; the gap bites the moment any target clip needs re-recording or a seed changes —
nobody is cast and no booth shows the lines.

## Proposed fix (for Kai in January; all through Popty routes)
1. **Cast target voices.** `PATCH /api/courses/cym_anthem_for_jpn/voice-config/target1` and `/target2` — candidate: `catrin_human`
   (already 35 clips on this course). Which Welsh voices to cast is Kai's taste call (the 319 `legacy_import` clips have no named voice).
   No spend: human slots, no TTS.
2. **Give the booth its lines.** Populate the running order for the 7 seeds through the course editor (job #116·AK running-order
   route in `services/production-api.cjs`), not SQL.
3. **Check:** re-run `daily-course-check.cjs --print` on the next nightly copy — expect 0 problems.

## Cost / risk
No TTS, no LLM spend. Two voice-config writes + ~7 running-order rows. Reversible (previous voice-config is the JSON quoted above).

## Gaps
- The copy check timed out at 300 s after printing its result (governor "probe blind" throttling the census hook); the two
  problems above are its printed line, census part unread.
- Who should voice target1/target2 is not decided here (Kai's call).
