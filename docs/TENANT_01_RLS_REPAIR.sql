-- =============================================================================
-- DENTBRIDGE — TENANT-01 RLS Repair Proposal (NOT AN APPLIED MIGRATION)
-- =============================================================================
-- Per AGENTS.md, apply ONLY through Lovable Cloud (staging first, then verify).
-- Root cause: public.my_group_ids() and public.visible_student_ids() omitted
-- current university equality on direct (doctor_students) and group
-- (clinical_group_members / clinical_groups) relationship branches.
-- Moving a student between universities while preserving old rows allowed a
-- former university's doctor to read that student's profile directly via RLS.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.my_group_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.group_id
  FROM public.clinical_group_members m
  JOIN public.profiles p ON p.id = m.user_id
  JOIN public.clinical_groups g ON g.id = m.group_id
  WHERE m.user_id = (SELECT auth.uid())
    AND p.status = 'active'
    AND g.archived_at IS NULL
    AND g.university_id = p.university_id
$$;

REVOKE ALL ON FUNCTION public.my_group_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_group_ids() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.visible_student_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  -- Platform super admins
  SELECT p.id
  FROM public.profiles p
  WHERE public.is_super_admin()

  UNION

  -- Same-university admins
  SELECT p.id
  FROM public.profiles p
  WHERE public.has_role(auth.uid(), 'admin')
    AND p.university_id = public.my_university()

  UNION

  -- Clinicians granted university-wide student visibility
  SELECT p.id
  FROM public.profiles p
  WHERE public.is_clinician()
    AND p.university_id = public.my_university()
    AND EXISTS (
      SELECT 1
      FROM public.doctor_settings s
      WHERE s.doctor_id = auth.uid()
        AND s.can_view_all_students
    )

  UNION

  -- Direct doctor_students link: enforce CURRENT university equality
  SELECT ds.student_id
  FROM public.doctor_students ds
  JOIN public.profiles sp ON sp.id = ds.student_id
  WHERE ds.doctor_id = auth.uid()
    AND ds.ended_at IS NULL
    AND public.is_clinician()
    AND sp.status = 'active'
    AND sp.university_id = public.my_university()

  UNION

  -- Group link: enforce CURRENT university equality for both student and group
  SELECT m.user_id
  FROM public.clinical_group_members m
  JOIN public.clinical_groups c
    ON c.id = m.group_id
   AND c.archived_at IS NULL
   AND c.university_id = public.my_university()
  JOIN public.profiles sp
    ON sp.id = m.user_id
   AND sp.status = 'active'
   AND sp.university_id = public.my_university()
  WHERE m.member_role = 'student'
    AND public.is_clinician()
    AND m.group_id IN (
      SELECT g.group_id
      FROM public.clinical_group_members g
      JOIN public.clinical_groups cg ON cg.id = g.group_id
      WHERE g.user_id = auth.uid()
        AND g.member_role = 'doctor'
        AND cg.archived_at IS NULL
        AND cg.university_id = public.my_university()
    )
$$;

REVOKE ALL ON FUNCTION public.visible_student_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.visible_student_ids() TO authenticated, service_role;
