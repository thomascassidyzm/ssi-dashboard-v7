#!/usr/bin/env bash
# cs #321 chain: per course, wait for Kai's 3-writer gate before each writing step; apply only when every dry chunk passed.
cd "$(dirname "$0")"
gate() { for i in $(seq 1 120); do node gate.cjs && return 0; sleep 30; done; echo "GATE TIMEOUT"; return 1; }
for c in "$@"; do
  echo "=== $c"
  if [ "$c" != ara_for_eng ]; then gate && node apply.cjs precheck $c && node apply.cjs render $c || { echo "STOP $c render"; break; }; fi
  node apply.cjs batch $c && node apply.cjs dry $c || { echo "STOP $c dry failed"; continue; }
  gate && node apply.cjs apply $c || echo "APPLY PROBLEM $c"
  node apply.cjs readback $c | tail -40
done
