#!/bin/bash
# cs #205: publish one tap-to-mark review page. usage: page.sh <Belt> "<title>" [fromSeed toSeed]
set -e; cd "$(dirname "$0")"
node review-page.cjs "$1" "$2" ${3:-0} ${4:-1000000000} > ~/.tmpbig/cs197/page-body.json
node -e 'const b=require(process.argv[1]);console.error(b.items.length+" items")' ~/.tmpbig/cs197/page-body.json
U=$(curl -s -X POST "$CS_SURFACE_URL/api/review-page" -H 'Content-Type: application/json' -H @<(printf 'x-cs-conv: %s' "$CS_CONV_TOKEN") -d @$HOME/.tmpbig/cs197/page-body.json | node -pe 'const j=JSON.parse(require("fs").readFileSync(0));j.url||JSON.stringify(j)')
echo "$U"; echo "$2 $U" >> published.txt
