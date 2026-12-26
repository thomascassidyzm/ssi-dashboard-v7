#!/usr/bin/env bash
# cs #479: the ElevenLabs balance just before the 14:01:16Z renewal and again at 14:10Z, then wake the job with both.
cd "$(dirname "$0")/../.." || exit 1
at() { local s=$(( $(date -ud "$1" +%s) - $(date +%s) )); [ $s -gt 0 ] && sleep $s; date -u +%H:%M:%SZ; curl -s -m 60 http://localhost:3470/api/audio/provider-usage/elevenlabs | cut -c1-400; }
B=$(at "2026-12-26 14:00:30"); A=$(at "2026-12-26 14:10:00")
node ~/command-surface/tools/cs-wake-send.cjs 21e89436-8fe2-4d6a-93d4-9c6d8ff1222a "WAKE: ElevenLabs balance before renewal: $B | after: $A"
