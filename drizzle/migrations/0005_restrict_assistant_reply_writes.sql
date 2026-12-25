REVOKE ALL ON public.study_assistant_replies FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.study_assistant_replies FROM authenticated;
GRANT SELECT ON public.study_assistant_replies TO authenticated;
GRANT ALL ON public.study_assistant_replies TO service_role;