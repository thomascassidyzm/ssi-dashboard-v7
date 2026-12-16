#!/bin/bash
# cs #295: apply North v2 pages 2–5 belt by belt through the edit door (each chunk dry-run first by the tool).
set -e
cd "$(dirname "$0")/../.."
D=ops/295-nv2-p2-5
for b in Black Purple Brown; do
  APPLY_CONFIRM=1 node tools/course-optimization/sv2-fullbuild-apply.cjs --course cym_nv2_for_eng --belt $b --drafts $D/drafts --marks $D/marks.$b.json \
    --sv2 ~/.tmpbig/295/nv2.json --nv2 ~/.tmpbig/295/sv2.json --out $D/$b --job 295 --own-anyway 1 --reason "North v2 full build p2–5 (Aran 16 Dec)" > $D/apply.$b.log 2>&1
  grep -E "APPLIED|pins:" $D/apply.$b.log
done
