#!/usr/bin/env bash
# cs #572·AR read-back: does each North booth serve phrase:cym_nv2_for_eng:S1276L02C02:<role> on 'Record these first'?
# Read-only, Popty's own booth routes on :3470. Writes booth-<voice>.json next to this file; exits 0 when both show it.
D="$(cd "$(dirname "$0")" && pwd)"; ok=0
for v in human_aran_cym_n human_catrinlliar_cym_n; do
  curl -s -m 300 "http://localhost:3470/api/recording/voice/$v?includeRecorded=1&track=pinned.cym_nv2_for_eng" > "$D/booth-$v.json" || true
  grep -q 'S1276L02C02' "$D/booth-$v.json" && grep -q 'yn hirach — needed for launch' "$D/booth-$v.json" && ok=$((ok+1))
done
[ "$ok" = 2 ]
