#!/usr/bin/env bash
# November 2026 Canolfan return — ONE STEP (cs #539). All five old files are in (report_(32) = OldCohorts SOUTH).
#
#   docs/shared/canolfan/rerun_nov_2026.sh                         # rebuild the final workbook
#   docs/shared/canolfan/rerun_nov_2026.sh "/path/to/report (N).csv"  # swap in a different OldCohorts SOUTH download
#
# An argument is a raw (or anonymised) "OldCohorts 2023_12 Pawb" download for the SOUTHERN course, 1 Dec.
# It is hashed in memory and saved as report_(N)_anon.csv; no email is written anywhere.
# New-app rows: uses newapp_rows_2026-11_anon.csv if present, else runs ssi-learning-app's
# tools/cohort-usage/hashed-rows.mjs on the QA copy (watson-1 only; that tool must be landed first).
# Missing new-app rows or south file = a PROVISIONAL workbook, marked as such. Needs python3 with pandas + openpyxl (PYTHON=... to choose).
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
PY=${PYTHON:-python3}
ROWS=${NEWAPP_ROWS:-$HERE/newapp_rows_2026-11_anon.csv}
GROUP=673b0490-81a8-4f83-a2a9-c2e87baf1ec3   # Canolfan

if [ ! -f "$ROWS" ]; then
  LAPP=${LAPP:-/home/tomcassidy/SSi/ssi-learning-app}
  if [ -f "$LAPP/tools/cohort-usage/hashed-rows.mjs" ] && [ -f "$HOME/ssi-restore/qa-copy.env" ]; then
    ( set -a; . "$HOME/ssi-restore/qa-copy.env"; set +a; cd "$LAPP"
      node tools/cohort-usage/hashed-rows.mjs --group "$GROUP" --from 2026-11-01 --to 2026-11-30 --out "$ROWS" )
  else
    echo "rerun: no new-app rows ($ROWS) and no hashed-rows.mjs in $LAPP — building WITHOUT the new app (provisional)" >&2
    ROWS=""
  fi
fi

args=()
[ -n "${1:-}" ] && args+=(--south-oldcohorts "$1")
[ -n "$ROWS" ] && args+=(--newapp-rows "$ROWS")
[ -f "$HERE/newapp_summary_2026-11.csv" ] && args+=(--newapp-summary "$HERE/newapp_summary_2026-11.csv")
exec "$PY" "$HERE/build_blended_month.py" "${args[@]}"
