#!/usr/bin/env bash
# cs #799 (Kai yes, 18 Dec): resume the #924 ara_eg target1 ElevenLabs fill (stopped 17 Dec 17:57:19Z by an estate-wide unit
# teardown, not a person) with the unchanged tool. Real-credit floor: stop when ElevenLabs remaining < 220,000
# (read from :3470/api/audio/provider-usage/elevenlabs before every try). Counted-char cap 270,000 ~= floor at 0.22 credit/char.
W=/home/tomcassidy/watson-work/ssi-dashboard-v7/799-ara-eg-elevenlabs-fill-why-stopp
T=$W/tools/audio/ara-eg-t1-fill.cjs
R=~/ssi-evidence/ssi-dashboard-v7/tools/audio/ara-eg-t1-fill/render.jsonl.refused
cd $W
real() { curl -s -m 20 localhost:3470/api/audio/provider-usage/elevenlabs | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).remaining)}catch{console.log("")}})'; }
M=""
for try in $(seq 1 60); do
  B=$(real); echo "real remaining before try $try: ${B:-unreadable} at $(date -u)"
  if [ -n "$B" ] && [ "$B" -lt 220000 ]; then M="ara-eg fill STOPPED at real floor: $B < 220000"; break; fi
  node $T fill --parallel 3 --max-chars 270000 --gap-ms 0 && break
  last=$(tail -1 $R 2>/dev/null)
  case "$last" in *'"status":503'*|*'re-record gate'*|*'schema cache'*) echo "transient at $(date -u) - waiting 3 min"; sleep 180;;
    *) M="ara-eg fill STOPPED: ${last:0:300}"; break;; esac
done
if [ -z "$M" ]; then node $T link --batch 500 && M="ara-eg fill+link done: $(node $T status | tr -d '\n' | cut -c1-300) real=$(real)" || M="ara-eg link FAILED real=$(real)"; fi
node ~/command-surface/tools/cs-wake-send.cjs 74012a3b-ead1-423f-bc5e-b4c440bb8c4e "$M"
