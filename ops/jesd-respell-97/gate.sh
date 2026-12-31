#!/usr/bin/env bash
# #528's limits, 30 Dec 2026: last two memory readings both 1200 or more and fresh, not minutes 10-20, before 01:40Z.
f=/home/tomcassidy/.local/state/ssi-db-memory/$(date -u +%F).jsonl
hm=$(date -u +%Y%m%d%H%M); m=$((10#$(date -u +%M)))
mapfile -t v < <(tail -n 2 "$f" | jq -r .freeMB)
age=$(( $(date +%s) - $(date -d "$(tail -n 1 "$f" | jq -r .at)" +%s) ))
echo "$(date -u +%T) free ${v[*]} age ${age}s"
[ "$hm" -lt 202612300140 ] && { [ $m -lt 10 ] || [ $m -gt 20 ]; } && [ ${#v[@]} = 2 ] && [ "${v[0]}" -ge 1200 ] && [ "${v[1]}" -ge 1200 ] && [ $age -lt 130 ]
