-- Required existing-route schema. Additive, no existing rows modified.
-- 1. Gamification: configurable XP rules per university
CREATE TABLE IF NOT EXISTS public.xp_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id uuid NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
  event_kind text NOT NULL,
  xp_amount integer NOT NULL CHECK (xp_amount >= 0),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (university_id, event_kind)
);
ALTER TABLE public.xp_rules ENABLE ROW LEVEL SECURITY;

-- 2. Gamification: configurable level thresholds (1..20)
CREATE TABLE IF NOT EXISTS public.level_thresholds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id uuid NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
  level integer NOT NULL CHECK (level BETWEEN 1 AND 20),
  title text NOT NULL,
  title_ar text NOT NULL,
  min_xp integer NOT NULL CHECK (min_xp >= 0),
  UNIQUE (university_id, level)
);
ALTER TABLE public.level_thresholds ENABLE ROW LEVEL SECURITY;

-- 3. Gamification: immutable XP ledger (server/service_role writes only)
CREATE TABLE IF NOT EXISTS public.xp_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id uuid NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_id text NOT NULL UNIQUE,
  event_kind text NOT NULL,
  encounter_id uuid REFERENCES public.encounters(id) ON DELETE SET NULL,
  case_id uuid REFERENCES public.clinical_cases(id) ON DELETE SET NULL,
  xp_amount integer NOT NULL CHECK (xp_amount > 0),
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_xp_transactions_student_created
  ON public.xp_transactions (student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_xp_transactions_university_created
  ON public.xp_transactions (university_id, created_at DESC);
ALTER TABLE public.xp_transactions ENABLE ROW LEVEL SECURITY;

-- 4. Gamification: per-university leaderboard visibility settings
CREATE TABLE IF NOT EXISTS public.university_leaderboard_settings (
  university_id uuid PRIMARY KEY REFERENCES public.universities(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  show_academic_year boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.university_leaderboard_settings ENABLE ROW LEVEL SECURITY;

-- 6. Supervisor help requests (student -> assigned doctor, or university admin fallback)
CREATE TABLE IF NOT EXISTS public.supervisor_help_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id uuid NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  assigned_doctor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  case_id uuid REFERENCES public.clinical_cases(id) ON DELETE SET NULL,
  encounter_id uuid REFERENCES public.encounters(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'In Progress', 'Answered', 'Resolved')),
  question text NOT NULL CHECK (char_length(question) BETWEEN 5 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_help_requests_uni_status
  ON public.supervisor_help_requests (university_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_help_requests_doctor_status
  ON public.supervisor_help_requests (assigned_doctor_id, status);
CREATE INDEX IF NOT EXISTS idx_help_requests_student_created
  ON public.supervisor_help_requests (student_id, created_at DESC);
ALTER TABLE public.supervisor_help_requests ENABLE ROW LEVEL SECURITY;

-- 7. Supervisor help responses (append-only participant history)
CREATE TABLE IF NOT EXISTS public.supervisor_help_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES public.supervisor_help_requests(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  attachment_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_help_responses_request_created
  ON public.supervisor_help_responses (request_id, created_at ASC);
ALTER TABLE public.supervisor_help_responses ENABLE ROW LEVEL SECURITY;

-- 8. Daily clinical challenges (pre-approved educational content)
CREATE TABLE IF NOT EXISTS public.daily_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id uuid NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
  scheduled_date date NOT NULL,
  title text NOT NULL,
  title_ar text NOT NULL DEFAULT '',
  objective text NOT NULL,
  prompt text NOT NULL,
  xp_reward integer NOT NULL DEFAULT 20 CHECK (xp_reward >= 0),
  status text NOT NULL DEFAULT 'Draft'
    CHECK (status IN ('Draft', 'Approved', 'Published', 'Archived')),
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (university_id, scheduled_date)
);
ALTER TABLE public.daily_challenges ENABLE ROW LEVEL SECURITY;

-- 9. Daily challenge attempts (1 reward per student per challenge)
CREATE TABLE IF NOT EXISTS public.daily_challenge_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL REFERENCES public.daily_challenges(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  answer text NOT NULL,
  is_correct boolean,
  xp_awarded integer NOT NULL DEFAULT 0 CHECK (xp_awarded >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (challenge_id, student_id)
);
ALTER TABLE public.daily_challenge_attempts ENABLE ROW LEVEL SECURITY;

-- 10. Material-to-case: uploaded course materials (private Storage only)
CREATE TABLE IF NOT EXISTS public.course_materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id uuid NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  storage_path text NOT NULL,
  original_filename text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  checksum text NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_course_materials_uni_checksum
  ON public.course_materials (university_id, checksum);
ALTER TABLE public.course_materials ENABLE ROW LEVEL SECURITY;

-- 11. Material extraction jobs (deduplicate by material checksum)
CREATE TABLE IF NOT EXISTS public.material_extraction_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id uuid NOT NULL REFERENCES public.course_materials(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'Queued' CHECK (status IN ('Queued', 'Processing', 'Succeeded', 'Failed', 'completed')),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
ALTER TABLE public.material_extraction_jobs ENABLE ROW LEVEL SECURITY;

-- 12. Extracted source passages with page/slide grounding
CREATE TABLE IF NOT EXISTS public.source_passages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id uuid NOT NULL REFERENCES public.course_materials(id) ON DELETE CASCADE,
  page_or_slide text,
  page_number integer NOT NULL DEFAULT 1 CHECK (page_number > 0),
  excerpt text NOT NULL,
  checksum text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.source_passages ENABLE ROW LEVEL SECURITY;

-- 13. Case-to-source passage references (prevents ungrounded drafts)
CREATE TABLE IF NOT EXISTS public.case_source_references (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id uuid NOT NULL REFERENCES public.clinical_cases(id) ON DELETE CASCADE,
  passage_id uuid NOT NULL REFERENCES public.source_passages(id) ON DELETE RESTRICT,
  target_field text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.case_source_references ENABLE ROW LEVEL SECURITY;


CREATE TABLE public.daily_challenge_answer_keys (
  challenge_id uuid PRIMARY KEY REFERENCES public.daily_challenges(id) ON DELETE CASCADE,
  answer_key jsonb NOT NULL,
  explanation text NOT NULL DEFAULT ''
);
ALTER TABLE public.daily_challenge_answer_keys ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.xp_rules FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.xp_rules TO service_role;
GRANT SELECT ON public.xp_rules TO authenticated;
REVOKE ALL ON public.level_thresholds FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.level_thresholds TO service_role;
GRANT SELECT ON public.level_thresholds TO authenticated;
REVOKE ALL ON public.xp_transactions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.xp_transactions TO service_role;
GRANT SELECT ON public.xp_transactions TO authenticated;
REVOKE ALL ON public.university_leaderboard_settings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.university_leaderboard_settings TO service_role;
GRANT SELECT ON public.university_leaderboard_settings TO authenticated;
REVOKE ALL ON public.supervisor_help_requests FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.supervisor_help_requests TO service_role;
GRANT SELECT ON public.supervisor_help_requests TO authenticated;
REVOKE ALL ON public.supervisor_help_responses FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.supervisor_help_responses TO service_role;
GRANT SELECT ON public.supervisor_help_responses TO authenticated;
REVOKE ALL ON public.daily_challenges FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.daily_challenges TO service_role;
GRANT SELECT ON public.daily_challenges TO authenticated;
REVOKE ALL ON public.daily_challenge_attempts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.daily_challenge_attempts TO service_role;
GRANT SELECT ON public.daily_challenge_attempts TO authenticated;
REVOKE ALL ON public.course_materials FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.course_materials TO service_role;
GRANT SELECT ON public.course_materials TO authenticated;
REVOKE ALL ON public.material_extraction_jobs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.material_extraction_jobs TO service_role;
GRANT SELECT ON public.material_extraction_jobs TO authenticated;
REVOKE ALL ON public.source_passages FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.source_passages TO service_role;
GRANT SELECT ON public.source_passages TO authenticated;
REVOKE ALL ON public.case_source_references FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.case_source_references TO service_role;
GRANT SELECT ON public.case_source_references TO authenticated;
REVOKE ALL ON public.daily_challenge_answer_keys FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.daily_challenge_answer_keys TO service_role;
CREATE POLICY xp_rules_read ON public.xp_rules FOR SELECT TO authenticated USING (university_id = (select public.my_university()));
CREATE POLICY level_thresholds_read ON public.level_thresholds FOR SELECT TO authenticated USING (university_id = (select public.my_university()));
CREATE POLICY university_leaderboard_settings_read ON public.university_leaderboard_settings FOR SELECT TO authenticated USING (university_id = (select public.my_university()));
CREATE POLICY xp_transactions_read ON public.xp_transactions FOR SELECT TO authenticated
 USING (university_id = (select public.my_university()) AND (student_id = (select auth.uid()) OR student_id IN (select public.visible_student_ids())));
CREATE POLICY help_requests_read ON public.supervisor_help_requests FOR SELECT TO authenticated
 USING (university_id = (select public.my_university()) AND (student_id = (select auth.uid())
 OR ((select public.is_clinician()) AND assigned_doctor_id = (select auth.uid()) AND student_id IN (select public.visible_student_ids()))
 OR (select public.has_role((select auth.uid()), 'admin')) OR (select public.is_super_admin())));
CREATE POLICY help_responses_read ON public.supervisor_help_responses FOR SELECT TO authenticated
 USING (request_id IN (select id FROM public.supervisor_help_requests));
CREATE POLICY daily_challenges_read ON public.daily_challenges FOR SELECT TO authenticated
 USING (university_id = (select public.my_university()) AND ((select public.is_clinician()) OR (status='Published' AND approved_by IS NOT NULL AND approved_at IS NOT NULL AND scheduled_date <= CURRENT_DATE)));
CREATE POLICY challenge_attempts_read ON public.daily_challenge_attempts FOR SELECT TO authenticated
 USING (challenge_id IN (select id FROM public.daily_challenges) AND (student_id=(select auth.uid()) OR student_id IN (select public.visible_student_ids())));
CREATE POLICY course_materials_read ON public.course_materials FOR SELECT TO authenticated
 USING (university_id = (select public.my_university()) AND (select public.is_clinician()));
CREATE POLICY extraction_jobs_read ON public.material_extraction_jobs FOR SELECT TO authenticated
 USING (material_id IN (select id FROM public.course_materials));
CREATE POLICY source_passages_read ON public.source_passages FOR SELECT TO authenticated
 USING (material_id IN (select id FROM public.course_materials));
CREATE POLICY case_source_references_read ON public.case_source_references FOR SELECT TO authenticated
 USING ((select public.is_clinician()) AND case_id IN (select id FROM public.clinical_cases)
 AND passage_id IN (select id FROM public.source_passages));
CREATE VIEW public.daily_challenges_public_v WITH (security_invoker=true) AS
 SELECT id,university_id,scheduled_date,title,title_ar,objective,prompt,xp_reward,status
 FROM public.daily_challenges WHERE status='Published' AND approved_by IS NOT NULL AND approved_at IS NOT NULL AND scheduled_date <= CURRENT_DATE;
GRANT SELECT ON public.daily_challenges_public_v TO authenticated,service_role;

-- This narrow aggregate is the only student-visible cross-student XP surface.
-- No email, user ID, transcripts, clinical keys or private notes are returned.
CREATE FUNCTION public.read_university_leaderboard()
 RETURNS TABLE(university_id uuid,display_alias text,academic_year text,total_xp bigint,unique_cases_completed bigint,rank_position bigint)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT t.university_id,p.display_name,CASE WHEN s.show_academic_year THEN p.academic_year ELSE NULL END,
 SUM(t.xp_amount)::bigint,COUNT(DISTINCT t.case_id),RANK() OVER (ORDER BY SUM(t.xp_amount) DESC)
 FROM public.xp_transactions t JOIN public.profiles p ON p.id=t.student_id AND p.status='active' AND p.university_id=t.university_id
 JOIN public.university_leaderboard_settings s ON s.university_id=t.university_id AND s.enabled
 WHERE t.university_id=(select public.my_university())
 GROUP BY t.university_id,p.id,p.display_name,p.academic_year,s.show_academic_year
 $$;
REVOKE ALL ON FUNCTION public.read_university_leaderboard() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.read_university_leaderboard() TO authenticated,service_role;
CREATE VIEW public.university_leaderboard_v WITH (security_invoker=true) AS SELECT * FROM public.read_university_leaderboard();
GRANT SELECT ON public.university_leaderboard_v TO authenticated,service_role;
CREATE INDEX xp_rules_updated_by_idx ON public.xp_rules(updated_by);
CREATE INDEX xp_transactions_encounter_id_idx ON public.xp_transactions(encounter_id);
CREATE INDEX xp_transactions_case_id_idx ON public.xp_transactions(case_id);
CREATE INDEX university_leaderboard_settings_updated_by_idx ON public.university_leaderboard_settings(updated_by);
CREATE INDEX supervisor_help_requests_case_id_idx ON public.supervisor_help_requests(case_id);
CREATE INDEX supervisor_help_requests_encounter_id_idx ON public.supervisor_help_requests(encounter_id);
CREATE INDEX supervisor_help_responses_author_id_idx ON public.supervisor_help_responses(author_id);
CREATE INDEX daily_challenges_approved_by_idx ON public.daily_challenges(approved_by);
CREATE INDEX daily_challenge_attempts_student_id_idx ON public.daily_challenge_attempts(student_id);
CREATE INDEX course_materials_uploaded_by_idx ON public.course_materials(uploaded_by);
CREATE INDEX material_extraction_jobs_material_id_idx ON public.material_extraction_jobs(material_id);
CREATE INDEX source_passages_material_id_idx ON public.source_passages(material_id);
CREATE INDEX case_source_references_case_id_idx ON public.case_source_references(case_id);
CREATE INDEX case_source_references_passage_id_idx ON public.case_source_references(passage_id);
CREATE UNIQUE INDEX course_materials_university_checksum_unique ON public.course_materials(university_id,checksum);
