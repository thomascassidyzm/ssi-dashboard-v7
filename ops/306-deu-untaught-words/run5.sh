#!/bin/bash
# cs #306·AO seed 525 twin (Kai 3 Dec 11:25Z): after cs-long-306-deu-s83 ends and a writer slot is free, apply s525-apply-body.json
# (delete S0525L02U01 "in order to check…", move the seed-English row S0525L01U06 under L02 with its clips; 0 chars), read back, wake.
cd "$(dirname "$0")"; R=$(cd ../.. && pwd)
M=""
for i in $(seq 1 480); do ! systemctl --user is-active -q cs-long-306-deu-s83 && ./writer-check.sh && break; sleep 30; done
if systemctl --user is-active -q cs-long-306-deu-s83 || ! ./writer-check.sh; then M="TIMED OUT after 4h waiting for s83 / writer slot; seed 525 not applied"; fi
if [ -z "$M" ]; then
  node "$R/tools/agent-admin/call.cjs" --key kai --agent kai-306-deu-untaught POST /api/admin/course-edit/deu_for_eng/edit-batch --body-file s525-apply-body.json > s525-apply-result.json 2>&1
  sed -n '/^{/,$p' s525-apply-result.json | grep -q '"applied": *true' || M="SEED 525 APPLY REFUSED - see s525-apply-result.json"
fi
if [ -z "$M" ]; then
  curl -s -m 120 http://localhost:3470/api/production/deu_for_eng/seeds | jq -r '.seeds[]|select(.seed_number==525)|.legos[]|"\(.lego_id) rows=\(.basket_phrases|length)", (.basket_phrases[]|"  \(.id|split(":")[1]) \(.known_text)|\(.target_text) silent=\([.known_audio_id,.target1_audio_id,.target2_audio_id]|map(select(.==null))|length)")' > s525-readback.txt
  M="WAKE: #306 seed 525 done - $(sed -n '/^{/,$p' s525-apply-result.json | jq -r .event_id) | $(grep -E 'rows=|L01U06|L02U01' s525-readback.txt | tr '\n' ' ' | cut -c1-300)"
fi
node "$HOME/command-surface/tools/cs-wake-send.cjs" 8fd60a4a-7f59-45da-b43a-08af13c89765 "$M"
