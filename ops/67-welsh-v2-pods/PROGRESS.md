# Welsh v2 pods — job 67 AU, 11 December 2026

Outcome: the premise is stale. Built on #486 AS / #501 AS and #740 AS; did not repeat their copies. Live Popty GETs show every non-empty v1 pod slug present on v2 with the same sentence count. North has eight v2 pods, South six, including an extra staged-pod-1 on each. Both v1 courses also have an empty historical gated-2026-08-06 header absent from v2.

The actual listening blocker: pod-1 is live on v1 but held on both v2 courses (231 sentences each, 231 target and known audio pointers). Senedd is likewise live on v1 and held on v2 (567 sentences). Other matching slugs are held on both sides. Popty's visibility route documentation states that held rows and their sentences are hidden from the learner by RLS. This is API/code evidence, not phone playback verification.

podCast exists and is exactly equal across each v1/v2 pair in current Popty responses. No cast write is needed. Other voice differences were preserved.

No database writes were made. The brief explicitly requires add-only: changing existing held rows to live is an update. Recommendation: release the existing pod-1 rows through Popty's visibility route, preserving access restrictions; do not make further pod-1 copies. Senedd access must also preserve the previewer restriction.

EXPLICIT GAP: nightly changeset not computed. The unchanged base-branch clone-pod CLI was tried with qa-copy.env for both pairs and failed before querying: “The server does not support SSL connections”. It hard-codes SSL. It also is not a minimal idempotent changeset generator. No replacement database code was written or run.

EXPLICIT GAP: exact sentence/metadata and other pod-linked-table parity not established by these summary reads. No phone verification; Q-427 remains open because the requested learner result is not achieved. No claim of release or deployment.

Scope: pods, cast and their visibility diagnosis were kept together. The separate audit/copy of other skipped tables is the next programme item, building on #503 AS (https://watson-1.tail4968cb.ts.net/d/34fa2858). It must use current nightly evidence, preserve hidden-v2 cutover state and existing recordings, obey the add-only and approved-tools rules, and report conflicts rather than overwrite.

Evidence: adjacent live JSON summaries, cast comparison, dry-run settings reports and nightly failure logs. Read routes: /api/pods/{course} and /api/courses/{course}/voice-config via committed tools/agent-admin/call.cjs. Evidence captured 11 December 2026.

## Tom's correction and implementation (same job, 11 December)

The recommendation above to release v2 copies is SUPERSEDED. Tom explicitly requires shared pod pointers, never duplicate pod rows or audio. Implemented the smallest lookup alias in the learner repository: commit 82df0e6fe, branch cs/67-welsh-v2-pod-pointers, https://github.com/thomascassidyzm/ssi-learning-app/commit/82df0e6fe . Both v2 courses resolve original v1 pod ids in main flow, Listening Mode and offline bundles. Visibility and role gates stay intact. Pod bookends and fine-known lookups use v1 too; learner content and progress stay v2. No DB writes. Existing copies untouched.

Tests: 217 relevant tests passed across resolver, listening/cache, API visibility, stored copies and scheduler costs. Two broader failures reproduced with the respective base implementation: edge-copy query-count assertion and generator golden digest. Full details in the learner commit's ops/67-welsh-v2-pod-pointers/PROGRESS.md.

EXPLICIT GAP remains: no deployed phone verification; Q-427 remains open. Learner branch pushed, not merged or deployed. Original queued copy audit cancelled and replaced with Tom's pointer-only instruction; parent/after f11c04cc-56c7-4451-8664-a1a281a7dc10.
