-- Rollback for 20261212_course_export_states_manifest_status_published.sql (cs #747, finished cs #465).
-- Restores the previous CHECK: manifest_status IN ('alpha','beta','release'), under the constraint's existing name.
-- Rows already 'published' would violate the narrower CHECK; they are moved to 'release' first (the closest prior value).
BEGIN;

UPDATE public.course_export_states SET manifest_status = 'release' WHERE manifest_status = 'published';

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT conname, pg_get_constraintdef(oid) AS d
    FROM pg_constraint
    WHERE contype = 'c' AND conrelid = 'public.course_export_states'::regclass
      AND pg_get_constraintdef(oid) ILIKE '%manifest_status%'
  LOOP
    IF r.d NOT LIKE '%''published''%' THEN
      RAISE NOTICE 'constraint % does not allow published; nothing to undo', r.conname;
      CONTINUE;
    END IF;
    EXECUTE format('ALTER TABLE public.course_export_states DROP CONSTRAINT %I', r.conname);
    EXECUTE format('ALTER TABLE public.course_export_states ADD CONSTRAINT %I CHECK (manifest_status = ANY (ARRAY[''alpha''::text, ''beta''::text, ''release''::text]))', r.conname);
    RAISE NOTICE 'restored %: % -> alpha/beta/release', r.conname, r.d;
  END LOOP;
END $$;

COMMIT;

NOTIFY pgrst, 'reload schema';
