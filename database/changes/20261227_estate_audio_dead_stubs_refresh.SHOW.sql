-- The live definition and grants of refresh_estate_audio_dead_stubs(). Catalogue read only: no table is touched.
SELECT pg_get_functiondef(p.oid) AS definition, p.proowner::regrole AS owner, p.proacl AS grants
FROM pg_proc p WHERE p.oid = to_regprocedure('public.refresh_estate_audio_dead_stubs()');
