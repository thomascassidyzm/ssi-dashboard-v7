#!/usr/bin/env bash
# cs #305·AO: one real render per needed clip through Popty's ONE audio route (library first, no retries; a refusal
# is recorded and left). Run AFTER the rows exist (rows-*.batch.json applied). Answers -> renders.jsonl.
set -u
cd "$(dirname "$0")/../.."
D=ops/305-spa-eng-missing-legos
: > $D/renders.jsonl
jq -c '.renders[]' $D/needs.json | while IFS= read -r line; do
  role=$(jq -r .role <<<"$line"); text=$(jq -r .text <<<"$line"); kt=$(jq -r '.knownText // empty' <<<"$line"); key=$(jq -r .key <<<"$line")
  args=(--course spa_for_eng --role "$role" --text "$text" --purpose "cs #305·AO spa_for_eng card 2 L27 missing LEGOs (Kai YES 3 Dec 10:04Z)")
  [ -n "$kt" ] && args+=(--known "$kt")
  out=$(AGENT_ID=kai-305-spa-eng-missing-legos node tools/audio/render.cjs "${args[@]}" 2>&1); rc=$?
  jq -cn --arg k "$key" --argjson rc $rc --arg o "$out" '{key:$k, rc:$rc, res:(try ($o|fromjson) catch {raw:$o})}' >> $D/renders.jsonl
done
