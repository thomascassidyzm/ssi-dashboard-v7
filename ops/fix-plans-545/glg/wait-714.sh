#!/bin/bash
# exits 0 when no #714·AX-chain job (hin/pol re-check) is running
curl -sf "http://localhost:45493/api/jobs?limit=300" -H @<(printf 'x-cs-conv: %s' "$CS_CONV_TOKEN") | python3 -c "
import json,sys
js=json.load(sys.stdin)['jobs']
r=[j for j in js if j['status'] in ('running','queued','waiting') and ('re-check' in j['label'].lower()) and (j.get('job')==714 or 'pol' in j['label'].lower() or 'hin' in j['label'].lower())]
sys.exit(1 if r else 0)"
