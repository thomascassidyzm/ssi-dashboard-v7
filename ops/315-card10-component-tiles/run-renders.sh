#!/usr/bin/env bash
# cs #315: one render per needed clip through Popty's ONE audio route (library first, no retries; a refusal is recorded and left).
set -u
cd "$(dirname "$0")/../.."
D=ops/315-card10-component-tiles
: > $D/renders.jsonl
jq -c '.[]' $D/needs.json | while IFS= read -r line; do
  c=$(jq -r .course <<<"$line"); role=$(jq -r .role <<<"$line"); text=$(jq -r .text <<<"$line"); kt=$(jq -r '.known // empty' <<<"$line")
  args=(--course "$c" --role "$role" --text "$text" --purpose "cs #315 card 10 component tiles (Kai YES 3 Dec 10:38Z)")
  [ -n "$kt" ] && args+=(--known "$kt")
  out=$(AGENT_ID=kai-315-card10-tiles node tools/audio/render.cjs "${args[@]}" 2>&1); rc=$?
  jq -cn --arg c "$c" --arg r "$role" --arg t "$text" --argjson rc $rc --arg o "$out" '{course:$c, role:$r, text:$t, rc:$rc, res:(try ($o|fromjson) catch {raw:$o})}' >> $D/renders.jsonl
done
