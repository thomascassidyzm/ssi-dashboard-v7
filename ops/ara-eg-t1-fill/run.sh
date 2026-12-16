#!/usr/bin/env bash
# cs #274: ara_eg target1 EL fill, whole remainder (Kai 16 Dec 11:49Z: cap is a loop guard, not a spend limit). Loop guards:
# texts already in render.jsonl never re-sent, library first (EXISTS_IN_LANGUAGE donor), any 402/4xx STOPS, link pass refused if
# any text was rendered twice. 500-text slice, then the rest, then link, then wake the job.
cd "$(dirname "$0")/../.."
export RETRY_TRANSIENT=1   # 429/502/503/504 say nothing was rendered: wait and re-send; 402 and every other 4xx stay final
T=tools/audio/ara-eg-t1-fill.cjs; CAP=10000000   # Kai 16 Dec 11:49Z: no spend cap; guard + provider limit are the ceiling
if node $T fill --parallel 3 --gap-ms 0 --limit 500 --max-chars $CAP && node $T fill --parallel 3 --gap-ms 0 --max-chars $CAP; then R="fill finished"; else R="fill STOPPED: $(tail -1 ~/ssi-evidence/ssi-dashboard-v7/tools/audio/ara-eg-t1-fill/render.jsonl.refused | cut -c1-250)"; fi
D=$(node -e 'const l=require("fs").readFileSync(process.argv[1],"utf8").split("\n").filter(Boolean).map(x=>JSON.parse(x).text);console.log(l.length-new Set(l).size)' ~/ssi-evidence/ssi-dashboard-v7/tools/audio/ara-eg-t1-fill/render.jsonl)
[ "$D" = 0 ] || R="$R; LOOP GUARD: $D texts rendered twice, link pass skipped"
[ "$D" = 0 ] && node $T link --batch 500 && L="linked" || L="link FAILED"
M="ara-eg-t1 #274: $R; $L; $(node $T status 2>/dev/null | tr -d '\n ' | cut -c1-300)"
node ~/command-surface/tools/cs-wake-send.cjs 1603e06e-639b-42fe-937e-f2b2a32fbd12 "$M"
