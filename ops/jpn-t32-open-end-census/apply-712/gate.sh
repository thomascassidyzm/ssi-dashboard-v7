#!/usr/bin/env bash
# cs #712 (copy of apply-346): wait until Popty's DB load gate is governed+green and fewer than 3 OTHER DB writers run (Kai's 3-writer rule).
# Writers counted (active cs-long services, 30 Nov): eng_for_ben apply (#709), gender-form apply/re-record (#690), Slovak builder (cs-long-slk-*).
#
WRITER_RE='^cs-long-(keep-)?(slk-|709-|690-|.*eng-for-ben|.*gender)'
others() { systemctl --user list-units 'cs-long-*' --type=service --state=active --no-legend --plain | awk '{print $1}' | grep -cE "$WRITER_RE"; }
for i in $(seq 1 60); do
  H=$(curl -s -m 10 http://localhost:3470/health)
  gov=$(echo "$H" | grep -o '"governed":true' | head -1); lvl=$(echo "$H" | grep -o '"level":"[a-z]*"' | head -1)
  n=$(others)
  echo "$(date -u +%FT%TZ) governed=${gov:+y} $lvl other_writers=$n"
  [ -n "$gov" ] && [ "$lvl" = '"level":"green"' ] && [ "$n" -lt 3 ] && exit 0
  sleep 120
done
exit 1
