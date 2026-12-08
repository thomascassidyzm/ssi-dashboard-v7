#!/bin/bash
# The night run for #974·AR: dry run, then apply (only if the dry run answered 0 or 2), then wake the job.
cd "$(dirname "$0")/../.."
CS=ops/fra-zho-fix-519/fra_for_zho.changeset.jsonl
node tools/changeset/apply-changeset.cjs $CS --agent cs-fra-zho-fix-519 --dry-run > ops/fra-zho-fix-519/dry-run.log 2>&1; D=$?
A=skipped
if [ $D -eq 0 ] || [ $D -eq 2 ]; then
  node tools/changeset/apply-changeset.cjs $CS --agent cs-fra-zho-fix-519 > ops/fra-zho-fix-519/apply.log 2>&1; A=$?
fi
M="WAKE: fra_for_zho night run done: dry-run exit $D, apply exit $A ($(tail -1 ops/fra-zho-fix-519/apply.log 2>/dev/null | cut -c1-300))"
node ~/command-surface/tools/cs-wake-send.cjs d789c311-94c3-450b-bb75-c4c24121fd83 "$M"
