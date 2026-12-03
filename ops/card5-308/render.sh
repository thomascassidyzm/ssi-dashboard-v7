#!/usr/bin/env bash
# cs #308·AO — every slot of renders-<course>.json through the one audio route (tools/audio/render.cjs, unchanged). Voice left to
# the route, which is voice-bound to the course cast (58ddbeb6b). Targets carry --known (the row's English) so the gender-prep
# guard reads it; LEGO and presentation slots carry --lego. argv: <course> dry|real. One JSON line per slot appended to
# renders-<course>-<mode>.jsonl. A refusal is recorded and never retried.
set -u; c=$1; mode=$2; cd "$(dirname "$0")"; out=renders-$c-$mode.jsonl
jq -c '.[]' "${3:-renders-$c.json}" | while IFS= read -r r; do
  role=$(jq -r .role <<<"$r"); text=$(jq -r .text <<<"$r"); key=$(jq -r .key <<<"$r"); kn=$(jq -r '.knownText // ""' <<<"$r"); lego=$(jq -r '.lego // ""' <<<"$r")
  args=(--course "$c" --role "$role" --text "$text" --job "#308·AO" --purpose "cs #308·AO card 5 untaught-word fix (Kai YES 3 Dec 10:14Z) $key $role")
  [[ -n $lego ]] && args+=(--lego "$lego")
  [[ $role != known && $role != presentation && -n $kn ]] && args+=(--known "$kn")
  [[ $mode == dry ]] && args+=(--dry-run)
  res=$(AGENT_ID=kai-308-ao node ../../tools/audio/render.cjs "${args[@]}" 2>&1); rc=$?
  jq -nc --argjson r "$r" --argjson rc $rc --arg res "$res" '$r + {rc:$rc,res:(try ($res|fromjson) catch $res)}' >> "$out"
  echo "$key $role rc=$rc $(jq -c '{source,code,voiceId,chars:(.charsSpent // .wouldSpendChars),audioId}' <<<"$res" 2>/dev/null || echo "$res" | head -c 200)"
done
