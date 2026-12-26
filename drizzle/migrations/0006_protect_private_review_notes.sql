-- Verify in isolated PostgreSQL before applying to shared Lovable Cloud.
REVOKE SELECT (status_reason, status_changed_at) ON public.profiles FROM authenticated;

REVOKE SELECT ON public.clinical_cases FROM authenticated;
REVOKE SELECT (review_comments) ON public.clinical_cases FROM authenticated;
GRANT SELECT (id, title, specialty, difficulty, status, version, ai_generated,
  approved_by, approved_at, created_at, title_ar, summary, summary_ar,
  learning_objectives, patient_public, estimated_minutes, university_id,
  created_by, published_at, updated_at, topic, case_type)
  ON public.clinical_cases TO authenticated;

-- Match the case row policy, adding clinician-only access to the hidden column.
CREATE OR REPLACE FUNCTION public.clinician_case_review_notes(case_uuid uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT c.review_comments FROM public.clinical_cases c
  WHERE c.id = case_uuid AND public.is_clinician()
    AND c.university_id = public.my_university()
$$;
REVOKE ALL ON FUNCTION public.clinician_case_review_notes(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clinician_case_review_notes(uuid) TO authenticated;