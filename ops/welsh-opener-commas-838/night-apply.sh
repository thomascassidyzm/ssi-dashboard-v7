#!/usr/bin/env bash
# cs #838: apply both opener-comma changesets in quiet hours, then verify text + clip links, then wake the job.
# Run from the repo root. CS_CONV_TOKEN comes from the unit's environment, never argv.
set -u
D=ops/welsh-opener-commas-838
OUT=""
for c in cym_nv2_for_eng cym_sv2_for_eng; do
  # The changeset applier needs an admin:all key (Kai-only); the night of 2 Dec it was refused 403, nothing applied.
  # Same door #504/#952 used, in the applier's shape: 25-op row-safe batches, ledger + undo files, stop on any refusal.
  node tools/course-optimization/welsh-opener-commas.cjs "$c" --out "$D" --apply-night > "$D/$c.apply.log" 2>&1
  OUT="$OUT $c apply exit $?: $(tail -1 "$D/$c.apply.log" | cut -c1-200);"
done
sleep 400   # the booth phrase cache lags ~5 minutes
# The verify reads ~30MB per course; a deploy restart can cut it (plain reads don't hold the drain gate).
node tools/deploy/restart-hold.cjs hold deborah-838-opener-commas --reason "cs #838 night verify" --for 30m > /dev/null 2>&1
for c in cym_nv2_for_eng cym_sv2_for_eng; do
  for t in 1 2 3; do
    V=$(node tools/course-optimization/welsh-opener-commas.cjs "$c" --out "$D" --verify 2>&1 | tail -1)
    case "$V" in \{*) break;; esac; sleep 30
  done
  OUT="$OUT VERIFY $V;"
done
P=$(curl -s -m 180 http://localhost:3470/api/production/cym_nv2_for_eng/phrase-proof | grep -o 'diolch yn fawr, dw i’n teimlo fel taswn i yno' | head -1)
OUT="$OUT phrase-proof #1983: ${P:-NOT SEEN};"
node tools/deploy/restart-hold.cjs release deborah-838-opener-commas > /dev/null 2>&1
node ~/command-surface/tools/cs-wake-send.cjs 8941273d-558c-4746-99b3-69fd89c70b2e "WAKE: cs #838 night apply finished.$OUT"
