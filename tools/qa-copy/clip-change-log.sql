-- What the booth's clip memory (services/voice-engine/clip-facts.cjs, cs #450) rests on, asked of the nightly copy:
-- the trigger that writes the change log, the columns that must refuse NULL, and the index its log read needs.
-- READ-ONLY. DEFINITIONS ONLY: the nightly backup leaves out the rows of content_audit_log, so the copy cannot show
-- what a log read costs or how many clips change in an hour (cs #454, 31 Dec 2026). The time of the real log reads
-- comes from tools/recording/clip-facts-compare.cjs, which stops itself at any read over 3 seconds.
-- Run: set -a; . /home/tomcassidy/ssi-restore/qa-copy.env; set +a
--      psql "$DATABASE_URL" -X -f tools/qa-copy/clip-change-log.sql
SET default_transaction_read_only = on;
\echo == The triggers on course_audio (O = on)
SELECT tgname, tgenabled, pg_get_triggerdef(oid) AS definition FROM pg_trigger
 WHERE tgrelid = 'public.course_audio'::regclass AND NOT tgisinternal ORDER BY tgname;
\echo == The function that writes the change log
SELECT pg_get_functiondef('public.audit_content_change'::regproc);
\echo == Columns the memory holds: each must refuse NULL, or a first fill would not be logged
SELECT attname, attnotnull FROM pg_attribute
 WHERE attrelid = 'public.course_audio'::regclass AND attname IN ('voice_id', 'text', 'origin');
\echo == The change log's indexes: one must be on (table_name, changed_at), with valid = t. A backup carries valid indexes only
SELECT c.relname AS index, i.indisvalid AS valid, pg_get_indexdef(c.oid) AS definition
  FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
 WHERE i.indrelid = 'public.content_audit_log'::regclass ORDER BY 1;
