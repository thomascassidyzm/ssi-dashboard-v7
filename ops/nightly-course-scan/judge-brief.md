# Nightly course scan: BIG or NOT BIG? Judge the three Italian tables

Dispatched once by `cs-long-keep-nightly-scan-judge.timer` (armed by cs #387·AL, re-armed for Tue 1 Dec 09:00Z by cs #675·AL), or by the night runner once all three Italian tables are published. `dispatch.cjs judge` refuses to dispatch you while any of the three is unpublished. You run on watson-1 in the Popty repo.

## PURPOSE
The nightly read-only course scan (`ops/nightly-course-scan/`) scanned ita_for_eng, ita_for_jpn and ita_for_zho (planned 25 Nov; they actually ran from the night of 30 Nov) and is now PAUSED after them: `night-run.sh` scans nothing past the Italian courses unless `~/.cs-long/nightly-course-scan/CONTINUE` exists. You decide whether it resumes. Your verdict is the one thing that sets that flag. The scan resumes with jpn_for_eng and kor_for_eng (re-added 30 Nov), then Spanish, at 22:20 UTC on the night the flag appears. Kai reads your verdict.

Kai's words, verbatim (25 Nov): "If the italian scans don't turn up enough stuff, don't blindly run through everything else. But if there's anything big then it looks like it'll be worth it to scan"

## PRICE
One worker and well under an hour. You read three published tables and two docs, create or leave one flag file, and publish one doc. You make no DB reads, run no scans, no tests and no audio. watson-1 is shared with Kai's night writers and rebuild chains, so run nothing heavy and start or stop no unit except the waker described below.

## Step 1: find the three tables
- Read `~/.cs-long/nightly-course-scan/published.tsv` (tab-separated: date, course, url). You want the rows for ita_for_eng, ita_for_jpn and ita_for_zho, normally dated 2026-11-30 or 2026-12-01.
- Open each table url. If the public url is behind a login, fetch `http://localhost:4317/d/<id>` with your own `x-cs-conv` token.
- If any of the three is missing, look at the newest `~/.cs-long/nightly-course-scan/night-*.log`. The night worker may not have published yet, or the night may have been skipped. Do NOT poll. Arm ONE bounded waker that checks every 15 minutes and gives up at 15:00 UTC the same day, then end your turn. Its timeout branch must still wake you: `systemd-run --user --unit=cs-wake-ita-judge --slice=cs-workers.slice --setenv=CS_CONV_TOKEN bash -lc '<loop checking published.tsv for all three courses, 15 min apart, until 15:00 UTC> ; node ~/command-surface/tools/cs-wake-send.cjs <your own conversation id> "$CS_CONV_TOKEN" "$M"'`. Never put the token on the command line. If any table is still missing at the timeout, decide on the tables that exist and say exactly which were missing and why (quote the log line).

## Step 2: decide BIG or NOT BIG
- **BIG** means a defect family that a learner would notice across many served rows:
  - wrong word or wrong meaning
  - wrong language
  - grammar errors in target or known lines that learners hear
  - broken or silent audio
  - teaching delivered in the wrong order
- **NOT BIG** covers:
  - isolated one-offs
  - cosmetic punctuation
  - issues found only in unserved or draft rows
  - families an earlier fix already covers

  Check what is already fixed before counting a family as BIG:
  - "Every course fix since 1 Nov": https://watson-1.tail4968cb.ts.net/d/fa02bb53
  - ita_for_eng P2/P3/P4 applied + formal sir/madam scan: https://watson-1.tail4968cb.ts.net/d/52cad21a
- One BIG family in any of the three courses is enough to make the verdict BIG. That matches Kai's "if there's anything big".
- If a table row is about audio, the evidence is the served clip id exactly as the table states it. Never transcribe audio and never use Whisper.

## Step 3: act on the verdict (the flag only)
- **If BIG:** run `touch ~/.cs-long/nightly-course-scan/CONTINUE`, then confirm it with `ls -l`. Report why, with 3 to 5 concrete examples. Give each example's course, seed or LEGO id, the row text and what is wrong.
- **If NOT BIG:** leave the scan paused. Do not create the flag. Write a short summary for Kai. End it with the question "Resume the nightly scan? Y/N" and your recommendation.

## Hard limits
- **Never act on table rows.** You make no edits, no deletes and no renders, and you have no DB access at all. Hand-written code against the database is banned outright (Tom, job #384). Any fix needs Kai's Y/N first.
- Your report goes into this parent room only: no `toPerson`, no needs-you card.
- Do not change the scan queue, `scanned.txt`, `published.tsv` or any unit except the waker above.

## Deliverable
Publish your verdict as a doc via `/api/publish-doc` with `"conv_id":"0771c4ec-a4cd-44f4-b21e-fe0bc5e6a9cc"`, and name its url. Your report is one paragraph containing:
- the verdict
- whether the CONTINUE flag now exists
- what was missing, if anything

Then the landing line: "no commits", unless you committed something.
