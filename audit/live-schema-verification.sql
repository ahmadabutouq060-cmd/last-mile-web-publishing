-- Read-only queries used in the authenticated Lovable Cloud SQL editor.
-- No schema, policy, role or application-record writes.
SELECT name, to_regclass('public.' || name) IS NOT NULL AS exists_in_public
FROM unnest(ARRAY['xp_rules','level_thresholds','xp_transactions','university_leaderboard_settings','university_leaderboard_v','supervisor_help_requests','supervisor_help_responses','daily_challenges','daily_challenge_attempts','course_materials','material_extraction_jobs','source_passages','case_source_references']) AS name;

SELECT p.proname AS name, pg_get_functiondef(p.oid) AS definition
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN ('visible_student_ids','my_group_ids');

SELECT c.relname AS name, c.relrowsecurity AS rls_enabled,
(SELECT count(*) FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=c.relname) AS policy_count,
(SELECT string_agg(a.column_name || ':' || a.data_type, ', ' ORDER BY a.ordinal_position) FROM information_schema.columns a WHERE a.table_schema='public' AND a.table_name=c.relname) AS columns,
(SELECT string_agg(pg_get_constraintdef(k.oid), '; ' ORDER BY k.conname) FROM pg_constraint k WHERE k.conrelid=c.oid) AS constraints,
(SELECT count(*) FROM pg_index i WHERE i.indrelid=c.oid) AS indexes
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' ORDER BY c.relname;

SELECT schemaname,tablename,policyname,qual,with_check FROM pg_policies
WHERE (schemaname='public' AND tablename IN ('clinical_cases','clinical_keys','profiles','encounters','assignments')) OR (schemaname='storage' AND (coalesce(qual,'') LIKE '%case-media%' OR coalesce(with_check,'') LIKE '%case-media%'));
SELECT id,public FROM storage.buckets;
