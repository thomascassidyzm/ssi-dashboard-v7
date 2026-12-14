#!/usr/bin/env bash
# cs #512: applies or rolls back database/migrations/20261212_course_export_states_manifest_status_published.sql —
# course_export_states.manifest_status CHECK widened to allow 'published' (Kai's yes 14 Dec 12:23Z, lane rule #942·AU).
# Read the live CHECK before and after: node tools/db/read-check-constraint.cjs course_export_states manifest_status
#   sudo -u popty -H tools/migrations-20261212-manifest-status-published.sh dry       # whole apply, then ROLLBACK
#   sudo -u popty -H tools/migrations-20261212-manifest-status-published.sh apply
#   sudo -u popty -H tools/migrations-20261212-manifest-status-published.sh rollback
# Owner login read from /etc/popty/owner.env inside this process and passed as PG* env (never argv), as
# tools/migrations-20261126-round-index-table.sh does.
set -uo pipefail
cd "$(dirname "$0")/.."
MODE="${1:?dry|apply|rollback}"
M=database/migrations/20261212_course_export_states_manifest_status_published
OWNER_ENV="${SSI_OWNER_ENV:-/etc/popty/owner.env}"
[ -r "$OWNER_ENV" ] || OWNER_ENV="$HOME/.config/ssi-db/owner.env"
url=$(sed -n 's/^DATABASE_URL=//p' "$OWNER_ENV" 2>/dev/null | head -1 | tr -d '\r"'"'")
export PGAPPNAME=popty-migration-20261212-manifest-status-published PGCONNECT_TIMEOUT=15
DB_ARG=()
if [[ "$url" =~ ^postgres(ql)?://([^:]+):([^@]+)@([^:/]+):?([0-9]*)/?([^?]*) ]]; then
  urldecode() { local s="${1//+/ }"; printf '%b' "${s//%/\\x}"; }
  export PGUSER="$(urldecode "${BASH_REMATCH[2]}")" PGPASSWORD="$(urldecode "${BASH_REMATCH[3]}")" PGHOST="${BASH_REMATCH[4]}"
  export PGPORT="${BASH_REMATCH[5]:-5432}" PGDATABASE="${BASH_REMATCH[6]:-postgres}"
elif [[ "$url" =~ ^postgres(ql)?://[^:@/]*@ ]]; then
  DB_ARG=(-d "$url")
else
  echo "cannot parse $OWNER_ENV"; exit 64
fi
unset url
BF=database/migrations/20261214_course_export_states_spa_for_eng_backfill
case "$MODE" in
  dry)      psql -X "${DB_ARG[@]}" -v ON_ERROR_STOP=1 -c BEGIN -f "$M.sql" -c ROLLBACK ;;
  apply)    psql -X "${DB_ARG[@]}" -v ON_ERROR_STOP=1 -1 -f "$M.sql" ;;
  rollback) psql -X "${DB_ARG[@]}" -v ON_ERROR_STOP=1 -f "$M.ROLLBACK.sql" ;;
  # cs #622: spa_for_eng row -> published v11.0.0; read before/after with GET :3470/api/production/spa_for_eng/export-state
  backfill)          psql -X "${DB_ARG[@]}" -v ON_ERROR_STOP=1 -1 -f "$BF.sql" ;;
  backfill-rollback) psql -X "${DB_ARG[@]}" -v ON_ERROR_STOP=1 -1 -f "$BF.ROLLBACK.sql" ;;
  *) echo "unknown mode $MODE"; exit 64 ;;
esac
