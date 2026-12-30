#!/usr/bin/env bash
# One batch of cs #97 through Popty's edit-batch route: gate, before-copy, dry run, apply, read back, dry-run the undo.
# Usage: run-batch.sh nv2|sv2   (health pod respell). Any mismatch exits non-zero; nothing is retried.
set -euo pipefail
cd "$(dirname "$0")"
n=$1; case $n in nv2) c=cym_nv2_for_eng; want=22;; sv2) c=cym_sv2_for_eng; want=27;; *) exit 2;; esac
A=http://localhost:3470/api; H=(-H 'Content-Type: application/json' -H 'x-agent-id: cs-97-jesd')
o=runs/$n; mkdir -p "$o"
fail(){ echo "STOP $n: $*"; exit 1; }
gate(){ ./gate.sh || fail "limits do not allow it: $(./gate.sh || true)"; }
gate
curl -sf -m 30 "$A/pods/$c/health" "${H[@]}" > "$o/before.json"
[ "$(grep -oi jyst "$o/before.json" | wc -l)" = "$want" ] || fail "before-copy jyst count $(grep -oi jyst "$o/before.json" | wc -l), wanted $want"
jq '{ops:.,apply:false}' "before/$n.json" > "$o/dry-req.json"
curl -s -m 60 -X POST "$A/production/$c/edit-batch" "${H[@]}" -d @"$o/dry-req.json" > "$o/dry.json"
jq -e --argjson w "$want" '.ok and .dryRun and (.results|length==$w) and all(.results[];.changed and (.clip_links|startswith("clip links unchanged")))' "$o/dry.json" >/dev/null || fail "dry run: $(head -c 600 "$o/dry.json")"
gate
jq '.apply=true' "$o/dry-req.json" > "$o/apply-req.json"
curl -s -m 90 -X POST "$A/production/$c/edit-batch" "${H[@]}" -d @"$o/apply-req.json" > "$o/apply.json"
jq -e --argjson w "$want" '.ok and .applied and (.results|length==$w)' "$o/apply.json" >/dev/null || fail "apply: $(head -c 600 "$o/apply.json")"
echo "applied $(date -u +%FT%TZ) $(jq -r '[.event_id,.undo_file]|join(" ")' "$o/apply.json")"
u=$(basename "$(jq -r .undo_file "$o/apply.json")")
curl -s -m 60 -X POST "$A/production/$c/edit-batch" "${H[@]}" -d "{\"undo_file\":\"$u\",\"apply\":false}" > "$o/undo-dry.json"
jq -e --argjson w "$want" '.ok and .dryRun and (.results|length==$w)' "$o/undo-dry.json" >/dev/null || fail "undo dry run: $(head -c 600 "$o/undo-dry.json")"
curl -sf -m 30 "$A/pods/$c/health" "${H[@]}" > "$o/after.json"
# exact: the pod as it was, with only jyst -> jesd inside it, is the pod as it is
diff <(jq -S . "$o/before.json" | sed 's/\bjyst\b/jesd/g;s/\bJyst\b/Jesd/g') <(jq -S . "$o/after.json") || fail "read back differs"
echo "OK $n $want rows, lines differing: $(diff <(jq -S . "$o/before.json") <(jq -S . "$o/after.json") | grep -c '^>'), jyst left 0"
