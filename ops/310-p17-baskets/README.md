# 310-p17-baskets: card 7 (P17 baskets that never say their LEGO), diagnose-why plan (cs #310·AO, PLAN ONLY)

Nothing here has been applied. `plan.md` is the published plan. `plan/<course>.py` lists the proposed ops per row
(`edit` / `del` / `known` / `lego`).

Regenerate (copy only):

    node ops/paid-cleanup-scan-447/copy-read.cjs dump <course> $CS_SCRATCH/<course>.dump.json 700
    node ops/paid-cleanup-scan-447/copy-read.cjs baskets <course> $CS_SCRATCH/<course>.baskets.json all
    python3 ops/310-p17-baskets/bin/relist.py <course> $CS_SCRATCH      # card-7 list from the night-scan hits
    python3 ops/310-p17-baskets/bin/detail.py <course>                  # LEGO, seed, Aug snapshot, rows with dates
    python3 ops/310-p17-baskets/bin/check.py <course>                   # copies plan/<course>.py to $CS_SCRATCH/plan first

`check.py` reads ownership lists `$CS_SCRATCH/own<job>[.<course>].txt` (row ids of the running #304/#306/#307/#308/#309·AO jobs).
