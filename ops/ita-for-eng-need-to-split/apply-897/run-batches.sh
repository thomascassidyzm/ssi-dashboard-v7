#!/usr/bin/env bash
# cs #897: run apply.py real over seed groups, one at a time, with a load gate before each:
# waits while memory PSI full avg10 > 40 or Popty is draining for a deploy restart. A group refused
# POPTY_RESTARTING (Popty's own "send this same call again in about 2 min") is re-run after the drain clears, at most 3 times.
set -u
SEEDS="$1"; shift
gate() {
  for i in $(seq 1 40); do
    psi=$(awk '/full/{split($2,a,"=");print int(a[2])}' /proc/pressure/memory)
    if [ "$psi" -le 40 ] && ! node ../../../tools/deploy/restart-hold.cjs status 2>&1 | grep -q DRAINING; then return 0; fi
    echo "  gate: PSI full $psi / draining — waiting 15s"; sleep 15
  done
}
for g in "$@"; do
  for try in 1 2 3; do
    gate
    out=$(python3 apply.py "$SEEDS" "$g" real 2>&1); echo "$out" | grep -v '^  HELD'; echo "$out" | grep -c '^  HELD' | sed 's/^/  held: /'
    echo "$out" | grep -q 'POPTY_RESTARTING' || break
    echo "  restart drain hit — retry $try after it clears"; sleep 30
  done
  echo "$out" | grep -q 'APPLIED 200\|0 ops' || { echo "STOP at $g"; exit 1; }
done
