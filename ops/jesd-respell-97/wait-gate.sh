#!/usr/bin/env bash
# Bounded: reads the memory log file only, wakes cs #97 once when the limits allow a batch, or at 01:40Z.
cd "$(dirname "$0")"
for i in $(seq 1 340); do
  if g=$(./gate.sh); then M="WAKE: limits allow a batch: $g"; break; fi
  [ "$(date -u +%Y%m%d%H%M)" -ge 202612300140 ] && break
  sleep 15
done
node /home/tomcassidy/command-surface/tools/cs-wake-send.cjs aab5bb3b-0034-4588-bfac-072c7f5187bf "${M:-01:40Z reached with memory too low: do not touch the database, report to #528}"
