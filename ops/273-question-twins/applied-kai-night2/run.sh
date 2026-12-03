#!/usr/bin/env bash
# cs #771 night-2 apply with Kai's key. French first; the rest only if French ends with 0 refusals; stop at the first refusal.
# One writer only. Load gate must read green before each course; red for 30 min = stop.
set -u
cd "$(dirname "$0")/../../.."
D=ops/273-question-twins/applied-kai-night2
JOB=03751305-2b01-4bac-85d8-8ed67ccc5d6a
gate() { curl -s -m 10 http://localhost:3470/health | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(JSON.parse(s).dbLoadGate.level||"?")}catch{process.stdout.write("?")}})'; }
wait_green() { for i in $(seq 1 30); do [ "$(gate)" = green ] && return 0; sleep 60; done; return 1; }
refused() { local n; n=$(grep -c '"status":"\(refused\|drift\)"' "$1.applied.jsonl" 2>/dev/null) || true; echo "${n:-0}"; }
summary() { for f in $D/*.applied.jsonl; do [ -f "$f" ] || continue; echo "$(basename "$f" .changeset.jsonl.applied.jsonl): $(grep -o '"status":"[a-z]*"' "$f" | sort | uniq -c | tr -s ' ' | tr '\n' ' ')"; done; }
STOP=""
for c in fra_for_eng ben_for_eng cat_for_eng cat_for_spa gle_for_eng hrv_for_eng pol_for_eng spa_for_eng spa_for_zho spa_mx_for_eng; do
  f=$D/$c.changeset.jsonl
  if ! wait_green; then STOP="load gate red 30 min before $c"; break; fi
  node tools/changeset/apply-changeset.cjs "$f" --agent kai-273n2 --key kai; rc=$?
  echo "exit $rc $c"
  r=$(refused "$f")
  if [ $rc -ne 0 ] || [ "$r" != 0 ] || [ ! -f "$f.applied.jsonl" ]; then STOP="$c exit=$rc refused/drift=$r"; break; fi
done
if [ -n "$STOP" ]; then M="WAKE: #771 night-2 apply STOPPED: $STOP. $(summary)"; else M="WAKE: #771 night-2 apply DONE. $(summary)"; fi
echo "$M"
node ~/command-surface/tools/cs-wake-send.cjs "$JOB" "$M"
