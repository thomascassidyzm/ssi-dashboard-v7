#!/bin/bash
# cs #921: wait (bounded, 60 min) for Popty's audio route to answer outside a deploy restart, then run render.py once.
# A restart mid-run stops render.py (try-later); re-running skips what is already in renders.jsonl.
cd "$(dirname "$0")"
for i in $(seq 1 60); do
  a=$(curl -s -m 90 -X POST http://localhost:3470/api/audio/render -H 'Content-Type: application/json' -H 'x-agent-id: kai-921' \
      -d '{"courseCode":"ita_for_eng","role":"known","text":"we moved","purpose":"kai: cs #921 readiness probe","dryRun":true}')
  case "$a" in *'"ok":true'*) ready=1; break;; esac
  sleep 60
done
[ -n "$ready" ] || { echo "Popty audio route not ready after 60 min: $a" > render.log; exit 3; }
for pass in 1 2 3; do
  python3 render.py >> render.log 2>&1
  tail -3 render.log | grep -q POPTY_RESTARTING || break
  # drop the try-later row so it is asked again, wait for the restart to finish
  python3 - <<'P'
import json
rows=[l for l in open('renders.jsonl') if json.loads(l).get('code')!='POPTY_RESTARTING']
open('renders.jsonl','w').writelines(rows)
P
  sleep 240
done
