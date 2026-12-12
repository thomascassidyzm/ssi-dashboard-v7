-- Allow manifest_status = 'published' on public.course_export_states (cs #747).
-- Popty's publish step (services/production-api.cjs) upserts manifest_status 'published'; the CHECK allowed only
-- alpha/beta/release. Idempotent: finds the CHECK by its definition, widens it in place keeping its name and values.
DO $$
DECLARE
  r record; def text; newdef text; found boolean := false;
BEGIN
  FOR r IN
    SELECT conname, pg_get_constraintdef(oid) AS d
    FROM pg_constraint
    WHERE contype = 'c' AND conrelid = 'public.course_export_states'::regclass
      AND pg_get_constraintdef(oid) ILIKE '%manifest_status%'
  LOOP
    found := true;
    def := r.d;
    IF def LIKE '%''published''%' THEN
      RAISE NOTICE 'constraint % already allows published; nothing to do', r.conname;
      CONTINUE;
    END IF;
    IF def ~ 'manifest_status\)?(::text)? = ANY \(\(?ARRAY\[' THEN
      -- ... = ANY ((ARRAY['a'::text, 'b'::text])::text[])  -> add element before the closing bracket
      newdef := regexp_replace(def, '\]', ', ''published''::text]');
    ELSIF def ~ 'manifest_status\)?(::text)? IN \(' THEN
      newdef := regexp_replace(def, '\)\)?$', ', ''published'')' || CASE WHEN def ~ '\)\)$' THEN ')' ELSE '' END);
    ELSE
      RAISE EXCEPTION 'unrecognised manifest_status constraint shape on %: %', r.conname, def;
    END IF;
    IF newdef IS NULL OR newdef NOT LIKE '%''published''%' THEN
      RAISE EXCEPTION 'could not widen constraint %: %', r.conname, def;
    END IF;
    EXECUTE format('ALTER TABLE public.course_export_states DROP CONSTRAINT %I', r.conname);
    EXECUTE format('ALTER TABLE public.course_export_states ADD CONSTRAINT %I %s', r.conname, newdef);
    RAISE NOTICE 'widened %: % -> %', r.conname, def, newdef;
  END LOOP;
  IF NOT found THEN
    RAISE NOTICE 'no manifest_status CHECK on course_export_states; nothing to do';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

-- ROLLBACK: see 20261212_course_export_states_manifest_status_published.ROLLBACK.sql

-- BACK-FILL (do NOT run with the migration; run by hand after it, once): spa_for_eng v11.0.0 published 12 Dec from hetzner-1.
-- UPDATE public.course_export_states
--    SET manifest_published = true, manifest_version = '11.0.0', manifest_status = 'published'
--  WHERE course_code = 'spa_for_eng';
