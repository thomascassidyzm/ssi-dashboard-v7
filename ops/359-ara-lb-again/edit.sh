#!/usr/bin/env bash
# cs #359·AQ: send one batch file to Popty's Kai-signed edit-batch door. argv: <batch.json> dry|apply.
# Gate first (Kai writer cap + load gate); a red gate exits 3 without sending. Answer -> results/<batch>-<mode>.json.
set -u; D=$(cd "$(dirname "$0")" && pwd); cd "$D/../.."; f=$1; mode=$2; mkdir -p $D/results
node $D/gate.cjs || { [[ $mode == apply ]] && exit 3; }
b=$(basename "$f" .json); body=$D/results/$b-$mode.body.json
python3 -c "import json,sys;b=json.load(open(sys.argv[1]));b['apply']=sys.argv[2]=='apply';b['reason']='cs #359·AQ (Kai YES 7 Dec 11:30Z): ara_lb_for_eng again/تاني plan d/0a5cf499, all 8 families as recommended, F8 option A';print(json.dumps(b,ensure_ascii=False))" "$f" "$mode" > $body
node tools/agent-admin/call.cjs --key kai --agent kai-359-ara-lb-again POST /api/admin/course-edit/ara_lb_for_eng/edit-batch --body-file $body > $D/results/$b-$mode.json
rm -f $body
python3 -c "
import json,sys,collections;d=json.load(open(sys.argv[1]));print(sys.argv[1].split('/')[-1],{k:v for k,v in d.items() if k not in ('results','undo_ops','undo')})
r=d.get('results',[]);print(' ops',len(r),collections.Counter((x.get('op'),x.get('changed')) for x in r))" $D/results/$b-$mode.json
