#!/bin/bash
# cs #330 driver, round 2 (3 cap-held rows, Kai YES): wait for writer gate, render (cap 1200 total), batch D, dry, apply, readback.
cd "$(dirname "$0")"
for i in $(seq 1 200); do node gate.cjs && break; sleep 30; done
node gate.cjs || { M="TIMED OUT waiting on writer cap (cs #330)"; node ~/command-surface/tools/cs-wake-send.cjs 455af18a-3cf5-4c0e-9462-61d43879a96b "$M"; exit 1; }
node render.cjs real --cap 1200 && node apply.cjs batch D && node apply.cjs dry batch/partD.json && node apply.cjs apply batch/partD.json && node apply.cjs readback
M="WAKE: cs #330 driver finished (exit $?) — see ops/330-deu-card7-held"
node ~/command-surface/tools/cs-wake-send.cjs 455af18a-3cf5-4c0e-9462-61d43879a96b "$M"
