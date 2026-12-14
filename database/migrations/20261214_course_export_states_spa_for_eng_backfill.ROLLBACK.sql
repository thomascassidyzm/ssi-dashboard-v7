-- cs #622: restores spa_for_eng's row to the values read live before the back-fill, 2026-12-14, via
-- GET :3470/api/production/spa_for_eng/export-state:
--   manifestPublished false, manifestPublishedAt null, manifestVersion null, manifestStatus null,
--   updatedAt 2026-12-10T16:03:58.832+00:00
-- Run: sudo -u popty -H tools/migrations-20261212-manifest-status-published.sh backfill-rollback
UPDATE public.course_export_states
   SET manifest_published = false, manifest_version = NULL, manifest_status = NULL,
       updated_at = '2026-12-10T16:03:58.832+00:00'
 WHERE course_code = 'spa_for_eng';
