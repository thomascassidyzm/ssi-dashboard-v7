#!/usr/bin/env bash
# cs #274: ara_eg target1 EL fill under Kai's 16 Dec yes. Cap: 150,000 NEW chars past the 26,119 already logged (= 176,119
# cumulative); EL Turbo bills <=1 credit/char, so this can never pass 150,000 credits. Any refusal (402 or other) STOPS — no
# retry, no wait-for-tomorrow. 500-text first slice, then the rest, then the link pass, then wake the job.
cd "$(dirname "$0")/../.."
export RETRY_TRANSIENT=1   # 429/502/503/504 say nothing was rendered: wait and re-send; 402 and every other 4xx stay final
T=tools/audio/ara-eg-t1-fill.cjs; CAP=176119
if node $T fill --parallel 3 --gap-ms 0 --limit 500 --max-chars $CAP && node $T fill --parallel 3 --gap-ms 0 --max-chars $CAP; then R="fill finished"; else R="fill STOPPED: $(tail -1 ~/ssi-evidence/ssi-dashboard-v7/tools/audio/ara-eg-t1-fill/render.jsonl.refused | cut -c1-250)"; fi
node $T link --batch 500 && L="linked" || L="link FAILED"
M="ara-eg-t1 #274: $R; $L; $(node $T status 2>/dev/null | tr -d '\n ' | cut -c1-300)"
node ~/command-surface/tools/cs-wake-send.cjs 1603e06e-639b-42fe-937e-f2b2a32fbd12 "$M"
