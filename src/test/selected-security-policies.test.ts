// @vitest-environment node
import type { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./pglite";

// Isolated PostgreSQL: no production accounts or settled records are changed.
const doctor = "11111111-1111-4111-8111-111111111111";
const student = "22222222-2222-4222-8222-222222222222";
const university = "33333333-3333-4333-8333-333333333333";
const group = "44444444-4444-4444-8444-444444444444";
let db: PGlite;
const migration = readFileSync(
  "drizzle/migrations/0003_fix_selected_access_and_assistant_findings.sql",
  "utf8",
);

beforeAll(async () => {
  db = await createTestDb();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE SCHEMA storage;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    GRANT USAGE ON SCHEMA public,auth,storage TO authenticated,service_role;
    CREATE TABLE auth.users(id uuid,email text,email_confirmed_at timestamptz);
    CREATE TYPE public.app_role AS ENUM ('student','doctor','admin','super_admin');
    CREATE TABLE profiles(id uuid PRIMARY KEY,display_name text,avatar_url text,university text,academic_year text,specialties text,university_id uuid,email text,status text,status_reason text,status_changed_at timestamptz,created_at timestamptz,last_login_at timestamptz,interests text,learning_preferences text,preferred_language text,large_text boolean,reduced_motion boolean,email_notifications boolean);
    CREATE TABLE user_roles(id uuid DEFAULT gen_random_uuid(),user_id uuid,role app_role,UNIQUE(user_id,role));
    CREATE TABLE doctor_settings(doctor_id uuid PRIMARY KEY,can_view_all_students boolean DEFAULT false);
    CREATE TABLE doctor_students(doctor_id uuid,student_id uuid,ended_at timestamptz);
    CREATE TABLE clinical_groups(id uuid PRIMARY KEY,archived_at timestamptz);
    CREATE TABLE clinical_group_members(group_id uuid,user_id uuid,member_role text);
    CREATE TABLE assignments(doctor_id uuid,student_id uuid,group_id uuid,archived_at timestamptz);
    CREATE TABLE student_feedback(doctor_id uuid,student_id uuid);
    CREATE TABLE storage.objects(bucket_id text,name text);
    CREATE TABLE role_invitations(id uuid PRIMARY KEY,email text,role app_role,university_id uuid,invited_by uuid,accepted_at timestamptz,revoked_at timestamptz,expires_at timestamptz,created_at timestamptz,note text,accepted_by uuid);
    CREATE TABLE role_history(user_id uuid,role app_role,change text,actor_id uuid,source text,reason text);
    CREATE TABLE audit_logs(actor_id uuid,action text,target_type text,target_id text,target_label text,notes text,details jsonb);
    CREATE FUNCTION is_super_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM profiles p JOIN user_roles r ON r.user_id=p.id WHERE p.id=auth.uid() AND p.status='active' AND r.role='super_admin') $$;
    CREATE FUNCTION is_clinician() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM profiles p JOIN user_roles r ON r.user_id=p.id WHERE p.id=auth.uid() AND p.status='active' AND r.role IN ('doctor','admin','super_admin')) $$;
    CREATE FUNCTION has_role(uid uuid,wanted app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM profiles p JOIN user_roles r ON r.user_id=p.id WHERE p.id=uid AND p.status='active' AND r.role=wanted) $$;
    CREATE FUNCTION my_university() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT university_id FROM profiles WHERE id=auth.uid() AND status='active' $$;
    CREATE FUNCTION visible_student_ids() RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT student_id FROM doctor_students WHERE doctor_id=auth.uid() AND ended_at IS NULL $$;
    ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
    CREATE POLICY profiles_read ON profiles FOR SELECT TO authenticated USING (id=auth.uid() OR id IN (SELECT visible_student_ids()));
    CREATE POLICY profiles_edit ON profiles FOR UPDATE TO authenticated USING (id=auth.uid()) WITH CHECK (id=auth.uid());
    ALTER TABLE clinical_group_members ENABLE ROW LEVEL SECURITY;
    CREATE POLICY clinical_group_members_read ON clinical_group_members FOR SELECT TO authenticated USING (true);
    ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;
    CREATE POLICY assignments_read ON assignments FOR SELECT TO authenticated USING (true);
    ALTER TABLE student_feedback ENABLE ROW LEVEL SECURITY;
    CREATE POLICY student_feedback_read ON student_feedback FOR SELECT TO authenticated USING (true);
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    CREATE POLICY case_media_read ON storage.objects FOR SELECT TO authenticated USING (bucket_id='case-media');
    CREATE POLICY case_media_clinician_update ON storage.objects FOR UPDATE TO authenticated USING (bucket_id='case-media');
    CREATE POLICY case_media_clinician_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id='case-media');
    CREATE POLICY case_media_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id='case-media');
    GRANT SELECT,UPDATE ON profiles TO authenticated;
    GRANT SELECT ON clinical_group_members,assignments,student_feedback TO authenticated;
    GRANT SELECT,UPDATE,DELETE ON storage.objects TO authenticated;
    INSERT INTO profiles(id,display_name,email,status,university_id,interests,learning_preferences) VALUES
      ('${doctor}','Doctor','doctor@example.test','active','${university}','private','private'),
      ('${student}','Student','student@example.test','active','${university}','private','private');
    INSERT INTO user_roles(user_id,role) VALUES ('${doctor}','doctor'),('${student}','student');
    INSERT INTO doctor_students VALUES ('${doctor}','${student}',null);
    INSERT INTO clinical_groups VALUES ('${group}',null);
    INSERT INTO clinical_group_members VALUES ('${group}','${doctor}','doctor'),('${group}','${student}','student');
    INSERT INTO assignments VALUES ('${doctor}',null,null,null);
    INSERT INTO student_feedback VALUES ('${doctor}','${student}');
    INSERT INTO storage.objects VALUES ('case-media','reviewed-image.png');
  `);
  await db.exec(migration);
  await db.exec(
    readFileSync("drizzle/migrations/0004_keep_specialty_preferences_private.sql", "utf8"),
  );
  await db.exec(
    readFileSync("drizzle/migrations/0005_restrict_assistant_reply_writes.sql", "utf8"),
  );
  await db.exec(`
    CREATE TABLE clinical_cases(id uuid PRIMARY KEY,title text,specialty text,difficulty text,status text,version integer,ai_generated boolean,approved_by uuid,approved_at timestamptz,review_comments text,created_at timestamptz,title_ar text,summary text,summary_ar text,learning_objectives jsonb,patient_public jsonb,estimated_minutes integer,university_id uuid,created_by uuid,published_at timestamptz,updated_at timestamptz,topic text,case_type text);
    ALTER TABLE clinical_cases ENABLE ROW LEVEL SECURITY;
    CREATE POLICY cases_read ON clinical_cases FOR SELECT TO authenticated USING (university_id=my_university() AND (status='Published' OR is_clinician()));
    GRANT SELECT ON clinical_cases TO authenticated;
    GRANT ALL ON profiles,clinical_cases TO service_role;
    INSERT INTO clinical_cases(id,title,status,university_id,review_comments) VALUES ('${group}','Published case','Published','${university}','Private clinical review');
    UPDATE profiles SET status_reason='Private suspension reason',status_changed_at=now() WHERE id='${student}';
  `);
  await db.exec(readFileSync("drizzle/migrations/0006_protect_private_review_notes.sql", "utf8"));
});
afterAll(async () => {
  await db?.close();
});

async function asUser<T>(user: string, sql: string) {
  await db.exec(
    `SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${user}',false);`,
  );
  try {
    return (await db.query<T>(sql)).rows;
  } finally {
    await db.exec("RESET ROLE;");
  }
}

describe("selected direct-access security rules", () => {
  it("suspension reasons are unavailable to direct roster readers", async () => {
    await expect(
      asUser(doctor, `SELECT status_reason FROM profiles WHERE id='${student}'`),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(doctor, `SELECT status_changed_at FROM profiles WHERE id='${student}'`),
    ).rejects.toThrow(/permission denied/);
    expect(await asUser(doctor, `SELECT status FROM profiles WHERE id='${student}'`)).toHaveLength(
      1,
    );
    expect(
      (await db.query(`SELECT status_reason FROM profiles WHERE id='${student}'`)).rows[0],
    ).toEqual({ status_reason: "Private suspension reason" });
  });
  it("case notes require a current clinician in the case university", async () => {
    expect(await asUser(student, "SELECT title FROM clinical_cases")).toHaveLength(1);
    await expect(asUser(student, "SELECT review_comments FROM clinical_cases")).rejects.toThrow(
      /permission denied/,
    );
    await expect(asUser(doctor, "SELECT review_comments FROM clinical_cases")).rejects.toThrow(
      /permission denied/,
    );
    const notes = (user: string) =>
      asUser<{ notes: string | null }>(
        user,
        `SELECT clinician_case_review_notes('${group}') AS notes`,
      );
    expect((await notes(student))[0]?.notes).toBeNull();
    expect((await notes(doctor))[0]?.notes).toBe("Private clinical review");
    await db.exec(`UPDATE profiles SET status='suspended' WHERE id='${doctor}'`);
    expect((await notes(doctor))[0]?.notes).toBeNull();
    await db.exec(`UPDATE profiles SET status='active',university_id=null WHERE id='${doctor}'`);
    expect((await notes(doctor))[0]?.notes).toBeNull();
    await db.exec(`UPDATE profiles SET university_id='${university}' WHERE id='${doctor}'`);
    await db.exec("SET ROLE anon");
    try {
      await expect(
        db.query(`SELECT public.clinician_case_review_notes('${group}')`),
      ).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec("RESET ROLE");
    }
  });
  it("suspension stops self profile edits but active owners can still save", async () => {
    expect(
      await asUser(
        student,
        "UPDATE profiles SET display_name='Active Student' WHERE id=auth.uid() RETURNING id",
      ),
    ).toHaveLength(1);
    await db.exec(`UPDATE profiles SET status='suspended' WHERE id='${student}'`);
    expect(
      await asUser(
        student,
        "UPDATE profiles SET display_name='Suspended edit' WHERE id=auth.uid() RETURNING id",
      ),
    ).toHaveLength(0);
    expect(
      (
        await db.query<{ display_name: string }>(
          `SELECT display_name FROM profiles WHERE id='${student}'`,
        )
      ).rows[0]?.display_name,
    ).toBe("Active Student");
    await db.exec(`UPDATE profiles SET status='active' WHERE id='${student}'`);
  });
  it("staff can read roster fields but not personal learning preferences", async () => {
    expect(
      await asUser(doctor, `SELECT display_name FROM profiles WHERE id='${student}'`),
    ).toHaveLength(1);
    await expect(
      asUser(doctor, `SELECT interests,learning_preferences FROM profiles WHERE id='${student}'`),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(doctor, `SELECT specialties FROM profiles WHERE id='${student}'`),
    ).rejects.toThrow(/permission denied/);
    expect(
      await asUser(
        student,
        "UPDATE profiles SET interests='Owner choice' WHERE id=auth.uid() RETURNING id",
      ),
    ).toHaveLength(1);
  });
  it("archiving removes roster and group-derived student visibility", async () => {
    expect(await asUser(doctor, "SELECT * FROM clinical_group_members")).toHaveLength(2);
    await db.exec(`UPDATE clinical_groups SET archived_at=now() WHERE id='${group}'`);
    expect(await asUser(doctor, "SELECT * FROM clinical_group_members")).toHaveLength(0);
    expect(await asUser(student, "SELECT * FROM clinical_group_members")).toHaveLength(0);
    await db.exec(`UPDATE doctor_students SET ended_at=now()`);
    expect(await asUser(doctor, `SELECT id FROM profiles WHERE id='${student}'`)).toHaveLength(0);
    await db.exec(
      `UPDATE clinical_groups SET archived_at=null; UPDATE doctor_students SET ended_at=null`,
    );
  });
  it("former doctors cannot retain assignment reads just by authorship", async () => {
    expect(await asUser(doctor, "SELECT * FROM assignments")).toHaveLength(1);
    await db.exec(`DELETE FROM user_roles WHERE user_id='${doctor}'`);
    expect(await asUser(doctor, "SELECT * FROM assignments")).toHaveLength(0);
    await db.exec(`INSERT INTO user_roles(user_id,role) VALUES ('${doctor}','doctor')`);
  });
  it("feedback visibility ends with the last student relationship", async () => {
    expect(await asUser(doctor, "SELECT * FROM student_feedback")).toHaveLength(1);
    await db.exec(
      "UPDATE doctor_students SET ended_at=now(); UPDATE clinical_groups SET archived_at=now()",
    );
    expect(await asUser(doctor, "SELECT * FROM student_feedback")).toHaveLength(0);
    expect(await asUser(student, "SELECT * FROM student_feedback")).toHaveLength(1);
    await db.exec(
      "UPDATE doctor_students SET ended_at=null; UPDATE clinical_groups SET archived_at=null",
    );
  });
  it("stored clinical image bytes cannot be overwritten or deleted directly", async () => {
    expect(
      await asUser(
        doctor,
        "UPDATE storage.objects SET name='replacement.png' WHERE bucket_id='case-media' RETURNING name",
      ),
    ).toHaveLength(0);
    expect(
      await asUser(
        doctor,
        "DELETE FROM storage.objects WHERE bucket_id='case-media' RETURNING name",
      ),
    ).toHaveLength(0);
    expect((await db.query("SELECT * FROM storage.objects")).rows).toHaveLength(1);
  });
  it("invitation authority follows current active role and university", async () => {
    const allowed = async () =>
      (
        await db.query<{ allowed: boolean }>(
          `SELECT invitation_issuer_authorized('${doctor}','doctor','${university}') AS allowed`,
        )
      ).rows[0]?.allowed;
    expect(await allowed()).toBe(false);
    await db.exec(`UPDATE user_roles SET role='admin' WHERE user_id='${doctor}'`);
    expect(await allowed()).toBe(true);
    await db.exec(`UPDATE profiles SET status='suspended' WHERE id='${doctor}'`);
    expect(await allowed()).toBe(false);
    await db.exec(
      `INSERT INTO role_invitations(id,email,role,university_id,invited_by,expires_at,created_at,note) VALUES ('${group}','student@example.test','doctor','${university}','${doctor}',now()+interval '1 day',now(),'Test invitation')`,
    );
    expect(
      (
        await db.query<{ accepted: boolean }>(
          `SELECT accept_role_invitation('${group}','${student}') AS accepted`,
        )
      ).rows[0]?.accepted,
    ).toBe(false);
    expect(
      (
        await db.query<{ accepted_at: string | null }>(
          `SELECT accepted_at FROM role_invitations WHERE id='${group}'`,
        )
      ).rows[0]?.accepted_at,
    ).toBeNull();
    await db.exec(`UPDATE profiles SET status='active',university_id=null WHERE id='${doctor}'`);
    expect(await allowed()).toBe(false);
    await expect(
      asUser(student, `SELECT accept_role_invitation('${group}','${student}')`),
    ).rejects.toThrow(/permission denied/);
    await db.exec(
      `UPDATE profiles SET university_id='${university}' WHERE id='${doctor}'; UPDATE user_roles SET role='doctor' WHERE user_id='${doctor}'`,
    );
  });
  it("only owners can read genuine saved replies and no caller can fabricate them", async () => {
    await db.exec(
      `INSERT INTO study_assistant_replies(user_id,content) VALUES ('${student}','Genuine answer')`,
    );
    expect(await asUser(student, "SELECT content FROM study_assistant_replies")).toHaveLength(1);
    expect(await asUser(doctor, "SELECT content FROM study_assistant_replies")).toHaveLength(0);
    await expect(
      asUser(
        student,
        `INSERT INTO study_assistant_replies(user_id,content) VALUES ('${student}','Fake answer')`,
      ),
    ).rejects.toThrow(/permission denied/);
  });
});
