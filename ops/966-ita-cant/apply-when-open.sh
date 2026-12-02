#!/usr/bin/env bash
# cs #973: apply the one ruled batch the moment the writer gate opens (Kai's 3-writer cap), then wake the job.
cd "$(dirname "$0")"
for i in $(seq 1 240); do
  if node gate.cjs >> gate.log; then
    curl -s -X POST http://localhost:3470/api/production/ita_for_eng/edit-batch -H 'Content-Type: application/json' -H 'x-agent-id: kai-cs-973' -d @batch-apply.json > batch-apply-result.json
    M="WAKE: gate open, batch posted: $(head -c 120 batch-apply-result.json | tr -d '\n')"; break
  fi; sleep 30
done
M=${M:-"TIMED OUT after 2h waiting on SSi writer gate (batch NOT applied)"}
node ~/command-surface/tools/cs-wake-send.cjs 9114f531-2024-44cc-89ac-9e38427159b2 "$M"
