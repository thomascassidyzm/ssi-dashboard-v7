#!/usr/bin/env bash
# cs #307·AO: POST variety-batch.json to Popty's edit-batch door (agent kai-307-ao). argv: dry|apply. Answer saved to <mode>.json.
set -u; cd "$(dirname "$0")"; mode=$1; ap=false; [[ $mode == apply ]] && ap=true
body=$(python3 -c "import json,sys;b=json.load(open('variety-batch.json'));b['apply']=$( [[ $ap == true ]] && echo True || echo False );b['previewTiles']=True;b['reason']='cs #307·AO card 4 round 2 (Kai 10:20Z: reword into new sentences rather than delete) (#301·AO d/4555de7f, Kai YES 3 Dec 10:12Z): grow S0116L02 to podría tomar (L27/P17/O12); tomar rows before seed 116 reworded/deleted (K15); S0116L01 forward reference fixed (P2)';print(json.dumps(b,ensure_ascii=False))")
curl -s -X POST http://localhost:3470/api/production/spa_mx_for_eng/edit-batch -H 'Content-Type: application/json' -H 'x-agent-id: kai-307-ao' -d "$body" > variety-$mode.json
python3 -c "
import json,collections;d=json.load(open('variety-$mode.json'));print({k:v for k,v in d.items() if k not in ('results','undo_ops','undo')})
print(collections.Counter((x.get('op'),x.get('changed')) for x in d.get('results',[])))"
