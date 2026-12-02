#!/bin/bash
# exits 0 when fewer than 3 other SSi DB writer units are active and Popty has no restart pending/draining
n=$(systemctl --user list-units --type=service --state=active --no-legend 'cs-long-*' 2>/dev/null | awk '{print $1}' | grep -v -E 'keep-flag326|keep-px734|keep-speaking-recorder|zdev-' | wc -l)
h=$(node /home/tomcassidy/.cs-worktrees/ssi-dashboard-v7-clean/978-apply-ita-for-eng-q23-i-d-like-s/tools/deploy/restart-hold.cjs status 2>&1)
echo "writers=$n"
[ "$n" -lt 3 ] && ! echo "$h" | grep -qiE 'drain|restart request|pending: [1-9]|requested'
