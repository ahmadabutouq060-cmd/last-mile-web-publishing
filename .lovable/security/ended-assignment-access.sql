-- Preserve assignment records and privileged history; withdraw former clinician access.
ALTER POLICY doctor_students_read ON public.doctor_students
USING (
  student_id = (SELECT auth.uid())
  OR (SELECT public.is_super_admin())
  OR (
    doctor_id = (SELECT auth.uid())
    AND ended_at IS NULL
    AND (SELECT public.is_clinician())
  )
);