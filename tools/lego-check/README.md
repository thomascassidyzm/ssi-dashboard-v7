# tools/lego-check — the LEGO check (cs #571·AQ, Tom 7 Dec 2026; design d/7b225f34 from #567·AQ)

Tom: "a) we focus only on paying courses b) Heard / One thing / Parts add up c) we only work on the nightly backup copy
d) we work on only one course at a time".

    node tools/lego-check/lego-check.cjs <course>

| question | asks | detector (existing, unchanged) |
|---|---|---|
| Heard | does each LEGO have audio? | `silent_lego` — tools/nightly-course-scan/detectors.cjs |
| One thing | does one prompt lead to only one target? | `zut_lego` — the #447 kit's rule (normalizeForZUT) |
| Parts add up | are its parts actually in it? | `component_not_in_lego` — tools/nightly-course-scan/detectors.cjs |

- Paying courses only (target in BIG_10 or Welsh, the app's rule in ssi-learning-app api/_utils/audioAccess.ts); others exit 3.
- Nightly backup copy only: the read is `ops/paid-cleanup-scan-447/copy-read.cjs dump`, which refuses anything but the local ssi_copy_*.
- One course per run, and one run at a time (`~/.cs-long/lego-check.lock`).
- Run it when a course has changed (after generation, an edit batch or a launch). There is no timer and no queue.
- Output, out of the repo: `~/ssi-evidence/ssi-dashboard-v7/ops/lego-check/<copy-db>/<course>.lego.{md,json}`. Hits are
  candidates, read by hand; any fix is one small edit set through Popty.

Retired with this (Tom, 7 Dec): the nightly course scan and its judge (`ops/nightly-course-scan/`, `scan.cjs`,
`analyse.cjs`, `calibration.json`; cs #237·AL / #387·AL). `detectors.cjs` stays because this check and older ops tools load it.
