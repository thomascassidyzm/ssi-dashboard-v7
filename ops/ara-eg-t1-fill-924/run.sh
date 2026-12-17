#!/usr/bin/env bash
# cs #924 (Kai GO 17 Dec 11:07Z): finish ara_eg target1 on ElevenLabs with the unchanged cs #633 tool, cumulative cap
# 210,000 Popty chars (~53k left x1.15 over 148,957 done). Waits out 503s and the transient re-record-gate 500
# (nothing rendered), stops on anything else, then links (link.jsonl = rollback) and wakes job 924.
T=/home/tomcassidy/watson-work/ssi-dashboard-v7/633-egyptian-arabic-target1-elevenla/tools/audio/ara-eg-t1-fill.cjs
R=~/ssi-evidence/ssi-dashboard-v7/tools/audio/ara-eg-t1-fill/render.jsonl.refused
cd /home/tomcassidy/watson-work/ssi-dashboard-v7/633-egyptian-arabic-target1-elevenla
M=""
for try in $(seq 1 40); do
  node $T fill --parallel 3 --max-chars 210000 --gap-ms 0 && break
  last=$(tail -1 $R 2>/dev/null)
  case "$last" in *'"status":503'*|*'re-record gate'*|*'schema cache'*) echo "transient at $(date -u) - waiting 3 min"; sleep 180;;
    *) M="ara-eg fill STOPPED: ${last:0:300}"; break;; esac
done
if [ -z "$M" ]; then node $T link --batch 500 && M="ara-eg fill+link done: $(node $T status | tr -d '\n' | cut -c1-400)" || M="ara-eg link FAILED"; fi
node ~/command-surface/tools/cs-wake-send.cjs dc24db88-ab5e-47ef-b703-bf36be0f6089 "$M"
