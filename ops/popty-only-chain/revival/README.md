# Chinese first 30 comparison and chain revival

Published 2026-12-10: https://watson-1.tail4968cb.ts.net/d/99b550b5

Builds on #379·AS (completed shadow builds) and #584·AS (look-ahead and rendered audio). It does not regenerate their content. All 30 Chinese shadow seed texts still match #584's committed content snapshot.

## Fresh evidence

Fetched 2026-12-10 around 22:55–22:58 UTC through Popty :3470 only:

- GET /api/production/{eng_for_zho,eng_v5_for_zho}/seed/S0001/baskets through S0030.
- GET /api/production/{course}/learning-journey?maxLegos=200. Saved `allItems` restricted to seedNumber <= 30; the unused rounds array is omitted. Journey stats and pagination still describe the original response.
- GET /api/production/eng_for_zho/audio/{uuid}/url for 1,629 distinct known/target1 IDs from that journey. Saved public object URLs without expiring signing parameters.
- Existing exact-text shadow audio mappings from ../item2/audio.json. No rendering, mutation, assignment or live-course write.

The baskets route returns current 91 baskets / 877 practice rows and shadow 64 baskets / 648 practice rows. The earlier #584 look-ahead also has 64 shadow baskets / 648 rows. Link 5d's 68 LEGO count describes stored rows, not this route's returned baskets; the page makes no claim that these counts are interchangeable.

`render.py` reads these files only. It displays every seed and returned basket/phrase, sorts baskets by LEGO ID, and retains phrase order. Columns align by ordinal position, not meaning. BUILD/USE labels follow phrase IDs where present; otherwise the label is Practice. Inline audio is an audition clip, not evidence that the learning player has every required role linked.

## Checks

- `python3 -m unittest discover -s ops/popty-only-chain/revival -p 'test_*.py'`: 3 passed, content retention, ordering, counts and exact-text audio mapping.
- Published page checked with Chromium at 390 × 844: all 30 seed headings, 123 tables, 3,089 audio players; body width 390. Tables scroll horizontally within the page. Evidence: phone-check.json and phone-seed1.png.
- Four first-seed audio URLs (English and Chinese, both courses) returned 200 audio/mpeg: audio-sample-check.json. Other clips were not individually played or audited for language/voice correctness.
- Unchanged committed CLI `node tools/course-pipeline/pipeline.cjs stale eng_v5_for_zho` finished 22:57 UTC: 28 stale of 30 built; S7 and S8 current. Reason for each stale seed: earlier LEGO or stage/prompt/model version differs. This is diagnostic only: version changes can legitimately invalidate old work, so it alone is not proof of nondeterministic replay.

## Next link started

Link 5e: fix replay and prove two consecutive unchanged builds of eng_v5_for_zho 1–30 and eng_v5_for_ita 1–30 have identical content fingerprints, with zero new model calls (including jury) on the second pass. Preserve genuine dependency invalidation. Shadow courses only; builds sequentially; no live writes, merges or deployments.

Dispatched at Tom's explicit request as #895·AT, id b761a5f0-d63b-4f60-835b-639c6649b21d. State verified running, not merely accepted: next-link-state.json. Its brief requires preserving this comparison snapshot before any shadow rebuild. No automatic later links or sweeps were started.

Gaps: deterministic replay is not yet proved; the original blind L1 ease comparison and remaining whole-chain acceptance criteria are still outstanding. This job publishes the trial and starts replay work; it does not claim that the full rebuild system is finished or ready for live migration.
