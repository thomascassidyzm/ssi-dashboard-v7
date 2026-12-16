#!/bin/bash
# usage: [SEEDS=a-b] publish.sh <Belt> [label] — posts the tap-to-mark review page for one North belt, logs url
set -e; cd "$(dirname "$0")/../.."; B=$1
node ops/cs206/review-page.cjs "$B" "$2" > ~/.tmpbig/cs206-body.json
node -e 'const b=JSON.parse(require("fs").readFileSync(process.argv[1]));require("fs").writeFileSync(process.argv[1],JSON.stringify(b));console.error(b.items.length+" items")' ~/.tmpbig/cs206-body.json
U=$(curl -s -X POST http://localhost:43990/api/review-page -H 'Content-Type: application/json' -H @<(printf 'x-cs-conv: %s' "$CS_CONV_TOKEN") -d @$HOME/.tmpbig/cs206-body.json | node -pe 'const j=JSON.parse(require("fs").readFileSync(0));j.url||JSON.stringify(j)')
echo "$U"; echo "$B${2:+ $2} $U" >> ops/cs206/published.txt
