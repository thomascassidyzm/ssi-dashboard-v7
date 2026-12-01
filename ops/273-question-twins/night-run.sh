#!/usr/bin/env bash
# cs #273 night run: French first; the other courses only if French drew no refusal. Then commit the ledgers, wake the job.
# Run from the repo root of a Popty checkout at origin/main. Needs CS_CONV_TOKEN in the environment for the wake.
set -u
cd "$(dirname "$0")/../.."
D="${1:-ops/273-question-twins/changesets}"  # night 2: ops/273-question-twins/night2
JOB="${CS_273_JOB:-3cc3c4c8-a3c3-4de7-aeab-912667421732}"
apply() { node tools/changeset/apply-changeset.cjs "$1" --agent cs-273; echo "exit $? $1"; }
# grep -c prints "0" AND exits 1 on no match, so "|| echo 0" used to print "0\n0" (verifier #284). Count, then default.
refused() { local n; n=$(grep -c '"status":"refused"' "$1.applied.jsonl" 2>/dev/null) || true; echo "${n:-0}"; }
summary() { for f in "$D"/*.applied.jsonl; do [ -f "$f" ] || continue; echo "$(basename "$f" .changeset.jsonl.applied.jsonl): $(grep -o '"status":"[a-z]*"' "$f" | sort | uniq -c | tr -s ' ' | tr '\n' ' ')"; done; }

# Pre-flight (Kai's Watson, 1 Dec): Kai's cs #198 Sinhala night band writes the same DB from 22:05 UTC. Wait, up to 90 min,
# until that unit is no longer running AND Popty's live DB load gate reads green; otherwise stop and say so.
gate() { curl -s -m 10 http://localhost:3470/health | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{process.stdout.write(JSON.parse(s).dbLoadGate.level||"?")}catch{process.stdout.write("?")}})'; }
for i in $(seq 1 90); do
  if ! systemctl --user is-active -q cs-long-keep-cs198-night-0601.service && [ "$(gate)" = green ]; then OK=1; break; fi
  sleep 60
done
if [ "${OK:-0}" != 1 ]; then
  M="WAKE: #273 night run HELD — after 90 min cs198 night band active=$(systemctl --user is-active cs-long-keep-cs198-night-0601.service) / load gate=$(gate). Nothing applied."
  echo "$M"; node ~/command-surface/tools/cs-wake-send.cjs "$JOB" "$M"; exit 0
fi
echo "pre-flight ok: cs198 idle, load gate green"

# French goes first when the set has it (Tom's example); otherwise the first course in the set is the probe.
FIRST="$D/fra_for_eng.changeset.jsonl"; [ -f "$FIRST" ] || FIRST=$(ls "$D"/*.changeset.jsonl | head -1)
apply "$FIRST"
R=$(refused "$FIRST")
if [ "$R" = "0" ] && [ -f "$FIRST.applied.jsonl" ]; then
  for f in "$D"/*.changeset.jsonl; do [ "$f" = "$FIRST" ] || apply "$f"; done
  M="WAKE: #273 night run done. $(summary)"
else
  M="WAKE: #273 night run STOPPED after French (refused=$R, or no ledger). $(summary)"
fi
git add "$D"/*.applied.jsonl "$D"/*.audio.jsonl 2>/dev/null
git commit -qm "cs #273: night-run ledgers" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" && git fetch -q origin main && git rebase -q origin/main && git push -q origin HEAD:main
echo "$M"
node ~/command-surface/tools/cs-wake-send.cjs "$JOB" "$M"
