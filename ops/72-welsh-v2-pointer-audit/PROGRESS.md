# Welsh v2 — skipped pointer tables audit (#72·AU, 11 Dec 2026)

Evidence: committed `tools/course-copy/course-parity.cjs` (#503·AS) run unchanged with `AGENT_DB_ENV=~/ssi-restore/qa-copy.env`
against nightly copy `ssi_copy_20261211t033000z` (built 03:40Z). Raw output beside this file. No DB writes.

**Verdict: the add-only changeset is empty.** No skipped table holds shared original data that v2 lacks and could be given by an add-only row.

| Table | v1 vs v2 | Class | Action |
|---|---|---|---|
| listening_pods, pod_legos | — | pointer | Done by #67·AU learner alias (ssi-learning-app 82df0e6fe, unmerged). No rows. |
| org_enrolment_policies | 4 N / 5 S org policies grant `cym_n/s_for_eng` only | **pointer** | Only real pointer gap. Fix is NOT a row add (it edits `granted_courses` on existing rows, and would grant a hidden course). Smallest pointer fix: learner-side alias "grant of v1 covers its v2", same shape as #67. Cutover-timed; queued. |
| courses (visibility/status) | v2 hidden/not_available | cutover state | Preserve. |
| courses.voice_config | N: only presentation voice differs (Aran PRO cartesia on v2). S: v1 has only podCast, v2 a full config | per-course voice | Do not overwrite (brief + builder's call). podCast equal (#67). |
| human_speaker_groups | v1 4 rows, v2 0 | computed from v2's own clips | Not a pointer; regenerate by its own analyser if wanted, never copy. |
| canonical_list_assignments | v2 has 1, v1 0 | seed source | Correct as is. |
| course_round_index etc. | counts differ | content-derived | Permitted difference. |
| lego_introductions, course_seed_weave(_drops), course_lego_intro_context_score, course_export_states, course_voice_pace_tally_cache, estate_audio_course_summary, course_audio_usage | not row-diffed | content-derived / caches | Not pointers; intros' audio refs covered by #68·AU. |
| learner_*, sessions, logs, backups | — | per-learner / history | Out of scope. |
