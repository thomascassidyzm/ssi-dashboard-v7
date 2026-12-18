#!/usr/bin/env bash
# cs #799: wait (<=2h) until Popty :3470 serves a commit containing 9abfc4548 (the EL pool raise), then resume the fill.
W=/home/tomcassidy/watson-work/ssi-dashboard-v7/799-ara-eg-elevenlabs-fill-why-stopp
for i in $(seq 1 240); do
  c=$(curl -s -m 10 localhost:3470/health | grep -oE '"commit":"[0-9a-f]+"' | cut -d'"' -f4)
  if [ -n "$c" ] && git -C $W merge-base --is-ancestor 9abfc4548 "$c" 2>/dev/null; then echo "popty serves $c"; exec bash $W/ops/ara-eg-t1-fill-924/run-799.sh; fi
  git -C $W fetch -q origin main; sleep 30
done
node ~/command-surface/tools/cs-wake-send.cjs 74012a3b-ead1-423f-bc5e-b4c440bb8c4e "TIMED OUT after 2h: Popty :3470 never served 9abfc4548 (EL pool raise); fill not resumed"
