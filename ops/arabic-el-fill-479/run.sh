#!/usr/bin/env bash
# cs #479 (Kai GO 26 Dec 2026): fill every lane whose voice is cast and configured, skipping blocked ones until they open.
# The fill stops just before the credit renewal (exit 3) and goes again two minutes after it.
cd "$(dirname "$0")/../.." || exit 1
E=/home/tomcassidy/ssi-evidence/ssi-dashboard-v7/tools/audio/arabic-el-fill-479
T=tools/audio/arabic-el-fill.cjs
export CS_WAKE_TO=21e89436-8fe2-4d6a-93d4-9c6d8ff1222a
# Two at once (27 Dec 06:34Z): five at once took 43-85 s a clip after a memory pause and tripped the 60 s stop; two took 7-9 s.
c=3
while [ $c = 3 ]; do
  node $T fill --parallel 2 --idle-min 2880; c=$?
  [ $c = 3 ] && sleep 140
done
S=$(node $T status | tr -d '\n' | cut -c1-900)
node ~/command-surface/tools/cs-wake-send.cjs $CS_WAKE_TO "WAKE: ElevenLabs fill ended, exit $c, $(cat $E/last-stop.txt 2>/dev/null | cut -c1-400) | $S"
