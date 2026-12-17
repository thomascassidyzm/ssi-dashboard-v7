#!/bin/bash
# Applies pdc-pod1-text.tsv to pdc_for_eng:pod-1-draft through Popty's signed admin line route (cs #932).
# Usage: apply.sh <pods-json-from-GET /api/pods/pdc_for_eng/pod-1-draft> ; sequential, one writer.
cd "$(git rev-parse --show-toplevel)"
D=ops/pdc-build/pod1-932
python3 - "$1" "$D/pdc-pod1-text.tsv" > "$D/.plan" <<'PY'
import json,sys
s=json.load(open(sys.argv[1]))['sentences']
t=dict(l.rstrip('\n').split('\t',1) for l in open(sys.argv[2]))
for x in s:
  n=str(x['global_order'])
  if t[n]!=x['target_text']: print(x['id']+'\t'+json.dumps({'target_text':t[n]},ensure_ascii=False))
PY
while IFS=$'\t' read -r id body; do
  out=$(node tools/agent-admin/call.cjs --key kai --agent kai-932-pod1 PATCH "/api/admin/pod-sentences/$id" "$body" 2>&1)
  echo "$id $(echo "$out" | head -c 160)" >> "$D/apply.out"
done < "$D/.plan"
rm -f "$D/.plan"
