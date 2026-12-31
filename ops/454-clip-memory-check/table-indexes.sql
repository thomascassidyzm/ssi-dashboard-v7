-- Every index on one table of the NIGHTLY COPY: its definition, and whether it is valid and ready (cs #454). READ-ONLY.
-- Works on a table whose rows the backup leaves out (content_audit_log), which index-sizes.sql cannot show. An index
-- rebuilt by the restore is always valid HERE; what it says about live is that pg_dump skips an invalid index, so one
-- present in the copy was valid on live when the backup was taken. No rows back = no such table or no index.
-- Run: set -a; . /home/tomcassidy/ssi-restore/qa-copy.env; set +a
--      psql "$DATABASE_URL" -X -v tbl=content_audit_log -f ops/454-clip-memory-check/table-indexes.sql
SET default_transaction_read_only = on;
SELECT current_database() AS copy, c.relname AS index, i.indisvalid AS valid, i.indisready AS ready,
       pg_get_indexdef(c.oid) AS definition
FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid JOIN pg_class t ON t.oid = i.indrelid
JOIN pg_namespace n ON n.oid = t.relnamespace
WHERE n.nspname = 'public' AND t.relname = :'tbl' ORDER BY c.relname;
