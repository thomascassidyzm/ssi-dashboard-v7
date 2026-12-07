#!/usr/bin/env bash
# cs #360·AQ: POST <batch> to Popty's edit-batch door (agent kai-360). argv: <batch.json> dry|apply. Answer saved to <batch>-<mode>.json.
set -u; cd "$(dirname "$0")"; f=$1; mode=$2; ap=false; [[ $mode == apply ]] && ap=true
body=$(python3 -c "import json;b=json.load(open('$f'));b['apply']=$( [[ $ap == true ]] && echo True || echo False );b['previewTiles']=True;b['reason']='cs #360·AQ (Kai YES 7 Dec 11:30Z): kor_for_eng K1-K6 — stray 교회가 rows stripped/reworded/deleted, 선생님을-as-subject rows fixed (plan d/5d8a0a93, #327·AQ)';print(json.dumps(b,ensure_ascii=False))")
curl -s -X POST http://localhost:3470/api/production/kor_for_eng/edit-batch -H 'Content-Type: application/json' -H 'x-agent-id: kai-360' -d "$body" > ${f%.json}-$mode.json
python3 -c "
import json;d=json.load(open('${f%.json}-$mode.json'));print({k:v for k,v in d.items() if k not in ('results','undo_ops','undo')})"
