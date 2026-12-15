#!/usr/bin/env bash
# cs #633: wait (bounded, 2 h) until Popty's render door answers a dry run without MODULE_NOT_FOUND / GENDER_PREP_MISSING, then run the fill.
cd "$(dirname "$0")/../.."
B='{"courseCode":"ara_eg_for_eng","role":"target1","text":"بحاول أتعلم","voiceId":"elevenlabs_7tYlydnhbYm2mbNNKJYT","voiceBound":true,"purpose":"health check cs #633","dryRun":true}'
for i in $(seq 1 240); do
  r=$(curl -s -m 30 -X POST localhost:3470/api/audio/render -H 'Content-Type: application/json' -H 'x-agent-id: kai-633' -d "$B")
  case "$r" in *MODULE_NOT_FOUND*|*GENDER_PREP_MISSING*|*POPTY_RESTARTING*|"") sleep 30;; *) mv ops/ara-eg-t1-fill/run.log ops/ara-eg-t1-fill/run-$(date +%s).log 2>/dev/null; exec ops/ara-eg-t1-fill/run.sh > ops/ara-eg-t1-fill/run.log 2>&1;; esac
done
node ~/command-surface/tools/cs-wake-send.cjs 571b297f-558d-4977-b31d-52a982804a5a "ara-eg-t1: TIMED OUT after 2h - Popty render door still broken: ${r:0:300}"
