#!/bin/bash
# Night run for cs #751 (plan d/39e905a4 pass 2): wait for the 22:00 London window and for no other applier,
# then dry-run + apply a.changeset (F6 reorders) and, only if that ends 0, cdeg.changeset (re-cuts, new LEGOs,
# glosses, small rows). Writes night.done (one line summary) for the follow-on job's waker. Run as a cs-long unit.
cd "$(dirname "$0")/../.."
OUT=ops/ara-eg-pass2-751
hr() { TZ=Europe/London date +%H; }
inq() { h=$((10#$(hr))); [ $h -ge 22 ] || [ $h -lt 7 ]; }
for i in $(seq 1 960); do inq && break; sleep 30; done
sleep 180
W=none
for i in $(seq 1 900); do
  pgrep -f 'tools/changeset/apply-changeset.cjs' >/dev/null || { W=clear; break; }
  h=$((10#$(hr))); m=$((10#$(TZ=Europe/London date +%M)))
  if [ $h -eq 5 ] && [ $m -ge 30 ] || { [ $h -ge 6 ] && [ $h -lt 22 ]; }; then W=late; break; fi
  sleep 30
done
R="writer-wait $W"
if [ "$W" = clear ]; then
  for X in a cdeg; do
    node tools/changeset/apply-changeset.cjs $OUT/$X.changeset.jsonl --key kai --agent kai-cs-751 --dry-run > $OUT/$X.dry-run.log 2>&1; D=$?
    A=skipped
    if [ $D -eq 0 ] || [ $D -eq 2 ]; then node tools/changeset/apply-changeset.cjs $OUT/$X.changeset.jsonl --key kai --agent kai-cs-751 > $OUT/$X.apply.log 2>&1; A=$?; fi
    R="$R; $X dry $D apply $A ($(tail -1 $OUT/$X.apply.log 2>/dev/null | cut -c1-200))"
    [ "$A" = 0 ] || break
  done
fi
echo "$(date -u +%FT%TZ) $R" > $OUT/night.done
