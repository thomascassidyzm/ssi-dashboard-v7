#!/usr/bin/env bash
# cs #763·AS (copied from #755·AS, copied from #360·AQ): POST <batch> to Popty's edit-batch door (agent kai-763). argv: <batch.json> dry|apply. Answer saved to <batch>-<mode>.json.
set -u; cd "$(dirname "$0")"; f=$1; mode=$2; ap=false; [[ $mode == apply ]] && ap=true
body=$(python3 -c "import json;b=json.load(open('$f'));b['apply']=$( [[ $ap == true ]] && echo True || echo False );b['previewTiles']=True;b['reason']='cs #763·AS (Kai YES 9 Dec 09:17Z): kor_for_eng d/eb0b9048 link 2 — K7/K7a basket rebuild';print(json.dumps(b,ensure_ascii=False))")
curl -s -X POST http://localhost:3470/api/production/kor_for_eng/edit-batch -H 'Content-Type: application/json' -H 'x-agent-id: kai-763' -d "$body" > ${f%.json}-$mode.json
python3 -c "
import json;d=json.load(open('${f%.json}-$mode.json'));print({k:v for k,v in d.items() if k not in ('results','undo_ops','undo')})"
