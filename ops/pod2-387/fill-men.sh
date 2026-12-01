#!/bin/bash
# Pod 2 North men's English stand-ins (cs #387·AN): one POST /api/audio/render per line (the one audio route), then link-clip
# fill-only onto that line's known slot. Stops at the FIRST refusal or failure, never retries (CLAUDE.md audio rule).
cd "$(dirname "$0")"
LOG=fill-men.log; touch $LOG
# Resumable: a line already logged OK is skipped (a deploy drain answers POPTY_RESTARTING, nothing spent).
while IFS= read -r body; do
  sid=$(printf '%s' "$body" | node -pe 'JSON.parse(require("fs").readFileSync(0)).podSentenceId')
  grep -q "^OK $sid " $LOG && continue
  r=$(printf '%s' "$body" | curl -s -m 300 -X POST http://localhost:3470/api/audio/render -H 'Content-Type: application/json' -H 'x-agent-id: cs-pod2-north' --data-binary @-)
  aid=$(printf '%s' "$r" | node -pe 'const j=JSON.parse(require("fs").readFileSync(0));j.ok?j.audioId:""' 2>/dev/null)
  if [ -z "$aid" ]; then echo "STOP render $sid $r" >> $LOG; exit 1; fi
  l=$(curl -s -m 120 -X POST http://localhost:3470/api/production/cym_n_for_eng/link-clip -H 'Content-Type: application/json' -H 'x-agent-id: cs-pod2-north' -d "{\"links\":[{\"podSentenceId\":\"$sid\",\"role\":\"known\",\"audioId\":\"$aid\"}]}")
  ok=$(printf '%s' "$l" | node -pe 'JSON.parse(require("fs").readFileSync(0)).ok' 2>/dev/null)
  # RACE: the store's own autolink filled the slot with this same clip between read and write. Ask once more (a link spends
  # nothing): a slot already holding this clip answers ok.
  if [ "$ok" != "true" ] && printf '%s' "$l" | grep -q '"code":"RACE"'; then
    sleep 3
    l=$(curl -s -m 120 -X POST http://localhost:3470/api/production/cym_n_for_eng/link-clip -H 'Content-Type: application/json' -H 'x-agent-id: cs-pod2-north' -d "{\"links\":[{\"podSentenceId\":\"$sid\",\"role\":\"known\",\"audioId\":\"$aid\"}]}")
    ok=$(printf '%s' "$l" | node -pe 'JSON.parse(require("fs").readFileSync(0)).ok' 2>/dev/null)
  fi
  if [ "$ok" != "true" ]; then echo "STOP link $sid $aid $l" >> $LOG; exit 1; fi
  echo "OK $sid $aid $(printf '%s' "$r" | node -pe 'const j=JSON.parse(require("fs").readFileSync(0));j.source+" "+j.charsSpent')" >> $LOG
done < men-bodies.jsonl
echo DONE >> $LOG
