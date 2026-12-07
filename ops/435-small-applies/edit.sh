#!/usr/bin/env bash
# cs #435: send one batch to Popty's Kai-signed edit-batch door. argv: <course> <batch.json> dry|apply "<reason>".
# Gate first (../359-ara-lb-again/gate.cjs: Kai writer cap + db load gate); red gate + apply = exit 3, nothing sent.
set -u; D=$(cd "$(dirname "$0")" && pwd); cd "$D/../.."; c=$1; f=$2; mode=$3; why=$4; R=$(dirname "$(dirname "$f")")/results; mkdir -p $R
node ops/359-ara-lb-again/gate.cjs || { [[ $mode == apply ]] && exit 3; }
b=$(basename "$f" .json); body=$R/$b-$mode.body.json
python3 -c "import json,sys;b=json.load(open(sys.argv[1]));b['apply']=sys.argv[2]=='apply';b['reason']=sys.argv[3];print(json.dumps(b,ensure_ascii=False))" "$f" "$mode" "$why" > $body
node tools/agent-admin/call.cjs --key kai --agent kai-435-small-applies POST /api/admin/course-edit/$c/edit-batch --body-file $body > $R/$b-$mode.json
rm -f $body; python3 -c "import json,sys;d=json.load(open(sys.argv[1]));print(json.dumps(d,ensure_ascii=False)[:1500])" $R/$b-$mode.json
