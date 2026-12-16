#!/bin/bash
# usage: publish.sh <Belt> ; builds review doc for one belt, publishes, posts progress
set -e; B=$1; S=${2:-6}; cd "$(dirname "$0")/../.."
lc=$(echo $B | tr A-Z a-z); f=ops/cs197/review-$lc.md
node ops/cs197/review-doc.cjs "South v2 full-build drafts — $B belt" $B > $f
printf '\n## Note\n\n- Not run: no check on the English (known) side against the controlled language. Taught order is seed-number order.\n' >> $f
node -e 'const fs=require("fs");fs.writeFileSync("/tmp/cs197-body.json",JSON.stringify({content:fs.readFileSync(process.argv[1],"utf8"),title:"South v2 drafts — "+process.argv[2]+" belt (for Deborah)",conv_id:"cec64d8a-b26d-4dcf-87d3-306c5723a32c"}))' $f $B
U=$(curl -s -X POST http://localhost:48834/api/publish-doc -H 'Content-Type: application/json' -H @<(printf 'x-cs-conv: %s' "$CS_CONV_TOKEN") -d @/tmp/cs197-body.json | node -pe 'JSON.parse(require("fs").readFileSync(0)).url')
echo "$U"; curl -s -o /dev/null -w '%{http_code}\n' "$U"
node -e 'process.stdout.write(JSON.stringify({steps_total:9,steps_done:+process.argv[1],note:"South "+process.argv[2]+" review doc: "+process.argv[3]}))' $S $B "$U" > /tmp/cs197-prog.json
curl -s -X POST http://localhost:48834/api/job-progress -H 'Content-Type: application/json' -H @<(printf 'x-cs-conv: %s' "$CS_CONV_TOKEN") -d @/tmp/cs197-prog.json >/dev/null
echo "$B $U" >> ops/cs197/published.txt
