-- Every index over 50 MB in the copy, with its table and definition (cs #344·AM): which secondary indexes the copy carries.
-- Run: psql -At -F'|' -d <copy> -f tools/qa-copy/index-sizes.sql
SELECT t.relname AS tbl, c.relname AS idx, pg_relation_size(c.oid) / 1048576 AS mb, i.indisprimary, i.indisunique,
       pg_get_indexdef(c.oid) AS def
FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid JOIN pg_class t ON t.oid = i.indrelid
WHERE pg_relation_size(c.oid) > 50 * 1048576
ORDER BY pg_relation_size(c.oid) DESC;
