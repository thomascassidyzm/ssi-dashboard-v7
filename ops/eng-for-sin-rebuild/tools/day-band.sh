#!/usr/bin/env bash
# day-band.sh <band e.g. 0001-0100> — the daytime half of one band (cs #198): every new KNOWN clip through Popty's one
# audio door (library first, Sameera), then the changeset (text op + audio.link pairs) and its offline --check.
# No course row is written. Retries ONLY a dropped connection (exit 1, e.g. a Popty restart); a spend refusal
# (exit 2) stops it — a refusal is the answer, never retried.
set -u
B=$1; D=$(cd "$(dirname "$0")/.." && pwd); R=$(cd "$D/../.." && pwd); cd "$D"
rc=1; for t in 1 2 3; do node tools/render-band.cjs bands/$B.plan.json --only known; rc=$?; [ $rc -eq 1 ] || break; sleep 120; done
[ $rc -eq 0 ] || { echo "DAY $B: render exit $rc"; exit $rc; }
node tools/assemble-band.cjs bands/$B.plan.json || exit 3
(cd "$R" && node tools/changeset/apply-changeset.cjs "$D/bands/$B.changeset.jsonl" --agent kai-cs198 --key kai --check) || exit 4
echo "DAY $B: ready for the night window"
