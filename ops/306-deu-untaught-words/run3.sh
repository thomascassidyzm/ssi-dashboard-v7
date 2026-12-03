#!/bin/bash
# cs #306·AO seed-sentence follow-up (seeds 98/195/657; 525 + 83/84 held): after cs-long-306-deu-replan2 ends (its recordings and
# read-back done), apply fu-apply-body.json through the Kai-signed door (every op carries expect = live text, so a moved row
# is refused, not overwritten), voice + link the new/reworded rows and the two intros, read back, re-scan, wake. Bounded 4 h.
cd "$(dirname "$0")"; R=$(cd ../.. && pwd); E=$HOME/ssi-evidence/ssi-dashboard-v7/ops/306-deu-untaught-words
M=""
for i in $(seq 1 480); do ! systemctl --user is-active -q cs-long-306-deu-replan2 && ! systemctl --user is-active -q cs-long-306-deu-untaught && ./writer-check.sh && break; sleep 30; done
systemctl --user is-active -q cs-long-306-deu-replan2 && M="TIMED OUT after 4h waiting for replan2; follow-up not applied"
if [ -z "$M" ]; then
  node "$R/tools/agent-admin/call.cjs" --key kai --agent kai-306-deu-untaught POST /api/admin/course-edit/deu_for_eng/edit-batch --body-file fu-apply-body.json > fu-apply-result.json 2>&1
  sed -n '/^{/,$p' fu-apply-result.json | grep -q '"applied": *true' || M="FOLLOW-UP TEXT APPLY REFUSED - see fu-apply-result.json; no audio run"
fi
if [ -z "$M" ]; then
  PLAN_FILE=fu-audio-plan.json PFX=fu- CHAR_CAP=4000 node apply.cjs audio > fu-audio.log 2>&1
  PLAN_FILE=fu-audio-plan.json PFX=fu- node apply.cjs readback > fu-readback.log 2>&1
  mkdir -p "$E/after3"
  curl -s -m 120 http://localhost:3470/api/production/deu_for_eng/seeds -o "$E/after3/seeds-route.json"
  node live-dump.cjs "$E/after3/seeds-route.json" "$E/after3/deu_for_eng.dump.json" && (cd "$R" && node tools/nightly-course-scan/analyse.cjs "$E/after3/deu_for_eng.dump.json") > after3-scan.log 2>&1
  node classify.cjs "$E/after3/deu_for_eng.hits.json" > after3-classified.txt 2>&1
  M="WAKE: #306 follow-up done - $(grep -m1 '^audio' fu-audio.log) | $(tail -1 fu-readback.log | cut -c1-200) | after3: $(head -1 after3-classified.txt)"
fi
node "$HOME/command-surface/tools/cs-wake-send.cjs" 8fd60a4a-7f59-45da-b43a-08af13c89765 "$M"
