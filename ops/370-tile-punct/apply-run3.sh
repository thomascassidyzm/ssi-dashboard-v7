#!/usr/bin/env bash
# cs #370·AR third run (8-9 Dec night): run 2 was cut at 22:07 by a Popty deploy restart (HTTP 503) after North batches
# 1-12 (300 rows) landed; South got nothing. Run 2's North changeset, ledger and before.json are kept in run2/ so those
# 300 rows are verified against their own before-state. Then re-plan from live (applied rows now read OK) and finish.
set -u
cd "$(git rev-parse --show-toplevel)"
D=ops/370-tile-punct; AGENT=aran-watson-370-tile-punct; CONV=82c670fa-d373-4053-9cd6-58369f2f3c11
out=""
for c in cym_nv2_for_eng cym_sv2_for_eng; do
  rm -f $D/$c.changeset.jsonl.applied.jsonl
  node tools/course-optimization/tile-text-drift.cjs --course $c --out $D --changeset --hold-for ops/316-welsh-v2-tile-links/$c.changeset.jsonl > $D/$c.plan.log 2>&1 || { out="$out $c replan FAILED;"; continue; }
  node tools/changeset/apply-changeset.cjs $D/$c.changeset.jsonl --agent $AGENT --loopback > $D/$c.apply.log 2>&1; a=$?
  if [ $a -ne 0 ] && grep -q "HTTP 503" $D/$c.apply.log; then sleep 180; node tools/changeset/apply-changeset.cjs $D/$c.changeset.jsonl --agent $AGENT --loopback >> $D/$c.apply.log 2>&1; a=$?; fi
  node tools/course-optimization/tile-text-drift.cjs --course $c --out $D --verify > $D/$c.verify.log 2>&1; v=$?
  out="$out $c plan=[$(head -1 $D/$c.plan.log | cut -c1-160)] apply=$a verify=$v [$(tail -1 $D/$c.apply.log | cut -c1-160)];"
done
node tools/course-optimization/tile-text-drift.cjs --course cym_nv2_for_eng --out $D/run2 --verify > $D/run2/verify.log 2>&1; v2=$?
out="$out run2-North-300 verify=$v2 [$(tail -1 $D/run2/verify.log | cut -c1-160)];"
git add $D && git commit -q -m "ops: #370·AR Welsh v2 tile re-fit run 3 (finish after the 22:07 deploy 503), ledgers + verify incl. run-2 rows

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" && git fetch -q origin main && git rebase -q origin/main && git push -q origin HEAD:main
node ~/command-surface/tools/cs-wake-send.cjs "$CONV" "WAKE: #370 run 3 finished:$out head $(git rev-parse --short HEAD)"
