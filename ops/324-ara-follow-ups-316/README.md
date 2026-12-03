# ops/324-ara-follow-ups-316 — ara_for_eng #316 follow-ups (cs #324, Kai YES 3 Dec 10:41Z grant)

## Pre-check (live, Popty script-view `live/S*.json`)
Texts and clip ids of S0211L01U07, S0664L01U05, S0228L01U06 matched #316's readback; nothing had changed since. **Finding:** the three rows' `decomposition` was `null` (not stale tiles): `reads.dry.json`. The recompute door with force still skips all three (SKIP_PARENT_UNLOCATABLE).

## Done
- **S0228L01U06 known**: rendered through `tools/audio/render.cjs` (course voice, `--approval` grant, no voiceId): clip **e37add28-a3cb-470b-af06-f4af0b4e8c0c**, 30 chars, render event 745f62fb (`render-real.json`). Linked with one audio.link, event **4ad4c24f** (`applied/link.applied.json`; undo restores 3124fc17). t1/t2 untouched. Azure clip 3124fc17 stays in the library, unlinked from this row.
- **Tiles** (phrase.update decomposition, expect null + the live text), event **41d68e4d** (`applied/tiles.applied.json`, undo_file named inside). 0 chars; tiles are word blocks naming LEGOs, no clips of their own. `tiles.cjs` is pure; it writes `tiles.batch.json`.
  - S0211L01U07: [S0211L01 «they told us that they» (salient)] [S0200L03 they want] [ghost أَنْ] [S0016L03 he comes back] [S0016L01 later]
  - S0228L01U06: [S0112L01 that] [S0226L01 the man] [S0228L01 he has just started (salient)] [ghost هُنا]
  - S0664L01U05: [S0149L01 I hope] [ghost أَنَّكُمْ] [ghost مُسْتَعِدّونَ]
- Read-back (`readback.dry.json`, `live/R*.json`): known slot is e37add28, t1/t2 unchanged, tiles as above.

## Best-effort calls
- Ghost tiles for words with no LEGO (أَنْ, هُنا, أَنَّكُمْ), as sibling rows do. مُسْتَعِدّونَ is a ghost: its only LEGO is S0664L01 (the whole question), which is not in this sentence; siblings of S0664L01 carry no tiles at all.
- ذٰلِكَ uses LEGO S0112L01 "that" (sibling S0228L01U03 left it a ghost). يَعودَ uses S0016L03 "he comes back" though the LEGO is يَعودُ (case vowel differs).
- decomposition_course_version 1998, as #316's recompute stamped.

## Gaps
- Voice not confirmed: render.cjs's answer names no voice and I would not query the DB by hand. It was asked for the course's cast English voice (no voiceId); Kai's ear on the listening page decides. UNHEARD.
