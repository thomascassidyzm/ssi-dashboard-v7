#!/usr/bin/env bash
# Supported Surface wake: bounded GET-only check, no audio processing and no database client.
set -eu
test -n "${CS_JOB_ID:-}"
test -n "${CS_CONV_TOKEN:-}"
deadline=$(( $(date +%s) + 7200 ))
message='TIMED OUT: round-3 microphone pod is still incomplete after two hours. Recheck the live pod; report its exact missing lines. Do not invent or substitute takes.'
while [ "$(date +%s)" -lt "$deadline" ]; do
  if payload=$(curl --max-time 20 -fsS 'http://localhost:3470/api/pods/zzz_test2_for_eng/tom-english-mic-20261204-r3') &&
     printf '%s' "$payload" | jq -e '(.sentences | length) == 10 and all(.sentences[]; .target_audio_id != null)' >/dev/null; then
    message='WAKE: all ten round-3 sentences now have audio IDs. Resume cs/952-popty-mic-comparison-item-2-offl: read ops/tom-mic-offline-952/progress.txt, refresh live identity, regenerate the offline audition and publish with clip-page. Verify provenance if available; keep any capture-metadata gap explicit. No merge, live audio replacement or deployment authorised.'
    break
  fi
  sleep 60
done
node /home/tomcassidy/command-surface/tools/cs-wake-send.cjs "$CS_JOB_ID" "$message"
