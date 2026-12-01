#!/usr/bin/env bash
# cs #386·AN: day 9 (jpn_for_eng + kor_for_eng) night apply, run by a systemd timer at 23:30 UK:
#   bash ops/voice-casting/azure-to-cartesia/day9-night.sh <wake conversation id>
# LIBRARY-ONLY. Every paid ask of day9-batch.jsonl re-records words that already have an Azure take, so the route refuses it
# 409 EXISTS_IN_LANGUAGE unless Kai's own approval or a Tom-signed re-record row covers it (rerecord-gate.cjs rerecordGranted);
# on 1 Dec 17:40Z neither was in force (rerecord-permission.cjs status: none) and this job may not mint a Kai token. So
# tonight sends only day9-library.jsonl (the 467 asks whose words the cast voice already says in the same course): each is a
# free library link, its slots re-pointed by link-clip replace + expectCurrent. A non-library answer stops the run (--library-only).
# CS_CONV_TOKEN comes from the environment (systemd-run --setenv), never a command line.
set -u
CONV="$1"
cd "$(git rev-parse --show-toplevel)"
HERE=ops/voice-casting/azure-to-cartesia
EVID="$HOME/ssi-evidence/ssi-dashboard-v7/$HERE"; mkdir -p "$EVID"
WAKE() { node "$HOME/command-surface/tools/cs-wake-send.cjs" "$CONV" "$1"; }
ts() { date -u +%FT%TZ; }
echo "$(ts) day 9 night at $(git rev-parse --short HEAD)"

STOP=$(node tools/tts-stop.cjs status 2>/dev/null | grep -m1 "stop is")
case "$STOP" in *"IS ON"*) WAKE "WAKE: #386 day 9 NOT run: Tom's audio stop is on ($STOP)"; exit 1;; esac

# At most 3 DB writers including this one: wait (<= 3 h) while 3+ known night writers are active.
for i in $(seq 1 180); do
  OTHERS=$(systemctl --user list-units --state=active --no-legend --plain '*.service' 2>/dev/null | awk '{print $1}' \
    | grep -Ei '273-apply|sinhala|sin[-_]|cs-long.*301|cs-long.*38[123]|cs198-night' | grep -v 386 | tr '\n' ' ')
  N=$(echo "$OTHERS" | wc -w)
  [ "$N" -le 2 ] && break
  [ "$i" = 1 ] && echo "$(ts) $N other writers active ($OTHERS): waiting"
  sleep 60
done
if [ "$N" -gt 2 ]; then WAKE "WAKE: #386 day 9 NOT run: $N other DB writers still active after 3 h ($OTHERS)"; exit 1; fi
echo "$(ts) other writers: $N ($OTHERS)"

node $HERE/run-day.cjs --day 9 --batch $HERE/day9-library.jsonl --library-only --cap 1000 --gate-wait
RC=$?
END=$(tail -1 "$EVID/day9-results.jsonl" 2>/dev/null | head -c 1500)
WAKE "WAKE: #386 day 9 library-only run exited $RC: $END"
