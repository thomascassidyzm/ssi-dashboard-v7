#!/usr/bin/env bash
# cs #444 (1 Dec 2026): apply the Auke comma changeset in tonight's quiet window, then wake the job.
# Waits (bounded, 4 h) for 22:00 Europe/London, runs apply-changeset (which itself refuses outside the window and
# resumes from its ledger), and sends ONE wake with the exit code and the summary line. No secrets on argv.
cd "$(dirname "$0")/../.." || exit 1
LOG="$HOME/ssi-evidence/ssi-dashboard-v7/ops/fry-build/444-auke-1dec/commas-apply.log"; mkdir -p "$(dirname "$LOG")"
for i in $(seq 1 480); do [ "$(TZ=Europe/London date +%H)" -ge 22 ] && break; sleep 30; done
node tools/changeset/apply-changeset.cjs ops/fry-build/auke-1dec-commas.changeset.jsonl --agent kai-444-fry-auke-1dec --key kai > "$LOG" 2>&1
RC=$?
SUM=$(grep -E 'finished|stopped|STOP|window' "$LOG" | tail -2 | tr '\n' ' ' | cut -c1-600)
node "$HOME/command-surface/tools/cs-wake-send.cjs" d07c5cc6-4bba-4e8d-a19b-7965b16afefc "WAKE: comma changeset run ended, exit $RC. $SUM (log $LOG)"
