-- Where the copy's bytes are (cs #344·AM, Tom 2026-11-30: "How can the SSI copy need 50 GB when our Supabase DB is only about 2 GB?").
-- Per table: heap, TOAST, all its indexes, total; biggest 40, plus the database total. Read-only catalogue query.
-- Run: psql -At -F'|' -d <copy> -f tools/qa-copy/sizes.sql
SELECT n.nspname || '.' || c.relname AS rel,
       pg_relation_size(c.oid) / 1048576 AS heap_mb,
       COALESCE(pg_total_relation_size(c.reltoastrelid), 0) / 1048576 AS toast_mb,
       pg_indexes_size(c.oid) / 1048576 AS index_mb,
       pg_total_relation_size(c.oid) / 1048576 AS total_mb,
       c.reltuples::bigint AS est_rows,
       (SELECT count(*) FROM pg_index i WHERE i.indrelid = c.oid) AS n_indexes
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind IN ('r', 'm', 'p')
ORDER BY pg_total_relation_size(c.oid) DESC
LIMIT 40;
SELECT 'DATABASE ' || current_database(), pg_database_size(current_database()) / 1048576;
