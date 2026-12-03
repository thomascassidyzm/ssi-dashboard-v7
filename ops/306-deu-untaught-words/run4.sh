#!/bin/bash
# cs #306·AO seed 83 (Kai 3 Dec 11:28Z: split LEGO S0083L03 "I agree with that | ich stimme dem zu"; the 11:21Z "with that | dem" plan never wrote): after cs-long-306-deu-followup ends and a writer slot is free, apply s83-apply-body.json
# (new LEGO + seed row moved + 9 rows), voice + link, read back, confirm S0083L01's human-authored
# intro clip is unchanged (9e2908f1), re-scan, wake. Bounded 4 h.
cd "$(dirname "$0")"; R=$(cd ../.. && pwd); E=$HOME/ssi-evidence/ssi-dashboard-v7/ops/306-deu-untaught-words
M=""
for i in $(seq 1 480); do ! systemctl --user is-active -q cs-long-306-deu-followup && ./writer-check.sh && break; sleep 30; done
if systemctl --user is-active -q cs-long-306-deu-followup || ! ./writer-check.sh; then M="TIMED OUT after 4h waiting for followup / writer slot; seed 83 not applied"; fi
if [ -z "$M" ]; then
  node "$R/tools/agent-admin/call.cjs" --key kai --agent kai-306-deu-untaught POST /api/admin/course-edit/deu_for_eng/edit-batch --body-file s83-apply-body.json > s83-apply-result.json 2>&1
  sed -n '/^{/,$p' s83-apply-result.json | grep -q '"applied": *true' || M="SEED 83 APPLY REFUSED - see s83-apply-result.json; no audio run"
fi
if [ -z "$M" ]; then
  PLAN_FILE=s83-audio-plan.json PFX=s83- CHAR_CAP=1500 node apply.cjs audio > s83-audio.log 2>&1
  PLAN_FILE=s83-audio-plan.json PFX=s83- node apply.cjs readback > s83-readback.log 2>&1
  mkdir -p "$E/after4"
  curl -s -m 120 http://localhost:3470/api/production/deu_for_eng/seeds -o "$E/after4/seeds-route.json"
  INTRO=$(jq -r '.seeds[]|select(.seed_number==83)|.legos[]|select(.lego_id=="S0083L01")|"\(.target_text) \(.presentation_audio_id)"' "$E/after4/seeds-route.json")
  node live-dump.cjs "$E/after4/seeds-route.json" "$E/after4/deu_for_eng.dump.json" && (cd "$R" && node tools/nightly-course-scan/analyse.cjs "$E/after4/deu_for_eng.dump.json") > after4-scan.log 2>&1
  node classify.cjs "$E/after4/deu_for_eng.hits.json" > after4-classified.txt 2>&1
  M="WAKE: #306 seed 83 done - $(grep -m1 '^audio' s83-audio.log) | $(tail -1 s83-readback.log | cut -c1-160) | S0083L01 intro: $INTRO | after4: $(head -1 after4-classified.txt)"
fi
node "$HOME/command-surface/tools/cs-wake-send.cjs" 8fd60a4a-7f59-45da-b43a-08af13c89765 "$M"
