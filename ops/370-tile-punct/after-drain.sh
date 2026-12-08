#!/usr/bin/env bash
# cs #370·AR: run 3 hit 503 — Popty has been DRAINING since 22:07 (an in-flight booth take holds the restart).
# Wait (bounded, until 06:00 UK) for the drain to clear, hold restarts while this unit runs, then run apply-run3.sh.
set -u
cd "$(git rev-parse --show-toplevel)"
CONV=82c670fa-d373-4053-9cd6-58369f2f3c11
until [ "$(TZ=Europe/London date +%H%M)" -ge 0600 ] && [ "$(TZ=Europe/London date +%H%M)" -lt 1200 ]; do
  node tools/deploy/restart-hold.cjs status 2>&1 | grep -q DRAINING || { sleep 60; node tools/deploy/restart-hold.cjs status 2>&1 | grep -q DRAINING || break; }
  sleep 30
done
if node tools/deploy/restart-hold.cjs status 2>&1 | grep -q DRAINING; then
  node ~/command-surface/tools/cs-wake-send.cjs "$CONV" "WAKE: #370 TIMED OUT at 06:00 UK — Popty still DRAINING, nothing more applied"; exit 1
fi
echo "== drain clear $(date -u)"
node tools/deploy/restart-hold.cjs hold aran-370-tile-punct --reason "#370 Welsh v2 tile re-fit apply" --while-unit cs-long-keep-370-apply4 || true
exec bash ops/370-tile-punct/apply-run3.sh
