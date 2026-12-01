# cs #374 — Pod 1 231 switch: STOPPED before any spend (1 Dec ~18:00Z)

0 characters spent, 0 clips rendered, 0 links written, 0 pods switched.

## Why it stopped
The re-cost fits the cap: 69,349 chars upper bound for all 28 (`recost.md`). But `tools/pods/pod-switchover.cjs` (dry run, QA copy 1 Dec 03:30; raw output `switchover-dryrun-qa-copy.log`) REFUSES all 28. Most of the refusals are not about missing audio, so rendering now would pay for lines in pods that still could not go live.

### A. 18 courses: drafted target text (the switch is refused, and pod audio may not be rendered from these lines)
bul, cat, dan, ell, est, fas, heb, hye, lav, lit, nep, nor, pol, tha, tur, ukr, swa `_for_eng` (staged `unrecorded`) and `cat_for_spa` (`pod-1-231`) each have **100–129 target lines still marked draft** (about 2,080 lines in all). Policy: a drafted line renders only once a human edit or an INDEPENDENT verifier clears it. This job may not clear them, and nobody may clear them in Kai's name.
The same 17 `unrecorded` pods also carry, per course:
- 113–314 clips "voiced off the pod cast";
- 91–235 clips "whose text does not belong to their own row" (split arrays);
- 39–127 split slots inherited positionally from the old pod-1, for which the tool says run `repair-split-array-inheritance.cjs` first;
- a few dead audio ids.

The cost tool reads whole-turn slots only, so it counted these lines as "voiced ok". The re-cost is therefore LOW for these 17.

### B. 9 courses on `pod-1-231` with no drafts: eng_for_ara/hin/ita/kor/por/spa/zho, eus_for_spa, spa_for_jpn, zho_for_jpn
Each is blocked by:
1. **2 staged English lines differ from English's canonical pod text** (one pod text per language, Tom 2026-09-20). This is a text call: which wording wins.
2. **30 characters with no target voice in the pod cast.** The tool says run `pod1-percall-recast.cjs --pod=<course>:pod-1-231 --apply`.
3. On the QA copy, most have no audio linked yet. The sibling linker fills that for free, and live already shows eng_for_spa's 462 slots filled.

eng_for_spa (0 chars) also hits 4 same-voice exchange pairs on the English target side: men answering men, all in Tom-006, because English pod lines are Charlotte/Tom-006 only (r-2026-11-08). The cast gate and the English-voice ruling conflict there. Each refused pair needs either `--accept-uncast-pod` or a ruling.
It also has 1 duplicate sentence text across the two canons, which makes the progress migration a guess.

## What would unblock it
- **A:** an independent-verifier pass over the ~2,080 draft lines (17 languages + Catalan for cat_for_spa), then `repair-split-array-inheritance.cjs` + a split-array relink per pod. After that the audio cost needs re-measuring, because split pieces were not priced.
- **B:** pick the canonical wording for the 2 English lines, run `pod1-percall-recast` per pod, link from siblings, render the holes (≤ ~9.9k chars for the 9, per `recost.md`), then switch. eng_for_spa also needs a ruling on same-voice pairs in English pods.
