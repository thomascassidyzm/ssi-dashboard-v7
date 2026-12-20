#!/usr/bin/env bash
# run edit batches (del-*/ins-*) through the Kai-signed admin edit door: gate green, cap+cost line, 3 s apart, stop on any failure
set -u; P=$1; LOG=ops/jpn-call-e-960/applied-$P.jsonl
for f in ops/jpn-call-e-960/batches/$P-*.json; do
  grep -q "\"$f\"" "$LOG" 2>/dev/null && continue
  for t in $(seq 1 20); do lvl=$(curl -s -m 10 http://localhost:3470/health | python3 -c "import json,sys;print(json.load(sys.stdin)['dbLoadGate']['level'])" 2>/dev/null); [ "$lvl" = green ] && break; echo "gate $lvl, wait 15s"; sleep 15; done
  [ "$lvl" = green ] || { echo "GATE $lvl: stop before $f"; exit 3; }
  n=$(python3 -c "import json;print(len(json.load(open('$f'))['ops']))")
  echo "CAP: $f $n ops, 1 DB writer (this job), gate $lvl; COST: 0 audio chars (text edits)"
  out=$(node tools/agent-admin/call.cjs --key kai --agent kai-jpn-e POST /api/admin/course-edit/jpn_for_eng/edit-batch --body-file "$f")
  ev=$(echo "$out" | python3 -c "import json,sys;d=json.JSONDecoder().raw_decode(sys.stdin.read().lstrip())[0];print(d.get('event_id') if d.get('ok') and d.get('applied') else 'FAIL '+json.dumps(d)[:400])" 2>&1)
  echo "{\"file\":\"$f\",\"event\":\"$ev\"}" >> "$LOG"; echo "  -> $ev"
  case "$ev" in FAIL*|*Error*) exit 4;; esac
  sleep 3
done
