#!/usr/bin/env bash
# cs #344·AQ: POST <batch> to Popty's edit-batch door (agent kai-344). argv: <batch.json> dry|apply. Answer saved to <batch>-<mode>.json.
set -u; cd "$(dirname "$0")"; f=$1; mode=$2; ap=false; [[ $mode == apply ]] && ap=true
body=$(python3 -c "import json;b=json.load(open('$f'));b['apply']=$( [[ $ap == true ]] && echo True || echo False );b['previewTiles']=True;b['reason']='cs #344·AQ (Kai YES 7 Dec 09:35Z): spa_mx S0630 puedo tomar — LEGO follows the question seed, food/drink rows become questions';print(json.dumps(b,ensure_ascii=False))")
curl -s -X POST http://localhost:3470/api/production/spa_mx_for_eng/edit-batch -H 'Content-Type: application/json' -H 'x-agent-id: kai-344' -d "$body" > ${f%.json}-$mode.json
python3 -c "
import json,collections;d=json.load(open('${f%.json}-$mode.json'));print({k:v for k,v in d.items() if k not in ('results','undo_ops','undo')})
for x in d.get('results',[]): print(json.dumps(x,ensure_ascii=False)[:400])"
