#!/bin/bash
# Pod 3 English stand-ins (cs #947·AO), copied from ops/pod2-387/fill-men.sh: one POST /api/audio/render per line (the one
# audio route; library first, so South's identical English links North's clips free), then link-clip fill-only onto that
# line's known slot. Stops at the FIRST refusal or failure, never retries (CLAUDE.md audio rule). Resumable from its log.
#   ops/pod3-947/fill.sh n-men      (bodies n-men-bodies.jsonl, log n-men.log)
#   DRY=1 ops/pod3-947/fill.sh n-men  (dryRun every body, nothing linked; log n-men.dry.log)
cd "$(dirname "$0")"
SET=$1; [ -f "$SET-bodies.jsonl" ] || { echo "no $SET-bodies.jsonl"; exit 64; }
LOG=$SET${DRY:+.dry}.log; touch $LOG
while IFS= read -r body; do
  sid=$(printf '%s' "$body" | node -pe 'JSON.parse(require("fs").readFileSync(0)).podSentenceId')
  course=${sid%%:*}
  grep -q "^OK $sid " $LOG && continue
  [ -z "$DRY" ] && grep -q "^HOLD $sid " $LOG && continue
  [ -n "$DRY" ] && body=$(printf '%s' "$body" | node -pe 'JSON.stringify({...JSON.parse(require("fs").readFileSync(0)),dryRun:true})')
  r=$(printf '%s' "$body" | curl -s -m 300 -X POST http://localhost:3470/api/audio/render -H 'Content-Type: application/json' -H 'x-agent-id: cs-947-pod3' --data-binary @-)
  if [ -n "$DRY" ]; then
    ok=$(printf '%s' "$r" | node -pe 'const j=JSON.parse(require("fs").readFileSync(0));j.ok?"OK":""' 2>/dev/null)
    if [ -z "$ok" ]; then echo "STOP dry $sid $r" >> $LOG; exit 1; fi
    echo "OK $sid $(printf '%s' "$r" | node -pe 'const j=JSON.parse(require("fs").readFileSync(0));[j.source,j.charsSpent??j.chars??"",j.voiceId||""].join(" ")')" >> $LOG
    continue
  fi
  aid=$(printf '%s' "$r" | node -pe 'const j=JSON.parse(require("fs").readFileSync(0));j.ok?j.audioId:""' 2>/dev/null)
  # EXISTS_IN_LANGUAGE: these English words are already a clip in another voice; lifting it needs a re-record grant this job
  # does not hold (Aran's aran: token is his to give). HOLD the line, render nothing, carry on; every other refusal stops.
  if [ -z "$aid" ] && printf '%s' "$r" | grep -q '"code":"EXISTS_IN_LANGUAGE"'; then grep -q "^HOLD $sid " $LOG || echo "HOLD $sid EXISTS_IN_LANGUAGE $(printf '%s' "$r" | node -pe 'JSON.parse(require("fs").readFileSync(0)).existing.map(e=>e.audioId+"/"+e.voiceId+"/"+e.courseCode).join(",")')" >> $LOG; continue; fi
  if [ -z "$aid" ]; then echo "STOP render $sid $r" >> $LOG; exit 1; fi
  link() { curl -s -m 120 -X POST http://localhost:3470/api/production/$course/link-clip -H 'Content-Type: application/json' -H 'x-agent-id: cs-947-pod3' -d "{\"links\":[{\"podSentenceId\":\"$sid\",\"role\":\"known\",\"audioId\":\"$aid\"}]}"; }
  l=$(link); ok=$(printf '%s' "$l" | node -pe 'JSON.parse(require("fs").readFileSync(0)).ok' 2>/dev/null)
  # RACE: the store's own autolink filled the slot with this same clip between read and write; one more ask spends nothing.
  if [ "$ok" != "true" ] && printf '%s' "$l" | grep -q '"code":"RACE"'; then sleep 3; l=$(link); ok=$(printf '%s' "$l" | node -pe 'JSON.parse(require("fs").readFileSync(0)).ok' 2>/dev/null); fi
  if [ "$ok" != "true" ]; then echo "STOP link $sid $aid $l" >> $LOG; exit 1; fi
  echo "OK $sid $aid $(printf '%s' "$r" | node -pe 'const j=JSON.parse(require("fs").readFileSync(0));j.source+" "+j.charsSpent')" >> $LOG
done < $SET-bodies.jsonl
echo DONE >> $LOG
