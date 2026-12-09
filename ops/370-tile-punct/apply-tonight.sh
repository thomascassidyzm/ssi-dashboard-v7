#!/usr/bin/env bash
# cs #370·AR: after #316 has applied and pushed its ledgers, re-plan punctuation-only tile drift from LIVE (post-316),
# apply through Popty's edit door, verify + re-count, commit ledgers to main, wake the job. Committed tools run unchanged.
# Started as cs-long-keep-370-apply (CS_WAIT=1) from the job's worktree. Gives up at 06:30 UK, applying nothing.
set -u
cd "$(git rev-parse --show-toplevel)"
D=ops/370-tile-punct
AGENT=aran-watson-370-tile-punct
CONV=82c670fa-d373-4053-9cd6-58369f2f3c11
wake() { node ~/command-surface/tools/cs-wake-send.cjs "$CONV" "$1"; exit 0; }
deadline=$(TZ=Europe/London date -d 'today 06:30' +%s); [ "$(date +%s)" -ge "$deadline" ] && deadline=$(TZ=Europe/London date -d 'tomorrow 06:30' +%s)
ready=""
while [ "$(date +%s)" -lt "$deadline" ]; do
  if ! systemctl --user is-active --quiet cs-long-keep-316-apply; then
    git fetch -q origin main
    if git log origin/main --since='2 days ago' --format=%s | grep -q '^ops: #316 Welsh v2 tile links applied'; then ready=1; break; fi
  fi
  sleep 60
done
[ -z "$ready" ] && wake "WAKE: #370 applied NOTHING: #316 not finished (unit active or no #316 ledger commit on origin/main) by 06:30 UK"
git rebase -q origin/main || { git rebase --abort; wake "WAKE: #370 applied NOTHING: could not rebase onto origin/main after #316"; }
out=""
for c in cym_nv2_for_eng cym_sv2_for_eng; do
  node tools/course-optimization/tile-text-drift.cjs --course $c --out $D --changeset > $D/$c.plan.log 2>&1; p=$?
  if [ $p -ne 0 ]; then out="$out $c replan FAILED [$(tail -1 $D/$c.plan.log | cut -c1-200)];"; continue; fi
  node tools/changeset/apply-changeset.cjs $D/$c.changeset.jsonl --agent $AGENT > $D/$c.apply.log 2>&1; a=$?
  node tools/course-optimization/tile-text-drift.cjs --course $c --out $D --verify > $D/$c.verify.log 2>&1; v=$?
  out="$out $c plan=[$(head -1 $D/$c.plan.log | cut -c1-160)] apply=$a verify=$v [$(tail -1 $D/$c.apply.log | cut -c1-200)];"
done
git add $D && git commit -q -m "ops: #370·AR Welsh v2 punctuation-only tile re-fit applied + verified (post-#316 re-plan, ledgers, verify)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" && git fetch -q origin main && git rebase -q origin/main && git push -q origin HEAD:main
wake "WAKE: #370 apply finished:$out head $(git rev-parse --short HEAD)"
