#!/bin/bash
# cs #987 writer cap: exits 0 when fewer than 3 OTHER SSi DB writer units are active, Popty's load gate is not red,
# and no Popty restart is requested/draining. Shape copied from #978's writer-check.sh.
n=$(systemctl --user list-units --type=service --state=active --no-legend 'cs-long-*' 2>/dev/null | awk '{print $1}' | grep -v -E 'keep-flag326|keep-px734|keep-speaking-recorder|zdev-|987' | wc -l)
h=$(node /home/tomcassidy/.cs-worktrees/ssi-dashboard-v7-clean/987-apply-ita-for-eng-it-was-fix-era/tools/deploy/restart-hold.cjs status 2>&1)
g=$(curl -s -m 10 http://localhost:3470/health | python3 -c "import json,sys;print(json.load(sys.stdin).get('dbLoadGate',{}).get('level','unknown'))" 2>/dev/null)
echo "writers=$n gate=$g"
[ "$n" -lt 3 ] && [ "$g" != "red" ] && [ -n "$g" ] && ! echo "$h" | grep -iE 'drain|restart request|pending: [1-9]|requested' | grep -qviE '^no restart requests pending'
