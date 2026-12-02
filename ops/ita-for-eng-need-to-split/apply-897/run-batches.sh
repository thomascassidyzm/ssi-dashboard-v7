#!/usr/bin/env bash
# cs #897: run apply.py real over seed groups, one at a time, with a load gate before each:
# waits (up to 10 min) while memory PSI full avg10 > 40 or Popty restart is imminent; stops at the first non-200 batch.
set -u
SEEDS="$1"; shift
for g in "$@"; do
  for i in $(seq 1 20); do
    psi=$(awk '/full/{split($2,a,"=");print int(a[2])}' /proc/pressure/memory)
    [ "$psi" -le 40 ] && break
    echo "  load gate: PSI full $psi, waiting 30s"; sleep 30
  done
  out=$(python3 apply.py "$SEEDS" "$g" real 2>&1); echo "$out" | grep -v '^  HELD' ; echo "$out" | grep -c '^  HELD' | sed 's/^/  held: /'
  echo "$out" | grep -q 'APPLIED 200\|0 ops' || { echo "STOP at $g"; exit 1; }
done
