#!/bin/bash
# cs #12·AO: apply take-reclean to Catrin's 24 Nov takes in slices of 400 via Popty's booth upload route.
cd ~/SSi/ssi-dashboard-v7-clean-prod || exit 1
R=~/SSi/popty-reclean-12ao
set -a; . ~/SSi/ssi-dashboard-v7-clean/.env; set +a
for s in $(seq 1 8); do
  node tools/audio/take-reclean.cjs --takes=ops/builtin-mic-cleanup/catrin-2026-11-24-takes.tsv --apply --limit=400 --concurrency=3 \
    --checkpoint=$R/checkpoint.jsonl --log=$R/applied.jsonl > $R/slice-$s.out 2> $R/slice-$s.err
  tail -1 $R/slice-$s.out >> $R/summary.txt
  grep -q '"takes":0' $R/slice-$s.out && break
  F=$(grep -o '"failed":[0-9]*' $R/slice-$s.out | cut -d: -f2); [ "${F:-99}" -gt 20 ] && { node ~/command-surface/tools/cs-wake-send.cjs "$1" "STOPPED: take-reclean slice $s had ${F:-a crash/?} failures — see $R"; exit 1; }
done
node ~/command-surface/tools/cs-wake-send.cjs "$1" "WAKE: take-reclean apply finished — see $R/summary.txt"
