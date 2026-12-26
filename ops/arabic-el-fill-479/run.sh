#!/usr/bin/env bash
# cs #479 (Kai GO 26 Dec 2026): wait for the Voice Lab cast, then fill every lane that has a voice. The fill stops just
# before the credit renewal (exit 3); unused credits carry over, so it goes again two minutes after the renewal.
cd "$(dirname "$0")/../.." || exit 1
E=/home/tomcassidy/ssi-evidence/ssi-dashboard-v7/tools/audio/arabic-el-fill-479
T=tools/audio/arabic-el-fill.cjs
node $T ready --minutes 235; c=$?
if [ $c = 0 ]; then
  node $T fill --parallel 5 --idle-min 30; c=$?
  if [ $c = 3 ]; then sleep 140; node $T fill --parallel 5 --idle-min 30; c=$?; fi
fi
S=$(node $T status | tr -d '\n' | cut -c1-900)
node ~/command-surface/tools/cs-wake-send.cjs 21e89436-8fe2-4d6a-93d4-9c6d8ff1222a "WAKE: arabic ElevenLabs fill ended, exit $c, $(cat $E/last-stop.txt 2>/dev/null | cut -c1-400) | $S"
