-- What the booth's clip memory (services/voice-engine/clip-facts.cjs, cs #450) costs and rests on, asked of the copy.
-- READ-ONLY, and for the NIGHTLY QA COPY only. EXPLAIN ANALYZE runs the same change-log read the memory makes: the
-- last minute (up to four times a minute), the last 20 (every ten minutes), and the time Popty was down (a restart).
-- Windows end at the newest row, not now(), because the copy stops at the restore. Timings are the copy's, not live's.
-- Run: set -a; . /home/tomcassidy/ssi-restore/qa-copy.env; set +a
--      psql "$DATABASE_URL" -X -f tools/qa-copy/clip-change-log.sql
SET default_transaction_read_only = on;
SELECT max(changed_at) AS newest FROM public.content_audit_log WHERE table_name = 'course_audio' \gset
\echo Newest clip change in the copy: :newest
\echo == The triggers on course_audio (O = on)
SELECT tgname, tgenabled, pg_get_triggerdef(oid) AS definition FROM pg_trigger
 WHERE tgrelid = 'public.course_audio'::regclass AND NOT tgisinternal ORDER BY tgname;
\echo == The function that writes the change log
SELECT pg_get_functiondef('public.audit_content_change'::regproc);
\echo == Columns the memory holds: each must refuse NULL, or a first fill would not be logged
SELECT attname, attnotnull FROM pg_attribute
 WHERE attrelid = 'public.course_audio'::regclass AND attname IN ('voice_id', 'text', 'origin');
\echo == Clip changes logged per hour, the last day
SELECT date_trunc('hour', changed_at) AS hour, change_type, count(*) FROM public.content_audit_log
 WHERE table_name = 'course_audio' AND changed_at >= :'newest'::timestamptz - interval '24 hours'
 GROUP BY 1, 2 ORDER BY 1, 2;
\echo == Last minute
EXPLAIN (ANALYZE, BUFFERS) SELECT id, primary_key FROM public.content_audit_log
 WHERE table_name = 'course_audio' AND changed_at >= :'newest'::timestamptz - interval '75 seconds'
 ORDER BY changed_at ASC, id ASC LIMIT 1000 OFFSET 0;
\echo == Last 20 minutes
EXPLAIN (ANALYZE, BUFFERS) SELECT id, primary_key FROM public.content_audit_log
 WHERE table_name = 'course_audio' AND changed_at >= :'newest'::timestamptz - interval '20 minutes'
 ORDER BY changed_at ASC, id ASC LIMIT 1000 OFFSET 0;
\echo == Last 8 hours, the fifth and last page the memory would read
EXPLAIN (ANALYZE, BUFFERS) SELECT id, primary_key FROM public.content_audit_log
 WHERE table_name = 'course_audio' AND changed_at >= :'newest'::timestamptz - interval '8 hours'
 ORDER BY changed_at ASC, id ASC LIMIT 1000 OFFSET 4000;
