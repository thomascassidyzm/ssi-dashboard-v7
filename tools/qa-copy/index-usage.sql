-- Which indexes the copy's readers actually used since the copy was built (cs #344·AM): idx_scan per index over 20 MB,
-- with size and whether it backs a primary key / unique constraint. Stats start at each night's restore, so this is
-- one day of real reads (the nightly QA units, the telemetry pulse/POI/intel, and agents' tools the guard sends here).
-- Run: psql "$DATABASE_URL" -At -f tools/qa-copy/index-usage.sql   (DATABASE_URL from ~/ssi-restore/qa-copy.env)
SELECT s.relname AS tbl, s.indexrelname AS idx, s.idx_scan, pg_relation_size(s.indexrelid) / 1048576 AS mb,
       i.indisprimary, i.indisunique, (SELECT count(*) FROM pg_constraint k WHERE k.conindid = s.indexrelid) AS backs_constraint
FROM pg_stat_user_indexes s JOIN pg_index i ON i.indexrelid = s.indexrelid
WHERE pg_relation_size(s.indexrelid) > 20 * 1048576
ORDER BY pg_relation_size(s.indexrelid) DESC;
SELECT 'TABLE ' || relname, seq_scan, idx_scan, n_live_tup FROM pg_stat_user_tables
WHERE pg_total_relation_size(relid) > 20 * 1048576 ORDER BY pg_total_relation_size(relid) DESC;
SELECT 'STATS_SINCE', stats_reset FROM pg_stat_database WHERE datname = current_database();
