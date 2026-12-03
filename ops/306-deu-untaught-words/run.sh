#!/bin/bash
# cs #306·AO: the live half, run as systemd unit cs-long-306-deu-untaught. Waits (bounded 4 h) for a writer slot, then
# text apply (signed) → audio dry → audio (cap 16k chars) + links → readback → live re-scan into the evidence folder → wake.
cd "$(dirname "$0")"; R=$(cd ../.. && pwd); E=$HOME/ssi-evidence/ssi-dashboard-v7/ops/306-deu-untaught-words
M=""
for i in $(seq 1 480); do ./writer-check.sh && break; sleep 30; done
if ! ./writer-check.sh; then M="TIMED OUT after 4h waiting for a writer slot; nothing written"; fi
if [ -z "$M" ]; then
  node apply.cjs precheck && node apply.cjs text || M="TEXT APPLY FAILED - see batch-*-apply-result.json"
fi
if [ -z "$M" ]; then
  node apply.cjs audio --dry > audio-dry.log 2>&1
  ./writer-check.sh || sleep 120
  node apply.cjs audio > audio.log 2>&1
  node apply.cjs readback > readback.log 2>&1
  mkdir -p "$E/after"
  curl -s -m 120 http://localhost:3470/api/production/deu_for_eng/seeds -o "$E/after/seeds-route.json"
  node live-dump.cjs "$E/after/seeds-route.json" "$E/after/deu_for_eng.dump.json" && (cd "$R" && node tools/nightly-course-scan/analyse.cjs "$E/after/deu_for_eng.dump.json") > after-scan.log 2>&1
  node classify.cjs "$E/after/deu_for_eng.hits.json" > after-classified.txt 2>&1
  M="WAKE: #306 live half done - $(tail -1 audio.log) | $(tail -1 readback.log) | after: $(head -1 after-classified.txt)"
fi
node "$HOME/command-surface/tools/cs-wake-send.cjs" 8fd60a4a-7f59-45da-b43a-08af13c89765 "$M"
