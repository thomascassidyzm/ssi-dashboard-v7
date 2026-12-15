#!/usr/bin/env bash
# cs #633: fill ara_eg target1 (cap 250,000 Popty chars, 3 in flight), resume after a 402 day cap at the next 00:10Z,
# then the link pass (link.jsonl = rollback). Bounded: at most 4 fill days. Wakes the job at the end.
cd "$(dirname "$0")/../.."
T=tools/audio/ara-eg-t1-fill.cjs
for try in $(seq 1 40); do   # bounded: day-cap waits + deploy-drain waits
  node $T fill --parallel 3 --max-chars 250000 --gap-ms 0 && break
  last=$(tail -1 ~/ssi-evidence/ssi-dashboard-v7/tools/audio/ara-eg-t1-fill/render.jsonl.refused 2>/dev/null)
  case "$last" in *'"status":402'*) echo "402 at $(date -u) - waiting for 00:10Z"; sleep $(( $(date -u -d 'tomorrow 00:10' +%s) - $(date +%s) ));;
    *POPTY_RESTARTING*|*'"status":503'*) echo "503 (nothing rendered) at $(date -u) - waiting 3 min"; sleep 180;;
    *) echo "STOPPED not on a 402: $last"; M="ara-eg-t1 fill STOPPED (not 402): ${last:0:300}"; break;; esac
done
if [ -z "$M" ]; then node $T link --batch 500 && M="ara-eg-t1 fill+link done: $(node $T status | tr -d '\n' | cut -c1-400)" || M="ara-eg-t1 link FAILED"; fi
node ~/command-surface/tools/cs-wake-send.cjs 571b297f-558d-4977-b31d-52a982804a5a "$M"
