#!/usr/bin/env bash
# cs #229: per LEGO, dry run through the edit door, and only if every op passes (no drift, no refusal) apply it for real.
# One writer, sequential, paced by the load governor; a timeout/stop is retried every 5 min, bounded. Then readback.
# Kai commissioned the day apply (1 Dec 13:21Z), hence --urgent (logged to ops_events).
set -u
cd "$(dirname "$0")/../.."
URG="Kai commissioned 1 Dec 13:21Z (cs 229): eng_for_ben L35 known-side gap, 9 LEGOs, clips already rendered"
AP() { timeout 600 node tools/changeset/apply-changeset.cjs "$1" --key kai --agent kai-229 --batch 100 --urgent "$URG" "${@:2}" 2>&1 | grep -v language-code; }
held=()
for f in ops/eng-for-ben-gap-229/changesets/*.changeset.jsonl; do
  n=$(($(wc -l < "$f") - 1)); ok=0
  if [ -f "$f.applied.jsonl" ] && [ "$(grep -o '"ops":\[[^]]*\]' "$f.applied.jsonl" | grep -c .)" -gt 0 ] && grep -q '"status":"applied"' "$f.applied.jsonl"; then echo "== $f already applied"; continue; fi
  for attempt in 1 2 3 4 5 6 7 8 9 10 11 12; do
    echo "== $f attempt $attempt $(date -u +%H:%M:%SZ)"
    d=$(AP "$f" --dry-run); echo "$d" | tail -3
    if echo "$d" | grep -q "\"dry_ok\":$n}"; then
      a=$(AP "$f"); echo "$a" | tail -3
      if echo "$a" | grep -q "\"applied\":$n,"; then ok=1; break; fi
      if echo "$a" | grep -q '"drift":[1-9]\|"refused":[1-9]'; then break; fi
    elif echo "$d" | grep -q '"drift":[1-9]\|"refused":[1-9]'; then break; fi
    sleep 300
  done
  [ $ok = 1 ] || held+=("$(basename "$f" .changeset.jsonl)")
done
node ops/eng-for-ben-gap-229/tools/gap.cjs readback
echo "HELD: ${held[*]:-none}"
