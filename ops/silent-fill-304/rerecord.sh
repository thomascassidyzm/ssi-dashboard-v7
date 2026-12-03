#!/bin/bash
# cs #304·AO: slots fill.cjs left refused EXISTS_IN_LANGUAGE (the words exist only in Azure voices, other courses or sides).
# Kai's room 3 Dec: card 1 = record once in the course's Cartesia voices where no same-voice clip exists; Azure clips stay.
# One render per slot through tools/audio/render.cjs with Kai's approval (seat-verified via CS_CONV_TOKEN) and the row's
# English, then a fill-only link-clip. Resumable; a refusal is recorded and never retried. Usage: rerecord.sh <course> <dump.json>
cd "$(dirname "$0")/../.." || exit 2
c=$1; DUMP=$2; D=ops/silent-fill-304; O=$D/results/rerecord-$c.jsonl; export AGENT_ID=kai-304-AO
declare -A V=([deu_for_eng:target1]=cartesia_b9de4a89-2257-424b-94c2-db18ba68c81a [deu_for_eng:target2]=cartesia_afa425cf-5489-4a09-8a3f-d3cb1f82150d)
A="kai:2026-12-03:card 1 silent slots whose words exist only in Azure, recorded once in the course Cartesia voices (Azure clips stay)"
P='cs #304·AO: fill silent practice slot, Kai YES 3 Dec 10:01Z (card 1, d/4555de7f); Kai room: record where no same-voice clip'
jq -c 'select(.render.code=="EXISTS_IN_LANGUAGE")|{key,phraseId,row,lego,role,text}' $D/results/$c.jsonl | while IFS= read -r S; do
  key=$(jq -r .key <<<"$S"); pid=$(jq -r .phraseId <<<"$S"); role=$(jq -r .role <<<"$S"); text=$(jq -r .text <<<"$S"); lego=$(jq -r .lego <<<"$S")
  grep -qF "\"key\":\"$key\"" $O 2>/dev/null && continue
  sl=$([ $role = target1 ] && echo t1 || echo t2)
  LIVE=$(jq -c --arg p "$pid" '[.seeds[].legos[].phrases[]|select(.id==$p)][0]' $DUMP)
  why=""; [ "$LIVE" = null ] && why=gone_since
  [ -z "$why" ] && [ "$(jq -r --arg s $sl '.[$s]//empty' <<<"$LIVE")" != "" ] && why=filled_since
  [ -z "$why" ] && [ "$(jq -r .target <<<"$LIVE")" != "$text" ] && why=text_changed_since
  if [ -n "$why" ]; then jq -nc --arg at "$(date -u +%FT%TZ)" --argjson s "$S" --arg w "$why" '$s+{at:$at,held:$w}' >> $O; echo "HELD $key $why"; continue; fi
  known=$(jq -r .known <<<"$LIVE")
  RJ=$(node tools/audio/render.cjs --course $c --role $role --text "$text" --known "$known" --lego "$lego" --voice ${V[$c:$role]} --approval "$A" --job '#304·AO' --purpose "$P" 2>&1 | tail -c 4000)
  RJ=$(jq -c . <<<"$RJ" 2>/dev/null || jq -nc --arg r "$RJ" '{raw:$r}'); L=null
  if [ "$(jq -r '.ok // false' <<<"$RJ")" = true ]; then
    REF=$(grep -qE '^[0-9a-f-]{36}$' <<<"$pid" && jq -nc --arg l "$lego" '{legoId:$l}' || jq -nc --arg p "$pid" '{phraseId:$p}')
    L=$(curl -s -m90 -X POST http://localhost:3470/api/production/$c/link-clip -H 'Content-Type: application/json' -H "x-agent-id: $AGENT_ID" -d "$(jq -nc --argjson r "$REF" --arg role $role --arg a "$(jq -r .audioId <<<"$RJ")" '{links:[$r+{role:$role,audioId:$a}]}')")
    L=$(jq -c . <<<"$L" 2>/dev/null || jq -nc --arg r "$L" '{raw:$r}'); fi
  jq -nc --arg at "$(date -u +%FT%TZ)" --argjson s "$S" --argjson r "$RJ" --argjson l "$L" '$s+{at:$at,render:$r,link:$l}' | tee -a $O | jq -c '{row,role,src:.render.source,code:.render.code,ch:.render.charsSpent,link:.link.ok}'
  case "$(jq -r '.code // ""' <<<"$RJ")" in APPROVAL_UNVERIFIED|APPROVAL_CHECK_UNAVAILABLE|NOT_IN_CHAIN|DAILY_TOTAL_CAP|POPTY_UNAVAILABLE) echo "STOP $(jq -r .code <<<"$RJ")"; break;; esac
done
