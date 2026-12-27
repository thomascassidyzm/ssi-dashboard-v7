#!/usr/bin/env bash
# cs #876: repairs refresh_estate_audio_dead_stubs() (database/changes/20261227_estate_audio_dead_stubs_refresh.sql). Kai's yes first.
#   sudo -u popty -H tools/migrations-20261227-estate-dead-stubs.sh show      the live definition; writes nothing. Read it before apply
#   sudo -u popty -H tools/migrations-20261227-estate-dead-stubs.sh apply
#   sudo -u popty -H tools/migrations-20261227-estate-dead-stubs.sh rollback
#   SSI_OWNER_ENV=~/ssi-restore/qa-copy.env tools/migrations-20261227-estate-dead-stubs.sh rehearse   nightly copy only, rolled back
# Owner login read from /etc/popty/owner.env inside this process and passed as PG* env (never argv), as
# tools/migrations-20261124-hand-edit-lock.sh does.
set -uo pipefail
cd "$(dirname "$0")/.."
MODE="${1:?show|apply|rollback|rehearse}"
M=database/changes/20261227_estate_audio_dead_stubs_refresh
OWNER_ENV="${SSI_OWNER_ENV:-/etc/popty/owner.env}"
[ -r "$OWNER_ENV" ] || { echo "cannot read $OWNER_ENV"; exit 64; }
url=$(sed -n 's/^DATABASE_URL=//p' "$OWNER_ENV" | head -1 | tr -d '\r"'"'")
export PGAPPNAME=popty-migration-20261227-estate-dead-stubs PGCONNECT_TIMEOUT=15
export PGOPTIONS="-c lock_timeout=3000 -c statement_timeout=8000"
DB_ARG=()
if [[ "$url" =~ ^postgres(ql)?://([^:]+):([^@]+)@([^:/]+):?([0-9]*)/?([^?]*) ]]; then
  urldecode() { local s="${1//+/ }"; printf '%b' "${s//%/\\x}"; }
  export PGUSER="$(urldecode "${BASH_REMATCH[2]}")" PGPASSWORD="$(urldecode "${BASH_REMATCH[3]}")" PGHOST="${BASH_REMATCH[4]}"
  export PGPORT="${BASH_REMATCH[5]:-5432}" PGDATABASE="${BASH_REMATCH[6]:-postgres}"
elif [[ "$url" =~ ^postgres(ql)?://[^:@/]*@/ssi_copy_ ]]; then
  DB_ARG=(-d "$url")   # password-less socket URI (the nightly copy): nothing secret on argv
else
  echo "cannot parse $OWNER_ENV"; exit 64
fi
unset url
case "$MODE" in
  show)     psql -X -x "${DB_ARG[@]}" -v ON_ERROR_STOP=1 -f "$M.SHOW.sql" ;;
  apply)    psql -X -1 "${DB_ARG[@]}" -v ON_ERROR_STOP=1 -f "$M.sql" ;;
  rollback) psql -X -1 "${DB_ARG[@]}" -v ON_ERROR_STOP=1 -f "$M.ROLLBACK.sql" ;;
  rehearse) [ ${#DB_ARG[@]} -gt 0 ] || { echo "rehearse runs on the nightly copy only"; exit 64; }
            psql -X "${DB_ARG[@]}" -v ON_ERROR_STOP=1 -f "$M.REHEARSE.sql" ;;
  *) echo "unknown mode $MODE"; exit 64 ;;
esac
