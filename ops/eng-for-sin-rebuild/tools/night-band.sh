#!/usr/bin/env bash
# night-band.sh <band> — the live half of one band (cs #198), in the governed 22:00-07:00 UK window:
# apply-changeset (governed, idempotent, drift set aside never overwritten; --batch 24 keeps text+link pairs together),
# then the re-said LEGO intros (presentation, Sameera; the door binds each to its LEGO), verify, queue the audio pass.
set -u
B=$1; D=$(cd "$(dirname "$0")/.." && pwd); R=$(cd "$D/../.." && pwd); cd "$D"
(cd "$R" && node tools/changeset/apply-changeset.cjs "$D/bands/$B.changeset.jsonl" --agent kai-cs198 --key kai --batch 24); a=$?
[ $a -eq 0 ] || [ $a -eq 2 ] || { echo "NIGHT $B: apply exit $a"; exit $a; }
rc=1; for t in 1 2 3; do node tools/render-band.cjs bands/$B.plan.json --only presentation; rc=$?; [ $rc -eq 1 ] || break; sleep 120; done
node tools/verify-band.cjs bands/$B.plan.json
(cd "$R" && node tools/course-optimization/queue-audio-pass.cjs eng_for_sin --reason "cs #198 band $B known side re-said")
echo "NIGHT $B: apply exit $a (2 = drift set aside), intros exit $rc"
