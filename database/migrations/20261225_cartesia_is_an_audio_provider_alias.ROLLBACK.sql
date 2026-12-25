-- Restores audio_provider_alias() as it stood in the schema snapshot read on 2026-12-25.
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
    WHEN 'human'      THEN 'human'
    ELSE NULL
  END;
$$;
COMMIT;
