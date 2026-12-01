#!/usr/bin/env bash
# cs #386·AN: day 9 PAID nights (jpn_for_eng then kor_for_eng, file order), run by a timer at 23:30 UK on 2, 3 and 4 Dec:
#   bash ops/voice-casting/azure-to-cartesia/day9-paid.sh <wake conversation id>
# KAI'S APPROVAL, his own words in his room, 1 Dec 17:38Z: "Yes, approve re-recording the existing azure lines in Japanese and
# Korean into their Cartesia voices." Sent the sanctioned way: run-day.cjs --approver kai --reason <that quote> signs
# kai:<run date>:<reason>, and Popty's /render verifies its origin (approval-origin.cjs: x-cs-conv from CS_CONV_TOKEN must
# resolve to Kai's seat). This lets the EXISTS_IN_LANGUAGE re-records through; every other guard still applies.
# Cap 85,000 Cartesia chars for the whole of day 9 (run-day --cap counts every day-9 logged render, all nights).
# One ask at a time, --gate-wait, stops at 07:00 UK; the results ledger resumes the next night (logged asks never re-sent).
set -u
CONV="$1"
cd "$(git rev-parse --show-toplevel)"
HERE=ops/voice-casting/azure-to-cartesia
EVID="$HOME/ssi-evidence/ssi-dashboard-v7/$HERE"; mkdir -p "$EVID"
LOG="$EVID/day9-results.jsonl"
WAKE() { node "$HOME/command-surface/tools/cs-wake-send.cjs" "$CONV" "$1"; }
ts() { date -u +%FT%TZ; }
echo "$(ts) day 9 paid night at $(git rev-parse --short HEAD)"

# Window end fixed now (07:00 UK the morning after this start), so a long writer wait never runs into the day.
if [ "$(TZ=Europe/London date +%H)" -ge 12 ]; then UNTIL=$(TZ=Europe/London date -d 'tomorrow 07:00' -u +%FT%TZ); else UNTIL=$(TZ=Europe/London date -d 'today 07:00' -u +%FT%TZ); fi

# Done already (an earlier night finished the full list): say so once and stop.
if [ -f "$LOG" ] && python3 -I -c "import json,sys;r=[json.loads(l) for l in open(sys.argv[1]) if l.strip()];s=[x for x in r if x.get('kind')=='start'];e=[x for x in r if x.get('kind')=='end'];sys.exit(0 if s and e and s[-1].get('batch','').endswith('day9-batch.jsonl') and e[-1].get('stop')=='list complete' else 1)" "$LOG"; then
  WAKE "WAKE: #386 day 9 paid: full list already complete, nothing run tonight"; exit 0
fi

STOP=$(node tools/tts-stop.cjs status 2>/dev/null | grep -m1 "stop is")
case "$STOP" in *"IS ON"*) WAKE "WAKE: #386 day 9 paid NOT run: Tom's audio stop is on ($STOP)"; exit 1;; esac

# At most 3 DB writers including this one.
for i in $(seq 1 180); do
  OTHERS=$(systemctl --user list-units --state=active --no-legend --plain '*.service' 2>/dev/null | awk '{print $1}' \
    | grep -Ei '273-apply|sinhala|sin[-_]|cs-long.*301|cs-long.*38[123]|cs198-night' | grep -v 386 | tr '\n' ' ')
  N=$(echo "$OTHERS" | wc -w)
  [ "$N" -le 2 ] && break
  [ "$i" = 1 ] && echo "$(ts) $N other writers active ($OTHERS): waiting"
  sleep 60
done
if [ "$N" -gt 2 ]; then WAKE "WAKE: #386 day 9 paid NOT run tonight: $N other DB writers still active after 3 h ($OTHERS)"; exit 1; fi

REASON='jpn/kor a2c day 9 (cs #386), Kai 1 Dec 17:38Z: "Yes, approve re-recording the existing azure lines in Japanese and Korean into their Cartesia voices."'
node $HERE/run-day.cjs --day 9 --batch $HERE/day9-batch.jsonl --approver kai --reason "$REASON" --cap 85000 --gate-wait --until "$UNTIL"
RC=$?
END=$(tail -1 "$LOG" 2>/dev/null | head -c 1500)
WAKE "WAKE: #386 day 9 paid night exited $RC: $END"
