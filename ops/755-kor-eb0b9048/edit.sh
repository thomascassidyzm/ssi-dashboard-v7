#!/usr/bin/env bash
# cs #755·AS (copied from #360·AQ): POST <batch> to Popty's edit-batch door (agent kai-755). argv: <batch.json> dry|apply. Answer saved to <batch>-<mode>.json.
set -u; cd "$(dirname "$0")"; f=$1; mode=$2; ap=false; [[ $mode == apply ]] && ap=true
body=$(python3 -c "import json;b=json.load(open('$f'));b['apply']=$( [[ $ap == true ]] && echo True || echo False );b['previewTiles']=True;b['reason']='cs #755·AS (Kai YES 9 Dec 09:17Z): kor_for_eng plan d/eb0b9048 link 1 — F1 dups, F2 question marks, F3 TV, F5 grow, F6 rewords to taught words, F8 differentiated English';print(json.dumps(b,ensure_ascii=False))")
curl -s -X POST http://localhost:3470/api/production/kor_for_eng/edit-batch -H 'Content-Type: application/json' -H 'x-agent-id: kai-755' -d "$body" > ${f%.json}-$mode.json
python3 -c "
import json;d=json.load(open('${f%.json}-$mode.json'));print({k:v for k,v in d.items() if k not in ('results','undo_ops','undo')})"
