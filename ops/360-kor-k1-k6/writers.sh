#!/usr/bin/env bash
# cs #360·AQ: count Kai's OTHER DB writers named in the brief (slk build, ben build, #359·AQ ara_lb apply). exit 0 when <=2 (this job would be <=3rd) AND the load gate is open.
n=0
pgrep -f "Build Orchestrator — slk_for_eng" >/dev/null && n=$((n+1))
pgrep -f "Build Orchestrator — ben_for_eng" >/dev/null && n=$((n+1))
curl -s "http://localhost:4317/api/jobs?status=running" -H @<(printf 'x-cs-conv: %s' "$CS_CONV_TOKEN") | grep -q '"job":359,"jobCycle":"AQ"' && n=$((n+1))
g=$(node "$(dirname "$0")/gate.cjs"); gs=$?
echo "other writers $n; $g"
[ $n -le 2 ] && [ $gs -eq 0 ]
