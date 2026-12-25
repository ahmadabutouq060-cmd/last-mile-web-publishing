ALTER POLICY profiles_edit ON public.profiles USING (id=(select auth.uid()) AND status='active') WITH CHECK (id=(select auth.uid()) AND status='active');
REVOKE SELECT ON public.profiles FROM authenticated;
REVOKE SELECT (interests,learning_preferences,preferred_language,large_text,reduced_motion,email_notifications) ON public.profiles FROM authenticated;
GRANT SELECT (id,display_name,avatar_url,university,academic_year,specialties,university_id,email,status,status_reason,status_changed_at,created_at,last_login_at) ON public.profiles TO authenticated;
CREATE OR REPLACE FUNCTION public.my_group_ids() RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT m.group_id FROM public.clinical_group_members m JOIN public.profiles p ON p.id=m.user_id JOIN public.clinical_groups g ON g.id=m.group_id WHERE m.user_id=(select auth.uid()) AND p.status='active' AND g.archived_at IS NULL $$;
ALTER POLICY clinical_group_members_read ON public.clinical_group_members USING ((select public.is_super_admin()) OR (group_id IN (select public.my_group_ids()) AND (user_id=(select auth.uid()) OR (select public.is_clinician()))));
ALTER POLICY assignments_read ON public.assignments USING ((select public.is_super_admin()) OR ((select public.is_clinician()) AND doctor_id=(select auth.uid())) OR (archived_at IS NULL AND (student_id=(select auth.uid()) OR group_id IN (select public.my_group_ids())) AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.status='active')));
CREATE OR REPLACE FUNCTION public.visible_student_ids() RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT p.id FROM public.profiles p WHERE public.is_super_admin()
 UNION SELECT p.id FROM public.profiles p WHERE public.has_role(auth.uid(),'admin') AND p.university_id=public.my_university()
 UNION SELECT p.id FROM public.profiles p WHERE public.is_clinician() AND p.university_id=public.my_university() AND EXISTS(SELECT 1 FROM public.doctor_settings s WHERE s.doctor_id=auth.uid() AND s.can_view_all_students)
 UNION SELECT ds.student_id FROM public.doctor_students ds WHERE ds.doctor_id=auth.uid() AND ds.ended_at IS NULL AND public.is_clinician()
 UNION SELECT m.user_id FROM public.clinical_group_members m JOIN public.clinical_groups c ON c.id=m.group_id AND c.archived_at IS NULL WHERE m.member_role='student' AND public.is_clinician() AND m.group_id IN (SELECT g.group_id FROM public.clinical_group_members g WHERE g.user_id=auth.uid() AND g.member_role='doctor') $$;
ALTER POLICY student_feedback_read ON public.student_feedback USING ((select public.is_super_admin()) OR student_id=(select auth.uid()) OR ((select public.is_clinician()) AND doctor_id=(select auth.uid()) AND student_id IN (select public.visible_student_ids())));
DROP POLICY IF EXISTS case_media_clinician_update ON storage.objects;
DROP POLICY IF EXISTS case_media_clinician_delete ON storage.objects;
DROP POLICY IF EXISTS case_media_delete ON storage.objects;
CREATE FUNCTION public.invitation_issuer_authorized(issuer uuid,invited_role public.app_role,target_university uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.profiles p JOIN public.user_roles r ON r.user_id=p.id WHERE p.id=$1 AND p.status='active' AND (r.role='super_admin' OR (r.role='admin' AND $2='doctor' AND p.university_id=$3))) $$;
REVOKE ALL ON FUNCTION public.invitation_issuer_authorized(uuid,public.app_role,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.invitation_issuer_authorized(uuid,public.app_role,uuid) TO service_role;
CREATE FUNCTION public.valid_role_invitations(address text) RETURNS SETOF public.role_invitations LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT i.* FROM public.role_invitations i WHERE i.email=lower(trim(address)) AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>now() AND public.invitation_issuer_authorized(i.invited_by,i.role,i.university_id) ORDER BY i.created_at,i.id LIMIT 100 $$;
REVOKE ALL ON FUNCTION public.valid_role_invitations(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.valid_role_invitations(text) TO service_role;
CREATE FUNCTION public.accept_role_invitation(invitation_id uuid,recipient_id uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE i public.role_invitations; recipient public.profiles; added uuid; removed uuid;
BEGIN
 SELECT * INTO i FROM public.role_invitations WHERE id=invitation_id FOR UPDATE;
 IF NOT FOUND OR i.accepted_at IS NOT NULL OR i.revoked_at IS NOT NULL OR i.expires_at<=now() THEN RETURN false; END IF;
 PERFORM 1 FROM public.profiles WHERE id=i.invited_by FOR UPDATE;
 PERFORM 1 FROM public.user_roles WHERE user_id=i.invited_by FOR UPDATE;
 IF NOT public.invitation_issuer_authorized(i.invited_by,i.role,i.university_id) THEN RETURN false; END IF;
 SELECT * INTO recipient FROM public.profiles WHERE id=recipient_id FOR UPDATE;
 IF NOT FOUND OR recipient.status<>'active' OR (recipient.university_id IS NOT NULL AND i.university_id IS NOT NULL AND recipient.university_id<>i.university_id) THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=recipient_id AND lower(trim(u.email))=i.email AND u.email_confirmed_at IS NOT NULL) THEN RETURN false; END IF;
 INSERT INTO public.user_roles(user_id,role) VALUES(recipient_id,i.role) ON CONFLICT(user_id,role) DO NOTHING RETURNING id INTO added;
 IF added IS NOT NULL THEN INSERT INTO public.role_history(user_id,role,change,actor_id,source,reason) VALUES(recipient_id,i.role,'granted',i.invited_by,'invitation',coalesce(nullif(i.note,''),'Accepted invitation')); END IF;
 IF i.role<>'student' THEN
 DELETE FROM public.user_roles WHERE user_id=recipient_id AND role='student' RETURNING id INTO removed;
 IF removed IS NOT NULL THEN INSERT INTO public.role_history(user_id,role,change,actor_id,source,reason) VALUES(recipient_id,'student','revoked',i.invited_by,'invitation','Replaced by '||i.role::text); END IF;
 END IF;
 IF i.role='doctor' THEN INSERT INTO public.doctor_settings(doctor_id) VALUES(recipient_id) ON CONFLICT(doctor_id) DO NOTHING; END IF;
 UPDATE public.profiles SET university_id=coalesce(university_id,i.university_id) WHERE id=recipient_id;
 UPDATE public.role_invitations SET accepted_by=recipient_id,accepted_at=now() WHERE id=i.id;
 INSERT INTO public.audit_logs(actor_id,action,target_type,target_id,target_label,notes,details) VALUES(recipient_id,'invitation.accepted','user',recipient_id::text,i.email,'Role: '||i.role::text,jsonb_build_object('invitation',i.id,'invited_by',i.invited_by));
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.accept_role_invitation(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.accept_role_invitation(uuid,uuid) TO service_role;
CREATE TABLE public.study_assistant_replies(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL,content text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX study_assistant_replies_owner_idx ON public.study_assistant_replies(user_id,created_at DESC);
GRANT SELECT ON public.study_assistant_replies TO authenticated;
GRANT ALL ON public.study_assistant_replies TO service_role;
ALTER TABLE public.study_assistant_replies ENABLE ROW LEVEL SECURITY;
CREATE POLICY study_assistant_replies_read ON public.study_assistant_replies FOR SELECT TO authenticated USING (user_id=(select auth.uid()) AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=(select auth.uid()) AND p.status='active'));