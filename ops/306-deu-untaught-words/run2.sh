#!/bin/bash
# cs #306·AO successor: after cs-long-306-deu-untaught ends, voice + link the 22-row re-plan (replan2-plan.json), read it back,
# re-scan live, and wake the job. Bounded: 4 h waiting for the first unit / a writer slot.
cd "$(dirname "$0")"; R=$(cd ../.. && pwd); E=$HOME/ssi-evidence/ssi-dashboard-v7/ops/306-deu-untaught-words
M=""
for i in $(seq 1 480); do ! systemctl --user is-active -q cs-long-306-deu-untaught && ./writer-check.sh && break; sleep 30; done
systemctl --user is-active -q cs-long-306-deu-untaught && M="TIMED OUT after 4h waiting for the first unit; replan2 audio not run"
if [ -z "$M" ]; then
  PLAN_FILE=replan2-plan.json PFX=replan2- CHAR_CAP=9000 node apply.cjs audio > replan2-audio.log 2>&1
  PLAN_FILE=replan2-plan.json PFX=replan2- node apply.cjs readback > replan2-readback.log 2>&1
  node apply.cjs readback > readback.log 2>&1
  mkdir -p "$E/after2"
  curl -s -m 120 http://localhost:3470/api/production/deu_for_eng/seeds -o "$E/after2/seeds-route.json"
  node live-dump.cjs "$E/after2/seeds-route.json" "$E/after2/deu_for_eng.dump.json" && (cd "$R" && node tools/nightly-course-scan/analyse.cjs "$E/after2/deu_for_eng.dump.json") > after2-scan.log 2>&1
  node classify.cjs "$E/after2/deu_for_eng.hits.json" > after2-classified.txt 2>&1
  M="WAKE: #306 replan2 done - $(grep -m1 '^audio' replan2-audio.log) | $(tail -1 replan2-readback.log | cut -c1-200) | main $(tail -1 readback.log | cut -c1-120) | after2: $(head -1 after2-classified.txt)"
fi
node "$HOME/command-surface/tools/cs-wake-send.cjs" 8fd60a4a-7f59-45da-b43a-08af13c89765 "$M"
