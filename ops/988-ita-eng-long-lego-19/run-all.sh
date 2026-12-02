#!/usr/bin/env bash
# cs #988: render + apply each item in turn (clips cached per item, so a re-run spends nothing twice), then read back.
# Stops for good on a spend/door refusal (never retried); re-sends only after a POPTY_RESTARTING drain.
cd "$(dirname "$0")"
LOG=applied/run-all.log
spent(){ [ -f applied/renders.jsonl ] || { echo 0; return; }; node -e 'const fs=require("fs");let n=0;for(const l of fs.readFileSync("applied/renders.jsonl","utf8").trim().split("\n"))n+=JSON.parse(l).charsSpent||0;console.log(n)'; }
for id in "$@"; do
  for try in 1 2 3 4 5 6; do
    s=$(spent); if [ "$s" -gt 3600 ]; then echo "CAP: $s chars spent, stopping before $id" | tee -a $LOG; exit 3; fi
    out=$(node apply.cjs run "$id" --render --apply 2>&1); echo "$out" >> $LOG
    if echo "$out" | grep -q POPTY_RESTARTING; then echo "$id drain, wait (try $try)" >> $LOG; sleep 150; continue; fi
    break
  done
  echo "RESULT $id $(echo "$out" | tail -1)" | tee -a $LOG
  node apply.cjs readback "$id" >> $LOG 2>&1
  if echo "$out" | grep -qE 'DAILY_TOTAL_CAP|NOT_IN_CHAIN|"code":"REPEAT"|"status":402|TTS_STOP|TOM_STOP|SPOKEN_DIFFERS'; then echo "SPEND/DOOR REFUSAL at $id — stopping" | tee -a $LOG; exit 2; fi
done
echo "DONE spent $(spent)" | tee -a $LOG
