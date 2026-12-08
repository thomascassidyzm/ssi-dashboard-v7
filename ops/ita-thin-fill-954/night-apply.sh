#!/usr/bin/env bash
# The quiet-hours apply for one course of the Italian thin fill (see README). Run from the repo root of a checkout
# that contains this commit. Every DB touch is Popty's own route: GET …/seeds (read) and the committed changeset applier.
set -uo pipefail
COURSE="$1"; AGENT="${2:-kai-966-ita-thin-fill}"
REPO="$(cd "$(dirname "$0")/../.." && pwd)"; OPS="$REPO/ops/ita-thin-fill-954"
IN="$HOME/ssi-evidence/italian-thin-fill-480"; EV="$HOME/ssi-evidence/italian-thin-fill-954"; mkdir -p "$EV"
TS=$(date -u +%Y%m%dt%H%M%Sz)
cd "$REPO"
gate() { # wait (≤30 min) while Popty's live DB load gate is red
  for i in $(seq 1 60); do
    L=$(curl -s -m 10 http://localhost:3470/health | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).dbLoadGate.level)}catch{console.log("unknown")}})')
    [ "$L" != "red" ] && { echo "load gate: $L"; return 0; }; echo "load gate red, waiting"; sleep 30
  done; echo "load gate red for 30 min"; return 1
}
read_live() { gate || return 1; curl -s -m 600 -H 'x-agent-id: '"$AGENT" "http://localhost:3470/api/production/$COURSE/seeds?status=all" -o "$1" && node -e 'const j=require(process.argv[1]);if(!Array.isArray(j.seeds)||!j.seeds.length)process.exit(1);let p=0;for(const s of j.seeds)for(const l of s.legos||[])p+=(l.basket_phrases||[]).length;console.log("live read",j.seeds.length,"seeds",p,"phrases")' "$1"; }
echo "== $(date -u) live read 1"; read_live "$EV/$COURSE.live-before.$TS.json" || { echo "STOP: live read failed"; exit 1; }
echo "== build"; node tools/course-optimization/ita-thin-fill-954.cjs build "$COURSE" "$IN/$COURSE.fill.json" "$IN/$COURSE.dump.json" "$EV/$COURSE.live-before.$TS.json" "$OPS" || { echo "STOP: build failed"; exit 1; }
CS="$OPS/$COURSE.changeset.jsonl"
node tools/changeset/apply-changeset.cjs "$CS" --check || { echo "STOP: check failed"; exit 1; }
echo "== dry run"; gate; node tools/changeset/apply-changeset.cjs "$CS" --key kai --agent "$AGENT" --dry-run; RC=$?; echo "dry-run exit $RC"
[ "$RC" = 0 ] || [ "$RC" = 2 ] || { echo "STOP: dry run exit $RC"; exit 1; }
echo "== apply"; gate; node tools/changeset/apply-changeset.cjs "$CS" --key kai --agent "$AGENT"; RC=$?; echo "apply exit $RC"
echo "== $(date -u) live read 2"; read_live "$EV/$COURSE.live-after.$TS.json" && node tools/course-optimization/ita-thin-fill-954.cjs readback "$CS" "$EV/$COURSE.live-after.$TS.json" | tee "$OPS/$COURSE.readback.json"
echo "== done apply-exit $RC"; exit $RC
