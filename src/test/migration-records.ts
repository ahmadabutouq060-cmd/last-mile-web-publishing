// Made-up records for migration-history.test.ts. Nothing here comes from a real database.
//
// Each block is inserted straight after the migration it is keyed by, so every later
// migration has to cope with existing rows. Tables generally get at least two rows that
// repeat values where the schema allows it and differ in which optional fields are empty,
// so that new required columns and uniqueness rules have something to collide with.
//
// When a new migration creates a table, add a block for it keyed by that migration.
//
// The test also fails when a migration removes rows or changes stored values. If that is
// what the migration is meant to do, declare it in intendedChanges at the end of this file.

const uni = "22222222-2222-4222-8222-222222222222"; // created by the first migration
const seededCase = "11111111-1111-4111-8111-111111111111"; // created by the first migration

const id = (kind: string, n: number) => `aaaaaaaa-${kind}-4000-8000-00000000000${n}`;
const uni2 = id("0001", 1);
const student = id("0002", 1);
const student2 = id("0002", 2);
const doctor = id("0002", 3);
const admin = id("0002", 4);
const newCase = id("0003", 1);
const encounter = id("0004", 1);
const encounter2 = id("0004", 2);
const assessment = id("0005", 1);
const assessment2 = id("0005", 2);
const group = id("0006", 1);
const group2 = id("0006", 2);
const handover = id("0007", 1);
const handover2 = id("0007", 2);
const material = id("0008", 1);
const material2 = id("0008", 2);
const passage = id("0009", 1);
const passage2 = id("0009", 2);
const challenge = id("000a", 1);
const challenge2 = id("000a", 2);
const helpRequest = id("000b", 1);
const helpRequest2 = id("000b", 2);

export const recordsAfter: Record<string, string> = {
  "0000_restore_dentbridge_source": `
    INSERT INTO public.universities(id,name) VALUES ('${uni2}','Applied Science Private University');

    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${student}','student@example.test',now()),
      ('${student2}','student2@example.test',NULL),
      ('${doctor}','doctor@example.test',now()),
      ('${admin}','admin@example.test',now());
    INSERT INTO public.profiles(id,display_name,email,university_id,academic_year,last_login_at) VALUES
      ('${student}','Sam Example','student@example.test','${uni}','4',now()),
      ('${doctor}','Sam Example','doctor@example.test','${uni}','',now()),
      ('${admin}','Admin Example','admin@example.test','${uni}','',NULL);
    INSERT INTO public.profiles(id) VALUES ('${student2}');

    INSERT INTO public.user_roles(user_id,role) VALUES
      ('${student}','student'), ('${student2}','student'), ('${doctor}','doctor'),
      ('${admin}','admin'), ('${admin}','doctor');
    INSERT INTO public.role_history(user_id,role,change,actor_id,source,reason) VALUES
      ('${doctor}','doctor','granted','${admin}','invitation','Made-up grant'),
      ('${doctor}','doctor','granted',NULL,'','');
    INSERT INTO public.role_invitations(email,role,university_id,invited_by,accepted_by,accepted_at) VALUES
      ('doctor@example.test','doctor','${uni}','${admin}','${doctor}',now());
    INSERT INTO public.role_invitations(email,role) VALUES ('doctor@example.test','doctor');
    INSERT INTO public.audit_logs(actor_id,action,target_type,target_id) VALUES
      ('${admin}','invitation.sent','user','${doctor}'),
      ('${admin}','invitation.sent','user','${doctor}');

    INSERT INTO public.clinical_cases(id,title) VALUES ('${newCase}','When a toothache lingers');
    INSERT INTO public.patient_facts(case_id,identity,personality,facts) VALUES ('${newCase}','{}','','[]');
    INSERT INTO public.clinical_keys(case_id,diagnosis,differentials,reasoning,expected_findings,treatment_plan,objectives,rubric)
      VALUES ('${newCase}','','[]','','','','[]','[]');
    INSERT INTO public.examinations(case_id,id,name,result) VALUES ('${newCase}','cold','Cold test','');
    INSERT INTO public.case_approvals(case_id,version,doctor_id,decision) VALUES
      ('${seededCase}',1,'${doctor}','Approved'),
      ('${seededCase}',1,'${doctor}','Approved');

    INSERT INTO public.encounters(id,user_id,case_id,case_version,title,status,university_id,interview_ended_at,completed_at,time_limit_minutes)
      VALUES ('${encounter}','${student}','${seededCase}',1,'Attempt','Completed','${uni}',now(),now(),20);
    INSERT INTO public.encounters(id,user_id,case_id,case_version,title,attempt_number)
      VALUES ('${encounter2}','${student}','${seededCase}',1,'Attempt',2);
    INSERT INTO public.encounter_messages(encounter_id,role,content) VALUES
      ('${encounter}','user','Where does it hurt?'), ('${encounter}','user','Where does it hurt?');
    INSERT INTO public.encounter_actions(encounter_id,kind,description) VALUES
      ('${encounter}','examination','Cold test'), ('${encounter}','examination','Cold test');
    INSERT INTO public.encounter_submissions(encounter_id,submitted_at) VALUES
      ('${encounter}',now()), ('${encounter2}',NULL);

    INSERT INTO public.assessment_results(id,encounter_id,submission,report,score,original_score,clinical_rating,reviewed_by,reviewed_at)
      VALUES ('${assessment}','${encounter}','{}','{}',70,70,'Competent','${doctor}',now());
    INSERT INTO public.assessment_results(id,encounter_id,submission,report)
      VALUES ('${assessment2}','${encounter2}','{}','{}');
    INSERT INTO public.assessment_adjustments(assessment_id,doctor_id,category,previous_score,new_score,previous_total,new_total,reason) VALUES
      ('${assessment}','${doctor}','Diagnosis',5,10,65,70,'Made-up review'),
      ('${assessment}','${doctor}','Diagnosis',5,10,65,70,'Made-up review');

    INSERT INTO public.doctor_settings(doctor_id,updated_by) VALUES ('${doctor}','${admin}'), ('${admin}',NULL);
    INSERT INTO public.clinical_groups(id,university_id,name,created_by,archived_at) VALUES
      ('${group}','${uni}','Group A','${doctor}',NULL),
      ('${group2}','${uni}','Group A',NULL,now());
    INSERT INTO public.clinical_group_members(group_id,user_id,member_role,added_by) VALUES
      ('${group}','${doctor}','doctor','${admin}'),
      ('${group}','${student}','student','${admin}'),
      ('${group2}','${student}','student',NULL);
    INSERT INTO public.doctor_students(doctor_id,student_id,assigned_by,ended_at,ended_by) VALUES
      ('${doctor}','${student}','${admin}',now(),'${admin}'),
      ('${doctor}','${student}',NULL,NULL,NULL);
    INSERT INTO public.assignments(university_id,doctor_id,title,case_id,group_id,due_at) VALUES
      ('${uni}','${doctor}','Practice','${seededCase}','${group}',now());
    INSERT INTO public.assignments(university_id,doctor_id,title,student_id,archived_at) VALUES
      ('${uni}','${doctor}','Practice','${student}',now());
    INSERT INTO public.student_feedback(doctor_id,student_id,encounter_id,body) VALUES
      ('${doctor}','${student}','${encounter}','Well done'),
      ('${doctor}','${student}',NULL,'Well done');

    INSERT INTO public.handover_summaries(id,author_id,university_id,notes,summary,reviewed_at,confirmed_summary,confirmed_by,confirmed_at,archived_at)
      VALUES ('${handover}','${doctor}','${uni}','Made-up notes','{}',now(),'{}','${doctor}',now(),now());
    INSERT INTO public.handover_summaries(id,author_id,university_id,notes,summary)
      VALUES ('${handover2}','${doctor}','${uni}','Made-up notes','{}');
    INSERT INTO public.handover_summary_revisions(handover_id,revision,kind,notes,summary,actor_id) VALUES
      ('${handover}',1,'generated','Made-up notes','{}','${doctor}'),
      ('${handover2}',1,'generated','Made-up notes','{}','${doctor}');
  `,

  // Also covers the tables added by the migrations before this one.
  "0007_restore_required_cloud_workflows": `
    INSERT INTO public.case_search_vectors(case_id,content_hash,embedding)
      SELECT c, 'same-hash', array_fill(0.1::real, ARRAY[3072])::extensions.vector
      FROM unnest(ARRAY['${seededCase}','${newCase}']::uuid[]) AS c;
    INSERT INTO public.study_assistant_replies(user_id,content) VALUES
      ('${student}','Made-up reply'), ('${student}','Made-up reply');

    INSERT INTO public.xp_rules(university_id,event_kind,xp_amount,updated_by) VALUES
      ('${uni}','case_completed',10,'${admin}'), ('${uni2}','case_completed',10,NULL);
    INSERT INTO public.level_thresholds(university_id,level,title,title_ar,min_xp) VALUES
      ('${uni}',1,'Beginner','مبتدئ',0), ('${uni2}',1,'Beginner','مبتدئ',0);
    INSERT INTO public.xp_transactions(university_id,student_id,event_id,event_kind,encounter_id,case_id,xp_amount,reason) VALUES
      ('${uni}','${student}','event-1','case_completed','${encounter}','${seededCase}',10,'Made-up'),
      ('${uni}','${student}','event-2','case_completed',NULL,NULL,10,'Made-up');
    INSERT INTO public.university_leaderboard_settings(university_id,enabled,updated_by) VALUES
      ('${uni}',true,'${admin}'), ('${uni2}',false,NULL);

    INSERT INTO public.supervisor_help_requests(id,university_id,student_id,assigned_doctor_id,case_id,encounter_id,status,question,resolved_at)
      VALUES ('${helpRequest}','${uni}','${student}','${doctor}','${seededCase}','${encounter}','Resolved','Made-up question',now());
    INSERT INTO public.supervisor_help_requests(id,university_id,student_id,question)
      VALUES ('${helpRequest2}','${uni}','${student}','Made-up question');
    INSERT INTO public.supervisor_help_responses(request_id,author_id,body,attachment_path) VALUES
      ('${helpRequest}','${doctor}','Made-up answer','made-up/file.png'),
      ('${helpRequest}','${doctor}','Made-up answer',NULL);

    INSERT INTO public.daily_challenges(id,university_id,scheduled_date,title,objective,prompt,status,approved_by,approved_at) VALUES
      ('${challenge}','${uni}','2026-01-01','Challenge','Objective','Prompt','Published','${doctor}',now()),
      ('${challenge2}','${uni}','2026-01-02','Challenge','Objective','Prompt','Draft',NULL,NULL);
    INSERT INTO public.daily_challenge_answer_keys(challenge_id,answer_key) VALUES
      ('${challenge}','{}'), ('${challenge2}','{}');
    INSERT INTO public.daily_challenge_attempts(challenge_id,student_id,answer,is_correct,xp_awarded) VALUES
      ('${challenge}','${student}','Answer',true,20),
      ('${challenge}','${student2}','Answer',NULL,0);

    INSERT INTO public.course_materials(id,university_id,uploaded_by,storage_path,original_filename,mime_type,size_bytes,checksum) VALUES
      ('${material}','${uni}','${doctor}','made-up/notes.pdf','notes.pdf','application/pdf',100,'same-checksum'),
      ('${material2}','${uni2}','${doctor}','made-up/notes.pdf','notes.pdf','application/pdf',100,'same-checksum');
    INSERT INTO public.material_extraction_jobs(material_id,status,error_message,completed_at) VALUES
      ('${material}','Failed','Made-up error',now()),
      ('${material}','Queued',NULL,NULL);
    INSERT INTO public.source_passages(id,material_id,page_or_slide,excerpt,checksum) VALUES
      ('${passage}','${material}','1','Made-up passage','same-checksum'),
      ('${passage2}','${material}',NULL,'Made-up passage','same-checksum');
    INSERT INTO public.case_source_references(case_id,passage_id,target_field) VALUES
      ('${seededCase}','${passage}','summary'),
      ('${seededCase}','${passage2}','summary');
  `,
};

export type IntendedChange = {
  table: string; // with its schema, such as "public.profiles"
  // The column whose values change or that is dropped. Leave out when rows are removed.
  column?: string;
  reason: string;
};

// Keyed by the migration that makes the change, without ".sql".
export const intendedChanges: Record<string, IntendedChange[]> = {};
