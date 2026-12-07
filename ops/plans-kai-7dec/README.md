# ops/plans-kai-7dec — Kai's 7 Dec content plans (PLAN ONLY, nothing applied)

Plans for Kai's yes/no answers, one family at a time. Each plan is read from the nightly QA copy, never live, using the committed `ops/paid-cleanup-scan-447/copy-read.cjs`. Every plan row records the copy text, and the apply job HOLDS any row whose live text has drifted. Char figures are upper bounds; the library has not been checked.

- `ara_lb_for_eng-plan.*` — "again" (تاني) + أنا, cs #314. Lives on branch `cs/314-plan-ara-lb-for-eng-again-lego-c`.
- `kor_for_eng-plan.md` / `.json` — stray 교회가 (62 BUILD rows, seeds 568–667) + 선생님을 as subject, cs #327. Copy `ssi_copy_20261207t033000z`.
  `kor_for_eng-rows.tsv` is the hand-written decision source, one row per line: family, row id, action, new known, new target, reason. The .md/.json were generated from it plus the copy dump; nothing in them is applied (`"applied": false`).
