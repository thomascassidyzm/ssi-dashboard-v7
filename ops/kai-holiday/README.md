# Kai holiday runner (cs #880, 17 Dec – Jan) — shared state for the chain

Kai's go 17 Dec 10:28Z: approved work + read-only fix plans only; no new spend or courses.
Each chain link appends one line to STATE.md below and queues the next link.

## Stream state (link 1, 17 Dec 11:40Z)
- (a) ara_eg target1 ElevenLabs: AT CAP. Run stopped at 148,957 chars of 150k (5,657 texts; link 7,101 slots;
  held 415 voice-unknown, 3,373 not filled). Unit cs-long-araeg700 stopped by link 1 so it can't cross the cap.
  GAP for January: ~3,021 texts unfilled — needs a new credit grant from Kai.
- (b) jpn_for_eng: call A driver ended 04:36Z 17 Dec (its log was swept with the #330 worktree; outcome unread).
  Call B edit set prepared on origin/cs/283-jpn-for-eng-call-b-apply-kai-yes (commit 3ee90bb4f), NOT applied
  (render dry-run cap refused). Call D held (live S0016L01 contradicts plan). Call E NOT ruled: skip.
  GAP: ruling doc "jpn-walk-16dec" unreachable (estate-search: "Tom worker token required").
- (c) ita target2 pass 3: DONE (origin/cs/848-…-gate-2 d0e9d7baa: 224 rendered + 7 held re-recorded; 343 covered).
- (d) pdc_for_eng F2: batch 1 applied (event 3ab1e239). Batch 2 bodies on origin/cs/204-pdc-for-eng-apply-cs-871-link-2
  ops/871-pdc-apply/b02-*. Former block (sudo signing) is GONE: call.cjs falls back to ~/.config/cs-grant/popty key.
- (e) nightly read-only fix plans: none yet.

## Rules every link keeps
Audio only via :3470/api/audio/render; refusal = answer. Edit batches via
`node tools/agent-admin/call.cjs --key kai --agent kai-880 POST /api/admin/course-edit/<course>/edit-batch --body-file <f>`.
25 rows, gate green, >=2 s pause, pre-check live row, <=3 DB writers. One cap+cost line before each batch.
Log "KAI GO: <course> <what> event <id>" here.

## STATE.md log
see STATE.md
