#!/usr/bin/env bash
# cs #399 nights 2-3: apply one phrase changeset, then at once plan its silent slots and render them (make-before-break in
# time: a text edit nulls the links, so apply and render run back to back). Token via CS_CONV_TOKEN only.
# Usage: night-chain.sh <changeset basename e.g. hye-399-night2> <char cap> <night label>
set -u
cd "$(dirname "$0")/../.."
CS=ops/hye-fix-399/changesets/$1.changeset.jsonl; CAP=$2; NIGHT=$3
E=~/ssi-evidence/ssi-dashboard-v7/ops/hye-fix-399; D=$E/slot-plan-$NIGHT; LOG=$E/night-chain-$NIGHT.log; mkdir -p "$D"
wake() { node ~/command-surface/tools/cs-wake-send.cjs bfa324f9-e468-40b1-a189-4995c2b5b7b3 "$1"; exit 0; }
node tools/changeset/apply-changeset.cjs "$CS" --key kai --agent kai-399 >> "$LOG" 2>&1 || wake "WAKE: hye $NIGHT apply exited non-zero, nothing rendered; log $LOG"
APPLY=$(grep 'finished' "$LOG" | tail -1 | cut -c1-300)
curl -sf -H 'x-agent-id: kai-399' "http://localhost:3470/api/production/hye_for_eng/seeds?status=all" -o "$E/after-$NIGHT.json" || wake "WAKE: hye $NIGHT applied ($APPLY) but the seeds read failed; rows SILENT until rendered; log $LOG"
node ops/hye-fix-399/slot-plan.cjs "$E/after-$NIGHT.json" "$E/fold/change-rows.jsonl" "$E/slots-2026-12-01.json" "$D" >> "$LOG" 2>&1
node ops/hye-fix-399/merge-seed-slots.cjs "$D" >> "$LOG" 2>&1
if python3 -I -c "import json,sys;sys.exit(0 if json.load(open(sys.argv[1]))[0]['links'] else 1)" "$D/relink.json" 2>/dev/null; then
  python3 -I -c "import json,sys;print(json.dumps(json.load(open(sys.argv[1]))[0]))" "$D/relink.json" > "$D/relink-body.json"
  curl -s -X POST http://localhost:3470/api/production/hye_for_eng/link-clip -H 'Content-Type: application/json' -H 'x-agent-id: kai-399' --data @"$D/relink-body.json" > "$D/relink-answer.json"
fi
ops/hye-fix-399/night-render.sh "$D" "$CAP" "$NIGHT"
