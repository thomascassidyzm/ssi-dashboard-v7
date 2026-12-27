-- Rehearsal on the nightly copy: everything happens in one transaction that is rolled back, so the copy is unchanged.
-- Run through tools/migrations-20261227-estate-dead-stubs.sh rehearse, which refuses any database but the copy.
\set ON_ERROR_STOP 1
\timing on
BEGIN READ WRITE;
SELECT count(*) AS list_before FROM public.estate_audio_dead_stubs;
SELECT count(*) AS dead_clips_in_course_audio FROM public.course_audio WHERE file_size_bytes < 2000;
\ir 20261227_estate_audio_dead_stubs_refresh.sql
SELECT public.refresh_estate_audio_dead_stubs() AS first_refresh;
SELECT public.refresh_estate_audio_dead_stubs() AS second_refresh;
SELECT count(*) AS list_after FROM public.estate_audio_dead_stubs;
SELECT count(*) AS differences FROM (
  (SELECT id FROM public.estate_audio_dead_stubs EXCEPT SELECT id FROM public.course_audio WHERE file_size_bytes < 2000)
  UNION ALL
  (SELECT id FROM public.course_audio WHERE file_size_bytes < 2000 EXCEPT SELECT id FROM public.estate_audio_dead_stubs)
) x;
ROLLBACK;
