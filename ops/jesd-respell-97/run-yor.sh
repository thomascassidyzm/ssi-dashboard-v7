#!/usr/bin/env bash
# Batch 3 of cs #97: 15 cym_for_yor rows (seeds, LEGO, phrases), same routine as run-batch.sh.
set -euo pipefail
cd "$(dirname "$0")"
c=cym_for_yor; want=15; n=yor; o=runs/yor; mkdir -p "$o"
A=http://localhost:3470/api/production/$c; H=(-H 'Content-Type: application/json' -H 'x-agent-id: cs-97-jesd')
fail(){ echo "STOP $n: $*"; exit 1; }
gate(){ ./gate.sh || fail "limits do not allow it"; }
read_rows(){ for p in seed/S0106/baskets seed/S0357/baskets seed/S0562/baskets lego/S0106L03/basket lego/S0106L04/basket; do
  curl -sf -m 30 "$A/$p" "${H[@]}" | jq -S --arg p "$p" '{($p):(walk(if type=="object" then del(.updated_at,.version,.last_edit_event_id,.hand_edited_at,.hand_edited_by) else . end))}'; done; }
gate
read_rows > "$o/before.json"
echo "before: jyst $(grep -oiw jyst "$o/before.json" | wc -l)"
jq '{ops:.,apply:false}' before/yor.json > "$o/dry-req.json"
curl -s -m 60 -X POST "$A/edit-batch" "${H[@]}" -d @"$o/dry-req.json" > "$o/dry.json"
jq -e --argjson w $want '.ok and .dryRun and ([.results[]|select(.op!="tiles.refresh")]|length==$w)' "$o/dry.json" >/dev/null || fail "dry run: $(head -c 600 "$o/dry.json")"
gate
jq '.apply=true' "$o/dry-req.json" > "$o/apply-req.json"
curl -s -m 90 -X POST "$A/edit-batch" "${H[@]}" -d @"$o/apply-req.json" > "$o/apply.json"
jq -e --argjson w $want '.ok and .applied and ([.results[]|select(.op!="tiles.refresh")]|length==$w)' "$o/apply.json" >/dev/null || fail "apply: $(head -c 600 "$o/apply.json")"
echo "applied $(date -u +%FT%TZ) $(jq -r '[.event_id,.undo_file]|join(" ")' "$o/apply.json")"
u=$(basename "$(jq -r .undo_file "$o/apply.json")")
curl -s -m 60 -X POST "$A/edit-batch" "${H[@]}" -d "{\"undo_file\":\"$u\",\"apply\":false}" > "$o/undo-dry.json"
jq -e --argjson w $want '.ok and .dryRun and ([.results[]|select(.op!="tiles.refresh")]|length==$w)' "$o/undo-dry.json" >/dev/null || fail "undo dry run: $(head -c 600 "$o/undo-dry.json")"
read_rows > "$o/after.json"
diff <(sed 's/\bjyst\b/jesd/g;s/\bJyst\b/Jesd/g' "$o/before.json") "$o/after.json" || fail "read back differs"
echo "OK $n $want rows, jyst left $(grep -oiw jyst "$o/after.json" | wc -l)"
