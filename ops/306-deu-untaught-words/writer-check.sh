#!/bin/bash
# cs #306·AO writer cap (shape of ops/984-ita-it-was/writer-check.sh): exits 0 when fewer than 3 OTHER SSi DB writer units
# are active, Popty's load gate is not red, and no Popty restart is requested or draining.
R=$(cd "$(dirname "$0")/../.." && pwd)
n=$(systemctl --user list-units --type=service --state=active --no-legend 'cs-long-*' 2>/dev/null | awk '{print $1}' | grep -v -E 'keep-flag326|keep-px734|keep-speaking-recorder|keep-235|zdev-|306' | wc -l)
h=$(node "$R/tools/deploy/restart-hold.cjs" status 2>&1)
g=$(curl -s -m 10 http://localhost:3470/health | python3 -c "import json,sys;print(json.load(sys.stdin).get('dbLoadGate',{}).get('level','unknown'))" 2>/dev/null)
echo "writers=$n gate=$g"
[ "$n" -lt 3 ] && [ "$g" != "red" ] && [ -n "$g" ] && ! echo "$h" | grep -E '^DRAINING|restart request' | grep -qviE 'no restart requests pending'
