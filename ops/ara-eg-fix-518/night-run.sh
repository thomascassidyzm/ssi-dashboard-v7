#!/bin/bash
# The night run for cs #967·AR (plan d/39e905a4): wait for the 22:00 London window, wait (bounded) until no other
# changeset applier is writing (one writer at a time), dry run, then apply (only if the dry run answered 0 or 2),
# then wake the job. Run as a cs-long unit with CS_WAIT=1; the conversation token comes from the environment.
cd "$(dirname "$0")/../.."
CS=ops/ara-eg-fix-518/A.changeset.jsonl
OUT=ops/ara-eg-fix-518
hr() { TZ=Europe/London date +%H; }
inq() { h=$((10#$(hr))); [ $h -ge 22 ] || [ $h -lt 7 ]; }
# 1. wait for the window (bounded: 8 h)
for i in $(seq 1 960); do inq && break; sleep 30; done
sleep 180  # let the 22:02 appliers start first, then queue behind them
# 2. wait until no other applier runs, but give up after 05:30 London so the run cannot spill past 07:00
W=none
for i in $(seq 1 900); do
  pgrep -f 'tools/changeset/apply-changeset.cjs' >/dev/null || { W=clear; break; }
  h=$((10#$(hr))); m=$((10#$(TZ=Europe/London date +%M)))
  if [ $h -eq 5 ] && [ $m -ge 30 ] || { [ $h -ge 6 ] && [ $h -lt 22 ]; }; then W=late; break; fi
  sleep 30
done
D=skipped; A=skipped
if [ "$W" = clear ]; then
  node tools/changeset/apply-changeset.cjs $CS --key kai --agent kai-cs-ara-eg-fix-518 --dry-run > $OUT/dry-run.log 2>&1; D=$?
  if [ $D -eq 0 ] || [ $D -eq 2 ]; then
    node tools/changeset/apply-changeset.cjs $CS --key kai --agent kai-cs-ara-eg-fix-518 > $OUT/apply.log 2>&1; A=$?
  fi
fi
M="WAKE: ara_eg_for_eng changeset A night run done: writer-wait $W, dry-run exit $D, apply exit $A ($(tail -1 $OUT/apply.log 2>/dev/null | cut -c1-300))"
node ~/command-surface/tools/cs-wake-send.cjs ba38e234-0154-4312-8d41-ffaee901f1fc "$M"
