# ops/slk-rework (cs #957)

Tools for the one post-668 slk_for_eng held-seed rework (Kai, 1 Dec 2026 00:01Z). Nothing here writes
course content by itself; every judgement and write goes through course-builder routes on :3471.

- `revalidate-holds.py <course>` — re-judges each held basket on an unsaved seed against today's door
  (`POST /api/phrases/v4/revalidate`, no model call). Regenerates nothing; output is reproducible from
  the hold store + the live course.
- Results of a run (`*.jsonl`) are evidence: they go to `~/ssi-evidence/...`, not here.
