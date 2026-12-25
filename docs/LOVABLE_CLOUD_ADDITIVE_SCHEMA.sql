-- =============================================================================
-- DENTBRIDGE — Additive Lovable Cloud Schema Proposal (NOT AN APPLIED MIGRATION)
-- =============================================================================
-- Per AGENTS.md, do NOT place this file in supabase/migrations/ or drizzle/.
-- Apply ONLY through Lovable Cloud (staging first, then verify with U1/U2).
-- Preserves all 28 existing tables, IDs, relationships, and user records.
-- =============================================================================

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

-- 5. Privacy-safe leaderboard view (returns rows only when enabled for caller's university)
CREATE OR REPLACE VIEW public.university_leaderboard_v AS
SELECT
  t.university_id,
  p.display_name AS display_alias,
  CASE WHEN s.show_academic_year THEN p.academic_year ELSE NULL END AS academic_year,
  SUM(t.xp_amount)::integer AS total_xp,
  COUNT(DISTINCT t.case_id)::integer AS unique_cases_completed,
  RANK() OVER (PARTITION BY t.university_id ORDER BY SUM(t.xp_amount) DESC) AS rank_position
FROM public.xp_transactions t
JOIN public.profiles p ON p.id = t.student_id
JOIN public.university_leaderboard_settings s
  ON s.university_id = t.university_id AND s.enabled = true
WHERE t.university_id = public.my_university()
GROUP BY t.university_id, p.id, p.display_name, p.academic_year, s.show_academic_year;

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
  answer_key jsonb NOT NULL,
  explanation text NOT NULL,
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
  status text NOT NULL CHECK (status IN ('Queued', 'Processing', 'Succeeded', 'Failed')),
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

-- =============================================================================
-- Row Level Security Policies (University-Isolated)
-- =============================================================================

CREATE POLICY xp_rules_select ON public.xp_rules
  FOR SELECT TO authenticated
  USING (university_id = public.my_university() OR public.is_super_admin());
CREATE POLICY xp_rules_write ON public.xp_rules
  FOR ALL TO authenticated
  USING ((university_id = public.my_university() AND public.has_role(auth.uid(), 'admin')) OR public.is_super_admin())
  WITH CHECK ((university_id = public.my_university() AND public.has_role(auth.uid(), 'admin')) OR public.is_super_admin());

CREATE POLICY level_thresholds_select ON public.level_thresholds
  FOR SELECT TO authenticated
  USING (university_id = public.my_university() OR public.is_super_admin());
CREATE POLICY level_thresholds_write ON public.level_thresholds
  FOR ALL TO authenticated
  USING ((university_id = public.my_university() AND public.has_role(auth.uid(), 'admin')) OR public.is_super_admin())
  WITH CHECK ((university_id = public.my_university() AND public.has_role(auth.uid(), 'admin')) OR public.is_super_admin());

-- Immutable XP ledger: students read own, doctors read assigned, admins read university; NO client writes.
CREATE POLICY xp_transactions_select ON public.xp_transactions
  FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR student_id IN (SELECT public.visible_student_ids())
    OR (university_id = public.my_university() AND public.has_role(auth.uid(), 'admin'))
    OR public.is_super_admin()
  );

CREATE POLICY leaderboard_settings_select ON public.university_leaderboard_settings
  FOR SELECT TO authenticated
  USING (university_id = public.my_university() OR public.is_super_admin());
CREATE POLICY leaderboard_settings_update ON public.university_leaderboard_settings
  FOR UPDATE TO authenticated
  USING ((university_id = public.my_university() AND public.has_role(auth.uid(), 'admin')) OR public.is_super_admin())
  WITH CHECK ((university_id = public.my_university() AND public.has_role(auth.uid(), 'admin')) OR public.is_super_admin());

CREATE POLICY help_requests_select ON public.supervisor_help_requests
  FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR (assigned_doctor_id = auth.uid() AND university_id = public.my_university())
    OR (university_id = public.my_university() AND public.has_role(auth.uid(), 'admin'))
    OR public.is_super_admin()
  );
CREATE POLICY help_requests_insert ON public.supervisor_help_requests
  FOR INSERT TO authenticated
  WITH CHECK (student_id = auth.uid() AND university_id = public.my_university());
CREATE POLICY help_requests_update ON public.supervisor_help_requests
  FOR UPDATE TO authenticated
  USING (
    (assigned_doctor_id = auth.uid() AND university_id = public.my_university())
    OR (university_id = public.my_university() AND public.has_role(auth.uid(), 'admin'))
    OR public.is_super_admin()
  );

CREATE POLICY help_responses_select ON public.supervisor_help_responses
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.supervisor_help_requests r
      WHERE r.id = request_id AND (
        r.student_id = auth.uid()
        OR (r.assigned_doctor_id = auth.uid() AND r.university_id = public.my_university())
        OR (r.university_id = public.my_university() AND public.has_role(auth.uid(), 'admin'))
        OR public.is_super_admin()
      )
    )
  );
CREATE POLICY help_responses_insert ON public.supervisor_help_responses
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid() AND EXISTS (
      SELECT 1 FROM public.supervisor_help_requests r
      WHERE r.id = request_id AND (
        r.student_id = auth.uid()
        OR (r.assigned_doctor_id = auth.uid() AND r.university_id = public.my_university())
        OR (r.university_id = public.my_university() AND public.has_role(auth.uid(), 'admin'))
        OR public.is_super_admin()
      )
    )
  );

-- Clinicians/admins manage course materials; students cannot read private uploads.
CREATE POLICY course_materials_staff_all ON public.course_materials
  FOR ALL TO authenticated
  USING ((university_id = public.my_university() AND public.is_clinician()) OR public.is_super_admin())
  WITH CHECK ((university_id = public.my_university() AND public.is_clinician()) OR public.is_super_admin());

CREATE POLICY extraction_jobs_staff_select ON public.material_extraction_jobs
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.course_materials m
      WHERE m.id = material_id
        AND ((m.university_id = public.my_university() AND public.is_clinician()) OR public.is_super_admin())
    )
  );

CREATE POLICY source_passages_staff_select ON public.source_passages
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.course_materials m
      WHERE m.id = material_id
        AND ((m.university_id = public.my_university() AND public.is_clinician()) OR public.is_super_admin())
    )
  );

CREATE POLICY case_source_refs_staff_select ON public.case_source_references
  FOR SELECT TO authenticated
  USING (
    (public.is_clinician() AND EXISTS (
      SELECT 1 FROM public.source_passages p
      JOIN public.course_materials m ON m.id = p.material_id
      WHERE p.id = passage_id AND m.university_id = public.my_university()
    ))
    OR public.is_super_admin()
  );

CREATE POLICY daily_challenge_attempts_select ON public.daily_challenge_attempts
  FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR student_id IN (SELECT public.visible_student_ids())
    OR public.is_super_admin()
  );
