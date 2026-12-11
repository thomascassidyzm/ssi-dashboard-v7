#!/bin/bash
# Link 5e Italian continuation — run ONLY after f4887a37f is merged to main and popty-course-builder-api (:3471) has
# been restarted through tools/deploy/restart-hold.cjs. Shadow course eng_v5_for_ita only; Chinese is checked read-only.
# Sequential, no --refresh, no retry loop: one build of S4-30, then two unchanged passes over S1-30, then stale checks.
# Every step goes through the committed pipeline tool (tools/course-pipeline/pipeline.cjs → Popty :3471 routes).
#
#   REPO=~/SSi/ssi-dashboard-v7-clean bash ops/popty-only-chain/link5e-ita-continue.sh
set -u
REPO=${REPO:-$HOME/SSi/ssi-dashboard-v7-clean}
E=$HOME/ssi-evidence/ssi-dashboard-v7/popty-only-chain/link5e
FIX=f4887a37f
cd "$REPO" || exit 2
git merge-base --is-ancestor "$FIX" HEAD || { echo "STOP: $REPO HEAD does not contain $FIX — land it first"; exit 2; }
[ "$(git rev-parse --abbrev-ref HEAD)" = main ] || { echo "STOP: $REPO is not on main"; exit 2; }
[ -z "$(git status --porcelain -- tools/course-pipeline services)" ] || { echo "STOP: tools/services modified in $REPO"; exit 2; }
P="node tools/course-pipeline/pipeline.cjs"
mkdir -p "$E"
fp() { grep -o 'fingerprint [0-9a-f]*' "$1" | tail -1; }
calls() { grep -o 'model calls [0-9]*' "$1" | tail -1; }

$P build eng_v5_for_ita --seeds 4-30 > "$E/eng_v5_for_ita.r7-build.log" 2>&1 || { echo "STOP: build S4-30 failed (no retry) — see r7-build.log"; exit 1; }
$P build eng_v5_for_ita --seeds 1-30 > "$E/eng_v5_for_ita.r7-passA.log" 2>&1
$P build eng_v5_for_ita --seeds 1-30 > "$E/eng_v5_for_ita.r7-passB.log" 2>&1
$P stale eng_v5_for_ita > "$E/eng_v5_for_ita.r7-stale-after.log" 2>&1
$P stale eng_v5_for_zho > "$E/eng_v5_for_zho.r7-stale-after.log" 2>&1

A=$(fp "$E/eng_v5_for_ita.r7-passA.log"); B=$(fp "$E/eng_v5_for_ita.r7-passB.log"); C=$(calls "$E/eng_v5_for_ita.r7-passB.log")
echo "passA $A | passB $B | passB $C"
[ -n "$A" ] && [ "$A" = "$B" ] && [ "$C" = "model calls 0" ] && grep -q ': 0 stale of 30 built' "$E/eng_v5_for_ita.r7-stale-after.log" \
  && grep -q ': 0 stale of 30 built' "$E/eng_v5_for_zho.r7-stale-after.log" && echo ACCEPTED || { echo NOT_ACCEPTED; exit 1; }
