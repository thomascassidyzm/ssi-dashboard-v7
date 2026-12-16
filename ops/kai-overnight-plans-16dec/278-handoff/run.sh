#!/bin/bash
# usage: run.sh batch...   dry run then apply each; retries on POPTY_RESTARTING up to 20x30s
cd /home/tomcassidy/watson-work/ssi-dashboard-v7/278-jpn-for-eng-apply-kai-approved-1
S=$CS_SCRATCH
call(){ node tools/agent-admin/call.cjs --key kai --agent kai-278 POST /api/admin/course-edit/jpn_for_eng/edit-batch --body-file "$1" > "$2" 2>&1; }
for b in "$@"; do
  python3 -c "import json,sys;d=json.load(open(sys.argv[1]));d['apply']=True;json.dump(d,open(sys.argv[2],'w'),ensure_ascii=False)" $S/$b.json $S/$b.apply.json
  for mode in dry apply; do
    f=$S/$b.json; [ $mode = apply ] && f=$S/$b.apply.json
    for i in $(seq 1 20); do
      call $f $S/$b.$mode.out
      grep -q '"ok":true' $S/$b.$mode.out && break
      grep -q 'POPTY_RESTARTING\|ECONNREFUSED\|fetch failed\|other side closed' $S/$b.$mode.out || break
      sleep 30
    done
    ok=$(python3 -c "import json,sys
try: d=json.load(open(sys.argv[1]))
except Exception: print('BAD'); sys.exit()
print(d.get('ok'), d.get('event_id'), (d.get('error') or '')[:300])" $S/$b.$mode.out)
    echo "$b $mode $ok"
    case "$ok" in True*) ;; *) echo "STOP at $b"; exit 1;; esac
    sleep 3
  done
done
