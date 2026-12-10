# spa_for_jpn — how much is still Azure (cs #705·AT, 10 Dec)

This census is read-only. It was taken with the committed `ops/voice-casting/azure-to-cartesia/azure-census.cjs`, run unchanged on the nightly QA copy `ssi_copy_20261210t033000z` (03:30Z today), against the cast from Popty's resolved voice-config. "Slots" are live pointers whose clip is Azure TTS. "Asks" are the distinct texts to render. "Chars" is what rendering them would cost in Cartesia.

| Role | Course cast | Azure voice now | Slots | Asks | Chars | Already in cast voice (link, 0 chars) |
|---|---|---|---|---|---|---|
| known (Japanese) | Cartesia Yuzuki | Shiori 7,789 · Mayu 2 | 7,791 | 7,285 | 103,725 | 2 |
| target1 (Spanish) | Cartesia Maite | Laia | 7,975 | 7,447 | 233,839 | 0 |
| target2 (Spanish) | Cartesia Thiago | Alvaro | 7,976 | 7,448 | 233,848 | 0 |
| presentation (Japanese) | **Azure Shiori (cast)** | Shiori | 610 | 610 | 17,037 | — |

**Moving known + target1 + target2 to their cast Cartesia voices would cost about 571,400 chars** (23,742 slots). That is more than half of one day's 1M budget, so it would need to be spread over several days.

**Presentation is not in scope as things stand.** The course's cast for presentation is Azure Shiori itself, so no Cartesia voice is cast for that role. Moving those 610 slots (17,037 chars) first needs a voice-config decision: which Cartesia voice should present.

Since the copy was taken, cs #705·AT has moved the 4 known slots S0029L03B02–B05 to Yuzuki (link event 973f84ca, 60 chars). Live known is therefore 7,787 slots and about 103,665 chars.

Nothing beyond those 4 slots was re-voiced. The per-text ask list is in `ops/705-spa-jpn-azure-51/census-qa-20261210.json` on branch cs/705-spa-for-jpn-azure-cartesia-51-se.
