#!/usr/bin/env bash
# cs #273 night run: French first; the other courses only if French drew no refusal. Then commit the ledgers, wake the job.
# Run from the repo root of a Popty checkout at origin/main. Needs CS_CONV_TOKEN in the environment for the wake.
set -u
cd "$(dirname "$0")/../.."
D=ops/273-question-twins/changesets
JOB="${CS_273_JOB:-3cc3c4c8-a3c3-4de7-aeab-912667421732}"
apply() { node tools/changeset/apply-changeset.cjs "$1" --agent cs-273; echo "exit $? $1"; }
refused() { grep -c '"status":"refused"' "$1.applied.jsonl" 2>/dev/null || echo 0; }
summary() { for f in "$D"/*.applied.jsonl; do [ -f "$f" ] || continue; echo "$(basename "$f" .changeset.jsonl.applied.jsonl): $(grep -o '"status":"[a-z]*"' "$f" | sort | uniq -c | tr -s ' ' | tr '\n' ' ')"; done; }

apply "$D/fra_for_eng.changeset.jsonl"
R=$(refused "$D/fra_for_eng.changeset.jsonl")
if [ "$R" = "0" ] && [ -f "$D/fra_for_eng.changeset.jsonl.applied.jsonl" ]; then
  for f in "$D"/*.changeset.jsonl; do [ "$(basename "$f")" = fra_for_eng.changeset.jsonl ] || apply "$f"; done
  M="WAKE: #273 night run done. $(summary)"
else
  M="WAKE: #273 night run STOPPED after French (refused=$R, or no ledger). $(summary)"
fi
git add "$D"/*.applied.jsonl "$D"/*.audio.jsonl 2>/dev/null
git commit -qm "cs #273: night-run ledgers" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" && git fetch -q origin main && git rebase -q origin/main && git push -q origin HEAD:main
echo "$M"
node ~/command-surface/tools/cs-wake-send.cjs "$JOB" "$M"
