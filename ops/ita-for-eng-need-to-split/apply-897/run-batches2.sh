#!/usr/bin/env bash
# cs #897: run apply.py real over seed groups, one at a time. Before EVERY batch the gate waits until ALL hold:
#   fewer than 3 other active SSi DB writer jobs (slot-check.py, Kai's hard rule), Popty's DB load gate not red
#   (GET :3470/health → dbLoadGate.level), Popty not draining for a deploy restart, memory PSI full avg10 <= 40.
# The gate waits up to 90 min per batch, then stops the run (exit 3) rather than going round it.
# A group refused POPTY_RESTARTING (Popty: "send this same call again in about 2 min") is re-run after the drain, max 3 times.
set -u
SEEDS="$1"; shift
H() { printf 'x-cs-conv: %s' "$CS_CONV_TOKEN"; }
gate() {
  for i in $(seq 1 360); do
    psi=$(awk '/full/{split($2,a,"=");print int(a[2])}' /proc/pressure/memory)
    lvl=$(curl -s -m 10 http://localhost:3470/health | python3 -c 'import json,sys;print((json.load(sys.stdin).get("dbLoadGate") or {}).get("level","?"))' 2>/dev/null)
    slot=$(curl -s -m 20 "http://localhost:4317/api/activity?panel=1" -H @<(H) | python3 slot-check.py); sok=$?
    drain=0; node ../../../tools/deploy/restart-hold.cjs status 2>&1 | grep -q DRAINING && drain=1
    if [ "$sok" = 0 ] && [ "$lvl" != red ] && [ "$drain" = 0 ] && [ "$psi" -le 40 ]; then echo "  gate open: writers $slot, db $lvl, psi $psi"; return 0; fi
    [ $((i % 8)) = 1 ] && echo "  gate closed $(date -u +%H:%M): writers $slot, db $lvl, drain $drain, psi $psi"
    sleep 15
  done
  return 1
}
for g in "$@"; do
  for try in 1 2 3; do
    gate || { echo "STOP: gate closed 90 min before $g"; exit 3; }
    out=$(python3 apply.py "$SEEDS" "$g" real 2>&1); echo "$out" | grep -v '^  HELD'; echo "$out" | grep -c '^  HELD' | sed 's/^/  held: /'
    echo "$out" | grep -q 'POPTY_RESTARTING' || break
    echo "  restart drain hit — retry $try after it clears"; sleep 30
  done
  echo "$out" | grep -q 'APPLIED 200\|0 ops' || { echo "STOP at $g"; exit 1; }
done
