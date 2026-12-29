// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createTestDb } from "./pglite";

const doctor = "11111111-1111-4111-8111-111111111111";
const student = "22222222-2222-4222-8222-222222222222";
const universityA = "33333333-3333-4333-8333-333333333333";
const universityB = "55555555-5555-4555-8555-555555555555";
const groupA = "44444444-4444-4444-8444-444444444444";

const repairSql = readFileSync("docs/TENANT_01_RLS_REPAIR.sql", "utf8");
const m0003 = readFileSync(
  "drizzle/migrations/0003_fix_selected_access_and_assistant_findings.sql",
  "utf8",
);

describe("TENANT-01 RLS repair proposal (isolated 2-university Postgres)", () => {
  it("blocks stale direct and group links after a student moves to another university", async () => {
    const db = await createTestDb();
    try {
      await db.exec(`
        CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
        CREATE SCHEMA auth; CREATE SCHEMA storage;
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
          SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
        $$;
        GRANT USAGE ON SCHEMA public, auth, storage TO authenticated, service_role;
        CREATE TABLE auth.users (id uuid, email text, email_confirmed_at timestamptz);
        CREATE TYPE public.app_role AS ENUM ('student', 'doctor', 'admin', 'super_admin');
        CREATE TABLE profiles (
          id uuid PRIMARY KEY, display_name text, avatar_url text, university text,
          academic_year text, specialties text, university_id uuid, email text,
          status text, status_reason text, status_changed_at timestamptz,
          created_at timestamptz, last_login_at timestamptz, interests text,
          learning_preferences text, preferred_language text, large_text boolean,
          reduced_motion boolean, email_notifications boolean
        );
        CREATE TABLE user_roles (id uuid DEFAULT gen_random_uuid(), user_id uuid, role app_role, UNIQUE (user_id, role));
        CREATE TABLE doctor_settings (doctor_id uuid PRIMARY KEY, can_view_all_students boolean DEFAULT false);
        CREATE TABLE doctor_students (doctor_id uuid, student_id uuid, ended_at timestamptz);
        CREATE TABLE clinical_groups (id uuid PRIMARY KEY, university_id uuid NOT NULL, archived_at timestamptz);
        CREATE TABLE clinical_group_members (group_id uuid, user_id uuid, member_role text);
        CREATE TABLE assignments (doctor_id uuid, student_id uuid, group_id uuid, archived_at timestamptz);
        CREATE TABLE student_feedback (doctor_id uuid, student_id uuid);
        CREATE TABLE storage.objects (bucket_id text, name text);
        CREATE TABLE role_invitations (id uuid PRIMARY KEY, email text, role app_role, university_id uuid, invited_by uuid, accepted_at timestamptz, revoked_at timestamptz, expires_at timestamptz, created_at timestamptz, note text, accepted_by uuid);
        CREATE TABLE role_history (user_id uuid, role app_role, change text, actor_id uuid, source text, reason text);
        CREATE TABLE audit_logs (actor_id uuid, action text, target_type text, target_id text, target_label text, notes text, details jsonb);
        CREATE FUNCTION is_super_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
          SELECT EXISTS(SELECT 1 FROM profiles p JOIN user_roles r ON r.user_id = p.id WHERE p.id = auth.uid() AND p.status = 'active' AND r.role = 'super_admin')
        $$;
        CREATE FUNCTION is_clinician() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
          SELECT EXISTS(SELECT 1 FROM profiles p JOIN user_roles r ON r.user_id = p.id WHERE p.id = auth.uid() AND p.status = 'active' AND r.role IN ('doctor', 'admin', 'super_admin'))
        $$;
        CREATE FUNCTION has_role(uid uuid, wanted app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
          SELECT EXISTS(SELECT 1 FROM profiles p JOIN user_roles r ON r.user_id = p.id WHERE p.id = uid AND p.status = 'active' AND r.role = wanted)
        $$;
        CREATE FUNCTION my_university() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
          SELECT university_id FROM profiles WHERE id = auth.uid() AND status = 'active'
        $$;
        CREATE FUNCTION visible_student_ids() RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
          SELECT student_id FROM doctor_students WHERE doctor_id = auth.uid() AND ended_at IS NULL
        $$;
        ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
        CREATE POLICY profiles_read ON profiles FOR SELECT TO authenticated USING (id = auth.uid() OR id IN (SELECT visible_student_ids()));
        CREATE POLICY profiles_edit ON profiles FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());
        ALTER TABLE clinical_group_members ENABLE ROW LEVEL SECURITY;
        CREATE POLICY clinical_group_members_read ON clinical_group_members FOR SELECT TO authenticated USING (true);
        ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;
        CREATE POLICY assignments_read ON assignments FOR SELECT TO authenticated USING (true);
        ALTER TABLE student_feedback ENABLE ROW LEVEL SECURITY;
        CREATE POLICY student_feedback_read ON student_feedback FOR SELECT TO authenticated USING (true);
        ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
        CREATE POLICY case_media_read ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'case-media');
        CREATE POLICY case_media_clinician_update ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'case-media');
        CREATE POLICY case_media_clinician_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'case-media');
        CREATE POLICY case_media_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'case-media');
        GRANT SELECT, UPDATE ON profiles TO authenticated;
        GRANT SELECT ON clinical_group_members, assignments, student_feedback TO authenticated;
        GRANT SELECT, UPDATE, DELETE ON storage.objects TO authenticated;

        INSERT INTO profiles (id, display_name, email, status, university_id) VALUES
          ('${doctor}', 'Doctor A', 'da@example.com', 'active', '${universityA}'),
          ('${student}', 'Student S', 's@example.com', 'active', '${universityA}');
        INSERT INTO user_roles (user_id, role) VALUES ('${doctor}', 'doctor'), ('${student}', 'student');
        INSERT INTO doctor_students VALUES ('${doctor}', '${student}', NULL);
        INSERT INTO clinical_groups (id, university_id) VALUES ('${groupA}', '${universityA}');
        INSERT INTO clinical_group_members VALUES ('${groupA}', '${doctor}', 'doctor'), ('${groupA}', '${student}', 'student');
      `);

      // Apply existing 0003 migration
      await db.exec(m0003);

      // Move student to University B while stale direct/group links remain
      await db.exec(
        `UPDATE profiles SET university_id = '${universityB}' WHERE id = '${student}';`,
      );

      // BEFORE repair: Doctor A can STILL read moved Student S (TENANT-01 reproduced)
      await db.exec(
        `SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${doctor}', false);`,
      );
      const before = await db.query(`SELECT id FROM profiles WHERE id = '${student}'`);
      expect(before.rows).toHaveLength(1);
      await db.exec(`RESET ROLE;`);

      // APPLY TENANT-01 repair proposal
      await db.exec(repairSql);

      // AFTER repair: Doctor A gets 0 rows for moved Student S, and Student S loses University A group membership
      await db.exec(
        `SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${doctor}', false);`,
      );
      const afterDoctor = await db.query(`SELECT id FROM profiles WHERE id = '${student}'`);
      expect(afterDoctor.rows).toHaveLength(0);
      await db.exec(`RESET ROLE;`);

      await db.exec(
        `SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${student}', false);`,
      );
      const afterStudentGroups = await db.query(`SELECT public.my_group_ids() AS gid`);
      expect(afterStudentGroups.rows).toHaveLength(0);
      await db.exec(`RESET ROLE;`);
    } finally {
      await db.close();
    }
  }, 120_000);
});
