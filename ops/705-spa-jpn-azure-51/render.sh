#!/usr/bin/env bash
# cs #705·AT — re-voice the 4 Azure known takes of the cs #302·AO set in cast Yuzuki (Kai 10 Dec, d/4561a48e item 046). argv: dry|real
set -u; mode=$1; cd "$(dirname "$0")"; out=renders-$mode.jsonl
while IFS=$'\t' read -r slot text cur; do
  args=(--approval "kai:2026-12-10:Kai d/4561a48e item 046 replace Azure takes" --course spa_for_jpn --role known --text "$text" --voice cartesia_cb21b4af-0e46-44f7-9128-51be7f898311 --job "#705·AT" --purpose "cs #705·AT spa_for_jpn Azure->Cartesia of #302·AO set (Kai 10 Dec) $slot")
  [[ $mode == dry ]] && args+=(--dry-run)
  res=$(AGENT_ID=kai-705-at node ../../tools/audio/render.cjs "${args[@]}" 2>&1); rc=$?
  jq -nc --arg slot "$slot" --arg text "$text" --arg cur "$cur" --argjson rc $rc --arg res "$res" '{slot:$slot,text:$text,current:$cur,rc:$rc,res:(try ($res|fromjson) catch $res)}' >> "$out"
  echo "$slot rc=$rc $(jq -c '{source,code,voiceId,chars:(.charsSpent // .wouldSpendChars),audioId}' <<<"$res" 2>/dev/null || echo "$res")"
done < slots.tsv
