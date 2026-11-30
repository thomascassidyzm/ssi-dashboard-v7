#!/usr/bin/env bash
# cs #714·AM (Kai #709) eng_for_ben ruled families — ONE night, ONE writer, in this order, each step only after the last:
#   A   precheck (seed + LEGO live = copy, else drift/held) → governed applier (moves' copies + their own clips, exact-twin
#       deletes, family 6/4 deletes, 0-char punctuation edits)
#   A2  deletes of the moved originals whose copies are live with the same clips (make-before-break)
#   R   renders (library first, cap 2,300 chars, refused/over-cap groups held whole)
#   B   text edits + their new clips linked; precheck first
#   readback (served clip id on every touched slot; silent-slot count) → listen page of NEW clips (UNHEARD)
# Then wakes the owning conversation with the numbers (also on any exit, via the trap). No secret on any argv: --key kai is
# resolved by the signer (sudo -u popty), the wake token comes from CS_CONV_TOKEN in the unit's environment.
# Window: applier and renders refuse outside 22:00-07:00 UK themselves (exit 75); this stops at 06:30 UK.
set -u
W="$(cd "$(dirname "$0")/../.." && pwd)"; cd "$W" || exit 1
D=ops/paid-cleanup-ben-709; T="node $D/tools/night.cjs"
SELF=eaf7af9e-7f26-4da2-b50b-4a4e4f821c2c       # this job (#714·AM)
LOG="$HOME/ssi-evidence/ssi-dashboard-v7/ops/paid-cleanup-ben-709/night-$(date -u +%Y%m%d).log"
mkdir -p "$(dirname "$LOG")"; exec >>"$LOG" 2>&1
SUMMARY=""; add() { SUMMARY="$SUMMARY | $1"; echo "== $1"; }
WOKE=0
wake() { [ "$WOKE" = 1 ] && return; WOKE=1; touch "$W/$D/.woke"; node "$HOME/command-surface/tools/cs-wake-send.cjs" "$SELF" "WAKE ben709 night run ended $(date -u +%FT%TZ): ${1:-}${SUMMARY} (log $LOG)"; }
trap 'wake "EXIT/SIGNAL before the end —"' EXIT
ukh() { TZ=Europe/London date +%-H; }
late() { local h m; h=$(ukh); m=$(TZ=Europe/London date +%-M); [ "$h" -ge 7 ] && [ "$h" -lt 22 ] || { [ "$h" -eq 6 ] && [ "$m" -ge 30 ]; }; }
echo "=== start $(date -u +%FT%TZ) head=$(git rev-parse --short HEAD)"
curl -s -m 20 http://localhost:3470/health | grep -q '"governed":true' || { add "Popty /health not governed:true — nothing sent"; exit 0; }
writers() { systemctl --user list-units --state=active --no-legend --plain 'cs-long-*' 2>/dev/null | awk '{print $1}' \
  | grep -E 'a2c|item|apply|night|tiles|relink|render|fill' | grep -v 'ben709' | wc -l; }
while [ "$(writers)" -ge 3 ]; do   # brief: at most 3 concurrent writers; this runner never makes a 4th
  if late; then add "skipped: $(writers) other DB writers still running at $(ukh)h UK"; exit 0; fi
  echo "$(date -u +%T) $(writers) other writers active; waiting"; sleep 300
done
apply() { node tools/changeset/apply-changeset.cjs "$1" --key kai --agent kai-709 --batch 25; }
cnt() { [ -f "$1.applied.jsonl" ] && node -e 'const m=new Map();for(const l of require("fs").readFileSync(process.argv[1],"utf8").split("\n").filter(Boolean)){const r=JSON.parse(l);for(const i of r.ops||[])m.set(i,r.status)}const c={};for(const v of m.values())c[v]=(c[v]||0)+1;console.log(JSON.stringify(c))' "$1.applied.jsonl" || echo "{}"; }

# --- A
$T precheck A || { add "A precheck could not read live — stopped"; exit 1; }
apply $D/A.changeset.jsonl; rc=$?; add "A exit $rc $(cnt $D/A.changeset.jsonl)"
[ $rc -eq 75 ] && exit 0; [ $rc -eq 1 ] && { add "A stopped on an error — nothing after it runs"; exit 1; }
# --- A2
$T a2 || { add "a2 build failed"; exit 1; }
apply $D/A2.changeset.jsonl; rc=$?; add "A2 exit $rc $(cnt $D/A2.changeset.jsonl)"
[ $rc -eq 75 ] && exit 0
late && { add "window closing before renders"; exit 0; }
# --- R
$T render; rc=$?; add "render exit $rc"
[ $rc -eq 3 ] && add "render STOPPED on a spend refusal"
[ $rc -eq 75 ] && exit 0
# --- B
$T b || { add "b build failed"; exit 1; }
if [ "$(head -1 $D/B.changeset.jsonl | node -e 'process.stdout.write(String(JSON.parse(require("fs").readFileSync(0,"utf8")).ops))')" != "0" ]; then
  $T precheck B || { add "B precheck could not read live — stopped"; exit 1; }
  apply $D/B.changeset.jsonl; rc=$?; add "B exit $rc $(cnt $D/B.changeset.jsonl)"
  $T intros; add "intros exit $?"
fi
# --- readback + listen
$T readback; add "readback exit $? $(node -e 'const r=require(process.argv[1]);console.log(`silent=${r.silent_slots} mismatches=${r.mismatches.length} rows=${r.rows_checked}`)' "$W/$D/readback.json" 2>/dev/null)"
$T listen; add "listen $(cat $D/listen-page.url 2>/dev/null)"
trap - EXIT
wake "DONE"
