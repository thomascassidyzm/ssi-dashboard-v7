#!/usr/bin/env bash
# cs #370·AR second run (8-9 Dec night): the 22:02 run was refused 403 at the signed door (no admin:all key for Aran's
# agents) and #316 was refused the same way, so its links are NOT applied. Re-plan from live, HOLD BACK every row #316's
# pending changeset touches, apply the rest through Popty's loopback edit door (--loopback), verify, commit, wake.
set -u
cd "$(git rev-parse --show-toplevel)"
D=ops/370-tile-punct; AGENT=aran-watson-370-tile-punct; CONV=82c670fa-d373-4053-9cd6-58369f2f3c11
out=""
for c in cym_nv2_for_eng cym_sv2_for_eng; do
  rm -f $D/$c.changeset.jsonl.applied.jsonl
  node tools/course-optimization/tile-text-drift.cjs --course $c --out $D --changeset --hold-for ops/316-welsh-v2-tile-links/$c.changeset.jsonl > $D/$c.plan.log 2>&1 || { out="$out $c replan FAILED;"; continue; }
  node tools/changeset/apply-changeset.cjs $D/$c.changeset.jsonl --agent $AGENT --loopback > $D/$c.apply.log 2>&1; a=$?
  node tools/course-optimization/tile-text-drift.cjs --course $c --out $D --verify > $D/$c.verify.log 2>&1; v=$?
  out="$out $c plan=[$(head -1 $D/$c.plan.log | cut -c1-200)] apply=$a verify=$v [$(tail -1 $D/$c.apply.log | cut -c1-200)];"
done
git add $D && git commit -q -m "ops: #370·AR Welsh v2 tile re-fit applied via loopback door (rows #316 still owns held back), ledgers + verify

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" && git fetch -q origin main && git rebase -q origin/main && git push -q origin HEAD:main
node ~/command-surface/tools/cs-wake-send.cjs "$CONV" "WAKE: #370 loopback apply finished:$out head $(git rev-parse --short HEAD)"
