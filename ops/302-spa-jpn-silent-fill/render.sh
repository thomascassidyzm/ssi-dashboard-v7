#!/usr/bin/env bash
# cs #302·AO — each RENDER slot of slots.json through the one audio route (tools/audio/render.cjs, unchanged), course cast
# voice, named explicitly from GET :3470/api/courses/spa_for_jpn/voice-config/resolved (3 Dec 10:1xZ):
# known Yuzuki cb21b4af, target1 Maite b738fa95, target2 Thiago 21c2f7ab — so the voice is certain, not inferred. Target renders carry --known (the row's Japanese) so the gender-prep guard reads the known side;
# LEGO slots carry --lego. argv: dry|real. One line per slot appended to renders-<mode>.jsonl. A refusal is never retried.
set -u; mode=$1; cd "$(dirname "$0")"; out=renders-$mode.jsonl
python3 -c "
import json
s=json.load(open('slots.json')); known={x['slot']:x['say'] for x in s if x['role']=='known'}
for x in s:
    if x['action']=='RENDER': print(json.dumps([x['slot'],x['role'],x['say'],known.get(x['slot'],'')],ensure_ascii=False))
" | while IFS= read -r row; do
  slot=$(jq -r '.[0]' <<<"$row"); role=$(jq -r '.[1]' <<<"$row"); text=$(jq -r '.[2]' <<<"$row"); kn=$(jq -r '.[3]' <<<"$row")
  args=(--course spa_for_jpn --role "$role" --text "$text" --job "#302·AO" --purpose "cs #302·AO spa_for_jpn silent-slot fill (plan #298·AO, Kai YES 3 Dec 09:56Z) $slot")
  case $role in known) v=cartesia_cb21b4af-0e46-44f7-9128-51be7f898311;; target1) v=cartesia_b738fa95-b787-4529-9170-34be41e95b95;; target2) v=cartesia_21c2f7ab-dacb-4847-a593-3cd20668c4b3;; esac
  args+=(--voice "$v")
  [[ $slot =~ ^S[0-9]{4}L[0-9]{2}$ ]] && args+=(--lego "$slot")
  [[ $role != known && -n $kn ]] && args+=(--known "$kn")
  [[ $mode == dry ]] && args+=(--dry-run)
  res=$(AGENT_ID=kai-302-ao node ../../tools/audio/render.cjs "${args[@]}" 2>&1); rc=$?
  jq -nc --arg slot "$slot" --arg role "$role" --arg text "$text" --argjson rc $rc --arg res "$res" \
    '{slot:$slot,role:$role,text:$text,rc:$rc,res:(try ($res|fromjson) catch $res)}' >> "$out"
  echo "$slot $role rc=$rc $(jq -c '{source,code,voiceId,chars:(.charsSpent // .wouldSpendChars),audioId}' <<<"$res" 2>/dev/null)"
done
