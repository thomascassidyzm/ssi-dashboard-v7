-- 20261227_estate_audio_dead_stubs_refresh.ROLLBACK.sql
--
-- Restores refresh_estate_audio_dead_stubs() exactly as 20261030_estate_map_precomputed_totals_1_tables.sql created
-- it (body byte for byte), which also brings back its error on every refresh. No table or row is changed.

CREATE OR REPLACE FUNCTION public.refresh_estate_audio_dead_stubs()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE n integer;
BEGIN
  DELETE FROM estate_audio_dead_stubs;
  INSERT INTO estate_audio_dead_stubs (id) SELECT id FROM course_audio WHERE file_size_bytes < 2000;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$function$;
