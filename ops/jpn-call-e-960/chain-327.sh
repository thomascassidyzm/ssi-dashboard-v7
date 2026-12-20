#!/usr/bin/env bash
# cs #327: finish call E — render missing clips (resumable), re-read live, build inserts, apply, log KAI GO lines, wake the job
set -u; cd "$(dirname "$0")/../.."; D=ops/jpn-call-e-960; ME=$1
export CS_SURFACE_URL="${CS_SURFACE_LASTING_URL:-${CS_SURFACE_URL:-}}"
node $D/render.cjs; rc=$?
echo "render exit $rc"
curl -s -m 120 http://localhost:3470/api/production/jpn_for_eng/seeds -o $D/live-seeds.json || { node ~/command-surface/tools/cs-wake-send.cjs $ME "WAKE: render exit $rc; live read FAILED"; exit 1; }
python3 $D/build-ins.py $D/live-seeds.json; rm -f $D/live-seeds.json
bash $D/run-batches.sh ins; ar=$?
i=0; while read -r l; do i=$((i+1)); ev=$(echo "$l" | python3 -c "import json,sys;print(json.load(sys.stdin)['event'])"); case "$ev" in FAIL*) ;; *) echo "- KAI GO: jpn_for_eng call E insert batch $(printf %02d $i) event $ev" >> ops/kai-holiday/STATE.md;; esac; done < $D/applied-ins.jsonl 2>/dev/null
node ~/command-surface/tools/cs-wake-send.cjs $ME "WAKE: call E chain done: render exit $rc, apply exit $ar"
