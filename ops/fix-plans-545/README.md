# ops/fix-plans-545 — row-by-row FIX PLANS for glg / hrv / hin / pol before their 301-668 text builds (cs #545, 7 Dec 2026)

READ-ONLY. Nothing here is applied, rendered or written to any database. One published plan per course; Kai rules Y/N per course.

## Data
- Copy: `ssi_copy_20261207t033000z`, built 2026-12-07T03:40:16Z (nightly QA copy). Every plan says so.
- Per-course dump (made by the committed scanner `tools/nightly-course-scan/scan.cjs` from that copy, run unchanged):
  `~/ssi-evidence/ssi-dashboard-v7/ops/nightly-course-scan/ssi_copy_20261207t033000z/<course>.dump.json`
  (+ `.hits.json` detector candidates, `.sheet.md` reading sheet). Shape: `seeds[] {n, known, target, status, legos[] {id, idx, type, is_new, known, target, phrases[] {id, pos, type, known, target, ka, t1, t2}}}`.
  `ka` = known-audio id, `t1`/`t2` = the two target-voice audio ids.
- Analysing the dump FILE offline is fine; nothing new touches a database (HARD RULE 2026-10-14). If a fact is not in the
  dump and no committed tool reads it, it is an EXPLICIT GAP in the plan.

## Shared conventions (all four plans use the same)
- Character cost (Cartesia, counted, never rendered/dry-run), only for seeds 1-300 rows whose clip ids are present:
  known side changed and `ka` present → len(new known); target side changed → len(new target) × number of present
  target voices (`t1`,`t2`). New rows (e.g. a new LEGO debut/build/use) at seeds 1-300 → known + 2× target.
  Deleted rows → 0. Seeds 301-668 → "0, build-time".
- Order: biggest win (rows fixed per change) first. Summary table on top: items, rows touched, chars.
- Canon = `course-methodology-canon.md` (repo root). Known / target / seed, never "source".
- Rulings already made (do not re-ask): LEGO follows the seed; untaught word → LEGO at the earliest seed whose sentence has it;
  same English for two target words decided per pair (merge / differentiate / keep+context), never invent English by
  default; "?" twins merge only if both sides match; no native-speaker holds, cite online sources per fix.

## Lessons from hin (apply to every course)
- The scan dump walks practice ROWS: a LEGO with zero rows is invisible to it ("never taught" may be a LEGO with no rows -
  hin S0001L01). Confirm on the full dump (course_legos) before planning a new LEGO.
- Intro clips SAY the known gloss ("The Hindi for: 'yest' …"): a known re-gloss costs the whole new intro text too.
- Knock-on: rows that still use a word a re-cut/delete removes, counted only before the next LEGO that teaches it.

## Plans
| course | plan url | items | rows | chars |
|---|---|---|---|---|
| hin_for_eng | https://watson.saysomethingin.app/k/E6zwM4oa-6VP7SnfzjiSRE/d/70a71385 | 240 | 506 (+252 knock-on) | 6,514 (≤ 17,644 with knock-on) |
| pol_for_eng | https://watson.saysomethingin.app/k/woPoBNsdZMFOMuBTAPCkXC/d/73687569 | 181 | 232 (+9 knock-on) | 2,942 (≤ 3,824 with knock-on) |
| glg_for_eng | not made yet: #545 stopped at the link-length limit, and the load hold (Tom 7 Dec 15:19Z) allows no successor job. Resume: dump from the QA copy with tools/course-optimization/course-dump-readonly-2026-10-14.cjs, then run tools/chk2.py → write dec_<c>.tsv + cfg_<c>.json (format: pol/) → tools/calc2.py → tools/gen2.py | | | |
| hrv_for_eng | not made yet: #545 stopped at the link-length limit, and the load hold (Tom 7 Dec 15:19Z) allows no successor job. Resume: dump from the QA copy with tools/course-optimization/course-dump-readonly-2026-10-14.cjs, then run tools/chk2.py → write dec_<c>.tsv + cfg_<c>.json (format: pol/) → tools/calc2.py → tools/gen2.py | | | |
