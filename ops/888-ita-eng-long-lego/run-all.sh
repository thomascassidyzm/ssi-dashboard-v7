#!/usr/bin/env bash
# cs #894: apply the remaining family-5 splits one LEGO at a time (clips cached per LEGO, so a re-run is free).
# Stops for good on a spend/door refusal (never retried); waits out a Popty restart drain and retries that LEGO.
cd "$(dirname "$0")"
LOG=applied/run-all.log
spent(){ node -e 'const fs=require("fs");let n=0;for(const l of fs.readFileSync("applied/renders.jsonl","utf8").trim().split("\n"))n+=JSON.parse(l).charsSpent||0;console.log(n)'; }
for id in "$@"; do
  for try in 1 2 3 4 5 6 7 8 9 10; do
    s=$(spent); if [ "$s" -gt 14500 ]; then echo "CAP: $s chars spent, stopping before $id" | tee -a $LOG; exit 3; fi
    out=$(node split.cjs run "$id" --render --apply 2>&1); echo "$out" >> $LOG
    if echo "$out" | grep -qiE "POPTY_RESTARTING|restarting for a deploy|fetch failed"; then echo "$id drain, wait (try $try)" >> $LOG; sleep 150; continue; fi
    break
  done
  res=$(echo "$out" | tail -1); echo "RESULT $id $res" | tee -a $LOG
  node split.cjs readback "$id" >> $LOG 2>&1
  if echo "$out" | grep -qE 'DAILY_TOTAL_CAP|NOT_IN_CHAIN|"code":"REPEAT"|"status":402|TTS_STOP|TOM_STOP'; then echo "SPEND/DOOR REFUSAL at $id — stopping" | tee -a $LOG; exit 2; fi
done
echo "DONE spent $(spent)" | tee -a $LOG
