#!/bin/bash
# cs #306·AO: after the seed-525 step, build + publish the listening page (listen.cjs, 0 chars), wake. Bounded.
cd "$(dirname "$0")"
for i in $(seq 1 480); do ! systemctl --user is-active -q cs-long-306-deu-s525 && break; sleep 30; done
node listen.cjs > listen.log 2>&1
URL=$(grep -oE 'https?://[^ ]+/d/[A-Za-z0-9]+' listen.log | tail -1)
M="WAKE: #306 listening page - $(grep -m1 '^clips' listen.log) | $(grep -m1 STOP listen.log) | url ${URL:-none} | s525: $(sed -n '/^{/,$p' s525-apply-result.json 2>/dev/null | jq -r .event_id 2>/dev/null)"
node "$HOME/command-surface/tools/cs-wake-send.cjs" 8fd60a4a-7f59-45da-b43a-08af13c89765 "$M"
