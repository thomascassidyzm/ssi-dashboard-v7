-- CARTESIA IS A PROVIDER PREFIX TOO (cs #184·BD, 2026-12-25). NOT APPLIED until its owner says yes.
-- audio_provider_alias() did not know 'cartesia', so audio_configured_voice() turned a configured voice already spelled
-- 'cartesia_<id>' into 'cartesia_cartesia_<id>' and audio_autolink refused every clip in that voice. Same defect and same
-- place to fix it as 20260825_configured_voice_must_not_double_provider_prefix.sql (which covered 'human').
-- Before applying: compare the live body of audio_provider_alias with the ROLLBACK file; they should be identical.
-- Only future inserts are affected: this changes no row. Rollback: the .ROLLBACK.sql beside this file.
BEGIN;
CREATE OR REPLACE FUNCTION public.audio_provider_alias(p_token text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE lower(p_token)
    WHEN 'azure'      THEN 'azure'
    WHEN 'ms'         THEN 'azure'
    WHEN 'microsoft'  THEN 'azure'
    WHEN 'xai'        THEN 'xai'
    WHEN 'elevenlabs' THEN 'elevenlabs'
    WHEN 'eleven'     THEN 'elevenlabs'
    WHEN '11labs'     THEN 'elevenlabs'
    WHEN 'google'     THEN 'google'
    WHEN 'gcp'        THEN 'google'
    WHEN 'narakeet'   THEN 'narakeet'
    WHEN 'cartesia'   THEN 'cartesia'
    WHEN 'human'      THEN 'human'
    ELSE NULL
  END;
$$;
COMMIT;
