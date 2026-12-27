-- 20261227_estate_audio_dead_stubs_refresh.sql  (cs #876, NOT APPLIED until Kai's yes)
--
-- refresh_estate_audio_dead_stubs() (20261030_estate_map_precomputed_totals_1_tables.sql) emptied its list with
-- a DELETE that has no WHERE. Popty calls it through Supabase's API, whose logins refuse any such DELETE ("DELETE
-- requires a WHERE clause"), so every 30-minute refresh ended in that error and the list stayed as it was.
--
-- Now it removes only ids that are no longer dead clips and adds only the new ones. The safety setting is untouched,
-- and an unchanged list writes nothing. A call is one transaction, so a reader sees the old list, then the new one.
-- Writes ONLY public.estate_audio_dead_stubs; course_audio is read (partial index idx_course_audio_dead_stubs).
-- CREATE OR REPLACE keeps the owner and the grants. The next refresh in Popty uses it; no restart is needed.
-- Apply with tools/migrations-20261227-estate-dead-stubs.sh. Rollback: the .ROLLBACK.sql beside this file.

CREATE OR REPLACE FUNCTION public.refresh_estate_audio_dead_stubs()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE n integer;
BEGIN
  DELETE FROM estate_audio_dead_stubs d
    WHERE NOT EXISTS (SELECT 1 FROM course_audio a WHERE a.id = d.id AND a.file_size_bytes < 2000);
  INSERT INTO estate_audio_dead_stubs (id) SELECT id FROM course_audio WHERE file_size_bytes < 2000
    ON CONFLICT (id) DO NOTHING;
  SELECT count(*) INTO n FROM estate_audio_dead_stubs;
  RETURN n;
END;
$function$;
