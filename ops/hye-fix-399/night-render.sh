#!/usr/bin/env bash
# cs #399: one render pass of the silent hye slots after 23:30 UK, through Popty's one audio route (fill.cjs: render
# library-first, then link-clip fill-only), seeds first; queue the audio-pass record; wake #399. Token via CS_CONV_TOKEN only.
# Usage: night-render.sh <plan dir> <char cap> <night label>
set -u
cd "$(dirname "$0")/../.."
DIR=$1; CAP=$2; NIGHT=$3
LOG=~/ssi-evidence/ssi-dashboard-v7/ops/hye-fix-399/night-render-$NIGHT.log
STOP_AT=$CAP node ops/silent-fill-694/fill.cjs run hye_for_eng --dir "$DIR" --roles target1,target2 --who kai-399 --job "#399·AN" \
  --purpose "cs #399: hye_for_eng retranslate+respell $NIGHT (Kai YES 1 Dec 17:49Z)" >> "$LOG" 2>&1; rc=$?
node tools/course-optimization/queue-audio-pass.cjs hye_for_eng --reason "hye retranslate+respell #399 $NIGHT" >> "$LOG" 2>&1
node ~/command-surface/tools/cs-wake-send.cjs bfa324f9-e468-40b1-a189-4995c2b5b7b3 "WAKE: hye render $NIGHT finished, exit $rc: $(grep '^DONE' "$LOG" | tail -1 | cut -c1-400)"
