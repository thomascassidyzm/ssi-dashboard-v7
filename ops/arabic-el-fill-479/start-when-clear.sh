#!/usr/bin/env bash
# #528·BC 30 Dec: start only on two memory readings in a row at startMB or more; not clear by $1 (ISO time) = no run tonight.
cd "$(dirname "$0")/../.." || exit 1
ME=21e89436-8fe2-4d6a-93d4-9c6d8ff1222a
say() { echo "$(date -u +%FT%TZ) $1"; node ~/command-surface/tools/cs-wake-send.cjs $ME "$1"; }
LAST=$(date -u -d "$1" +%s) || exit 64
while [ "$(date -u +%s)" -lt "$LAST" ]; do
  R=$(node -e '
    const fs = require("fs"), db = require("./ops/arabic-el-fill-479/lanes.json").db
    const rows = fs.readFileSync(db.memoryDir + "/" + new Date().toISOString().slice(0, 10) + ".jsonl", "utf8").trim().split("\n").slice(-2).map(JSON.parse)
    const ok = rows.length === 2 && Date.now() - Date.parse(rows[1].at) < 300000 && rows.every((r) => r.freeMB >= db.startMB)
    console.log((ok ? "CLEAR " : "LOW ") + rows.map((r) => r.freeMB + " MB at " + r.at.slice(11, 19) + "Z").join(", "))' 2>/dev/null)
  echo "$(date -u +%FT%TZ) [start] ${R:-no reading}"
  if [[ $R == CLEAR* ]]; then
    say "WAKE: Arabic recording STARTED $(date -u +%H:%M:%SZ), memory ${R#CLEAR }. Send #528 the actual start time."
    exec ops/arabic-el-fill-479/run.sh
  fi
  sleep 30
done
say "WAKE: Arabic did NOT start: memory not at 1,200 MB twice by $1 (last: ${R:-no reading}). Tell #528, another night; stop timers cs-wake-479-check2 and cs-wake-479-end2."
