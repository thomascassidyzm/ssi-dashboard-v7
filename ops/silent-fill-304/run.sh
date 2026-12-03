#!/bin/bash
# cs #304·AO: card 1 fill for ara_for_eng then deu_for_eng, in batches of up to 60 slots per role, through the committed
# fill.cjs unchanged (render route library-first in the role's Cartesia cast voice, then fill-only link-clip). Before every
# batch: a fresh live dump + plan.py precheck (row gone / filled since / text changed = held) and the 3-writer cap
# (other running APPLY jobs on the surface; 3 or more = stop, resume later). A gateway/try-later answer stops the run.
# Env: CS_CONV_TOKEN (surface header, never on argv).
cd "$(dirname "$0")/../.." || exit 2
D=ops/silent-fill-304; S=$CS_SCRATCH_RUN; mkdir -p "$S"
P='cs #304·AO: fill silent practice slot, Kai YES 3 Dec 10:01Z (card 1, d/4555de7f)'
C="--dir $D --who kai-304-AO --job #304·AO"; F=ops/silent-fill-694/fill.cjs; KNOWN=cartesia_d293d509-eb96-4df4-8cfd-80a693aa49a9
declare -A T1=([ara_for_eng]=cartesia_9825cf5f-6aff-412a-80c5-bc58a8d55bc4 [deu_for_eng]=cartesia_b9de4a89-2257-424b-94c2-db18ba68c81a)
declare -A T2=([ara_for_eng]=cartesia_664aec8a-64a4-4437-8a0b-a61aa4f51fe6 [deu_for_eng]=cartesia_afa425cf-5489-4a09-8a3f-d3cb1f82150d)
others() { curl -s -m20 http://localhost:4317/api/jobs -H @<(printf 'x-cs-conv: %s' "$CS_CONV_TOKEN") | jq -r '(.jobs // .)[] | select((.status // .state)=="running") | (.label // .jobLabel // "")' | grep '^APPLY' | grep -vc '^APPLY card 1:'; }
trylater() { [ -f $D/results/$1.jsonl ] && jq -s '[.[]|select(.render.status==502 or .render.status==503 or .render.status==504 or .render.code=="POPTY_UNAVAILABLE" or .render.error=="non-JSON answer")]|length' $D/results/$1.jsonl || echo 0; }
pending() { python3 -I - "$D/live/slots.json" "$D/results/$1.jsonl" "$1" <<'PY'
import json,sys,os
s=[x for x in json.load(open(sys.argv[1])) if x['course']==sys.argv[3] and not x['held_job']]
done=set(json.loads(l)['key'] for l in open(sys.argv[2])) if os.path.exists(sys.argv[2]) else set()
print(sum(1 for x in s if f"{x['phraseId']}|{x['role']}" not in done))
PY
}
for c in ara_for_eng deu_for_eng; do
  while [ "$(pending $c)" -gt 0 ]; do
    n=$(others); [ "${n:-9}" -ge 3 ] && { echo "STOP writer cap: $n other APPLY jobs"; exit 10; }
    python3 -I ops/silent-fill-694/dump-course.py $c $S/$c.json 700 || { echo "STOP dump failed $c"; exit 11; }
    rm -rf $S/pc; mkdir -p $S/pc; cp $S/$c.json $S/pc/
    python3 -I $D/plan.py precheck $S/pc $D/live/slots.json
    before=$(pending $c)
    node $F run $c $C --roles target1 --voice ${T1[$c]} --max 60 --purpose "$P"
    node $F run $c $C --roles target2 --voice ${T2[$c]} --max 60 --purpose "$P"
    node $F run $c $C --roles known --voice $KNOWN --max 60 --purpose "$P"
    [ "$(trylater $c)" -gt 0 ] && { echo "STOP try-later answers in $c"; exit 12; }
    [ "$(pending $c)" -ge "$before" ] && { echo "STOP no progress $c"; exit 13; }
    echo "BATCH $c pending $(pending $c) at $(date -u +%T)"
  done
  echo "COURSE DONE $c"
done
echo ALL-DONE
