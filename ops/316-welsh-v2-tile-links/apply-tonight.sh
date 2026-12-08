#!/usr/bin/env bash
# cs #316: wait for the quiet window, apply both changesets through Popty's edit door, verify, commit the ledgers.
# Runs committed tools unchanged. Started as cs-long-keep-316-apply from the job's worktree.
set -u
cd "$(git rev-parse --show-toplevel)"
D=ops/316-welsh-v2-tile-links
AGENT=aran-watson-316-welsh-v2-tile-links
target=$(TZ=Europe/London date -d 'today 22:02' +%s); now=$(date +%s)
[ "$target" -gt "$now" ] && sleep $((target - now))
out=""
for c in cym_nv2_for_eng cym_sv2_for_eng; do
  node tools/changeset/apply-changeset.cjs $D/$c.changeset.jsonl --agent $AGENT > $D/$c.apply.log 2>&1; a=$?
  node tools/course-optimization/welsh-v2-tile-links.cjs --course $c --verify > $D/$c.verify.log 2>&1; v=$?
  out="$out $c apply=$a verify=$v [$(tail -1 $D/$c.apply.log | cut -c1-200)];"
done
git add $D && git commit -q -m "ops: #316 Welsh v2 tile links applied + verified (ledgers, verify)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" && git fetch -q origin main && git rebase -q origin/main && git push -q origin HEAD:main
M="WAKE: #316 apply finished:$out head $(git rev-parse --short HEAD)"
node ~/command-surface/tools/cs-wake-send.cjs ad9e5edb-8ccb-4a1d-91e3-01cf1167df29 "$M"
