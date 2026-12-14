-- cs #622: back-fill spa_for_eng's course_export_states row to match the v11.0.0 legacy export pushed 12 Dec
-- from hetzner-1 (step 3 succeeded, but the row could not take 'published' until the CHECK was widened by
-- 20261212_course_export_states_manifest_status_published.sql). Kai's yes 14 Dec 12:23Z (#942·AU).
-- One row, idempotent: only touches the row while it still differs.
-- Run: sudo -u popty -H tools/migrations-20261212-manifest-status-published.sh backfill
UPDATE public.course_export_states
   SET manifest_published = true, manifest_version = '11.0.0', manifest_status = 'published', updated_at = now()
 WHERE course_code = 'spa_for_eng'
   AND (manifest_published IS DISTINCT FROM true OR manifest_version IS DISTINCT FROM '11.0.0'
        OR manifest_status IS DISTINCT FROM 'published');
