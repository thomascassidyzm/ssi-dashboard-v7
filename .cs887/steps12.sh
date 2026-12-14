set -u; S="$1"; C="$2"; cd "$S"
W(){ node ~/command-surface/tools/cs-wake-send.cjs e9bca029-5a5b-4555-9a24-a90b1fe47683 "$1"; exit 0; }
curl -s -m 1500 -X POST localhost:3470/api/production/$C/export-legacy-with-state -H 'Content-Type: application/json' -d '{"withAudio":false,"useAsIs":false,"machineName":"hetzner-1-cs887"}' -w "\n%{http_code}" > $C.step1.raw; rc=$?; code=$(tail -1 $C.step1.raw); sed '$d' $C.step1.raw > $C.step1.json; [ $rc = 0 ] && [ "$code" = 200 ] || W "WAKE: $C step1 call failed rc=$rc http=$code $(head -c 200 $C.step1.json)"
python3 -c "
import json,sys;d=json.load(open('$C.step1.json'))
w=d.get('warnings') or [];m=d.get('missingSamples') or []
print('STEP1',json.dumps(d.get('stats'))[:400],'warnings',len(w),'missing',len(m),'err',d.get('error'))
sys.exit(1 if (d.get('error') or m or any('missing' in x.lower() or 'exists' in x.lower() for x in w)) else 0)" > step1.sum 2>&1 || W "WAKE: $C step1 HOLDS — $(head -c 300 step1.sum)"
T0=$(date -u +%FT%T)
curl -s -m 1200 -X POST localhost:3470/api/production/$C/verify-s3 -H 'Content-Type: application/json' -d '{"fixDurations":true}' > $C.step2.start.json
for i in $(seq 1 180); do sleep 30; curl -s localhost:3470/api/production/$C/export-state > $C.state.json
 python3 -c "
import json,sys;d=json.load(open('$C.state.json'));t=d.get('s3VerifiedAt') or ''
sys.exit(0 if t[:19]>'$T0' else 1)" && break; done
python3 -c "
import json;d=json.load(open('$C.state.json'));v=d.get('s3Verification') or {}
print('s3Verified',d.get('s3Verified'),d.get('s3VerifiedAt'),'total',v.get('total'),'missing',v.get('missing'),'formatFailed',v.get('formatFailed'),'durMismatch',v.get('durationMismatched'),'gap',v.get('audioCheckGap'))" > step2.sum
W "WAKE: $C steps 1-2 done. $(head -c 200 step1.sum) | $(cat step2.sum)"
