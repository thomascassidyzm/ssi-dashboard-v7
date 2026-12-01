# cs #382·AN ledger — live writes, 1 Dec 2026 17:35–17:50 UK (before the 22:00 window)

0 TTS characters. 0 clips rendered, linked or deleted.

## Code landed on Popty main (fast-forward)
- f8fb4014d — verify-pod-text + repair-split-array-inheritance: `@db-live-write` declared, every applied batch writes a `content_edit_events` row (serviceIdentity); split repair takes DATABASE_URL env-first, logs to ~/ssi-evidence, and its split-keyed progress gate counts THIS pod's rows only (it was course-wide: `--migrate-split-progress` would have deleted live pod-1 learners' rows).
- 7feb9e527 — pod-draft-approval-census.cjs (read-only).
- 25086434d — pod-switchover / promote-pod: a draft blocks only without a current verifier approval (isUnapprovedDraft: approved AND approval snapshot = current words). Before: every draft flag blocked, approved or not.
- 88508eeb5 — verify-pod-text also re-reads a draft whose approval was given to other words.

## Live state found (census, live read 17:3x)
17 `*_for_eng` pods: 1,904 drafts already approved by `verifier:claude-opus-5` (an earlier A-109 pass), 39 flagged and unapproved. cat_for_spa: 116 drafts, none read.

## Drafts
| pod | drafts | approved before | verified today | fixed (fixes.json) | held |
|---|---|---|---|---|---|
| bul | 109 | 108 | 1 | 1 | 0 |
| cat | 116 | 115 | 8 | 8 (shared Catalan, twins of cat_for_spa) | 0 |
| dan | 129 | 128 | 1 | 0 (re-read ok) | 0 |
| ell | 114 | 113 | 1 | 1 | 0 |
| est | 109 | 105 | 4 | 4 | 0 |
| fas | 122 | 119 | 3 | 3 | 0 |
| heb | 126 | 124 | 2 | 1 (+1 re-read ok) | 0 |
| hye | 126 | 124 | 2 | 2 | 0 |
| lav | 101 | 99 | 2 | 2 | 0 |
| lit | 109 | 107 | 2 | 2 | 0 |
| nep | 100 | 100 | 0 | 0 | 0 |
| nor | 113 | 112 | 1 | 1 | 0 |
| pol | 123 | 123 | 0 | 0 | 0 |
| tha | 106 | 106 | 0 | 0 | 0 |
| tur | 118 | 113 | 5 | 5 | 0 |
| ukr | 109 | 105 | 4 | 4 | 0 |
| swa | 113 | 103 | 10 | 9 (+1 re-read ok) | 0 |
| cat_for_spa | 116 | 0 | 116 read, 113 approved | 8 | 3 (Learner gender) |

Verifier stamp on every approval today: `verifier:claude-opus-5-5`. No approval in any human's name; waiver tool not used.

## Split arrays (repair-split-array-inheritance --apply)
Rows nulled: bul 85, cat 95, dan 109, ell 97, est 97, fas 95, heb 92, hye 93, lav 80, lit 85, nep 81, nor 96, pol 115, tha 130, tur 112, ukr 84, swa 87 = 1,633. Re-run after: 0 rows needing repair on all 17. Whole-turn clips verified text+cast on 231/231 rows of every pod. No split pointer relinked; nothing deleted.
