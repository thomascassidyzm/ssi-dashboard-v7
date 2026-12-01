#!/usr/bin/env bash
# cs #399: apply the hye text changeset in the night window, then wake #399 with the ledger counts.
# Run by systemd (cs-wake-hye-399-apply); the token comes in as CS_CONV_TOKEN only.
set -u
cd "$(dirname "$0")/../.."
LOG=~/ssi-evidence/ssi-dashboard-v7/ops/hye-fix-399/night-apply.log
CS=ops/hye-fix-399/changesets/hye-399-tonight.changeset.jsonl  # seeds, LEGOs, phrases whose audio fits the cap
node tools/changeset/apply-changeset.cjs "$CS" --key kai --agent kai-399 >> "$LOG" 2>&1; rc=$?
SUM=$(python3 -I -c "
import json,collections,sys
c=collections.Counter()
for l in open(sys.argv[1]):
  try: e=json.loads(l); c[e.get('status')]+=len(e.get('ops') or [])
  except Exception: pass
print(dict(c))" "$CS.applied.jsonl" 2>/dev/null)
node ~/command-surface/tools/cs-wake-send.cjs bfa324f9-e468-40b1-a189-4995c2b5b7b3 "WAKE: hye night apply finished, exit $rc, ledger ops by status $SUM, log $LOG"
