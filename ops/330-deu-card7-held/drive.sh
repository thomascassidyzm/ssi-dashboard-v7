#!/bin/bash
# cs #330 driver: wait for writer-cap gate (bounded ~100 min), then render real (cap 1000), batch from fresh live read, dry, apply, readback.
cd "$(dirname "$0")"
for i in $(seq 1 200); do node gate.cjs && break; sleep 30; done
node gate.cjs || { M="TIMED OUT waiting on writer cap (cs #330)"; node ~/command-surface/tools/cs-wake-send.cjs 455af18a-3cf5-4c0e-9462-61d43879a96b "$M"; exit 1; }
node render.cjs real --cap 1000 && node apply.cjs batch A+B+C && node apply.cjs dry batch/partA+B+C.json && node apply.cjs apply batch/partA+B+C.json && node apply.cjs readback
M="WAKE: cs #330 driver finished (exit $?) — see ops/330-deu-card7-held"
node ~/command-surface/tools/cs-wake-send.cjs 455af18a-3cf5-4c0e-9462-61d43879a96b "$M"
