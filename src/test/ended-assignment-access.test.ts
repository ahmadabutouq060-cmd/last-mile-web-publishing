// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { createTestDb } from "./pglite";

const doctor = "11111111-1111-4111-8111-111111111111";
const student = "22222222-2222-4222-8222-222222222222";
const owner = "33333333-3333-4333-8333-333333333333";

it.each(["ended", "demoted", "suspended"])(
  "withdraws %s clinician access without deleting assignment history",
  async (reason) => {
    const db = await createTestDb();
    try {
      await db.exec(`
      CREATE ROLE authenticated;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      GRANT USAGE ON SCHEMA auth TO authenticated;
      CREATE TABLE profiles(id uuid PRIMARY KEY, status text);
      CREATE TABLE user_roles(user_id uuid, role text);
      CREATE FUNCTION public.is_clinician() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
        SELECT EXISTS(SELECT 1 FROM user_roles r JOIN profiles p ON p.id=r.user_id
          WHERE r.user_id=auth.uid() AND r.role IN ('doctor','admin','super_admin') AND p.status='active')
      $$;
      CREATE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
        SELECT EXISTS(SELECT 1 FROM user_roles r JOIN profiles p ON p.id=r.user_id
          WHERE r.user_id=auth.uid() AND r.role='super_admin' AND p.status='active')
      $$;
      CREATE TABLE doctor_students(doctor_id uuid, student_id uuid, note text, ended_at timestamptz);
      ALTER TABLE doctor_students ENABLE ROW LEVEL SECURITY;
      GRANT SELECT ON doctor_students TO authenticated;
      CREATE POLICY doctor_students_read ON doctor_students FOR SELECT TO authenticated USING (
        doctor_id=auth.uid() OR student_id=auth.uid() OR public.is_super_admin()
      );
      INSERT INTO profiles VALUES ('${doctor}','active'),('${student}','active'),('${owner}','active');
      INSERT INTO user_roles VALUES ('${doctor}','doctor'),('${student}','student'),('${owner}','super_admin');
      INSERT INTO doctor_students VALUES ('${doctor}','${student}','Private assignment note',now());
    `);
      const read = async (user: string) => {
        await db.exec(
          `SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${user}',false)`,
        );
        try {
          return (await db.query("SELECT student_id,note FROM doctor_students")).rows;
        } finally {
          await db.exec("RESET ROLE");
        }
      };
      expect(await read(doctor)).toHaveLength(1); // Reproduce the original exposure.
      await db.exec(
        readFileSync(
          "drizzle/migrations/0009_withdraw_ended_clinician_assignment_access.sql",
          "utf8",
        ),
      );
      expect(await read(doctor)).toHaveLength(0);
      expect(await read(student)).toHaveLength(1);
      expect(await read(owner)).toHaveLength(1);
      expect((await db.query("SELECT * FROM doctor_students")).rows).toHaveLength(1);
      await db.exec("UPDATE doctor_students SET ended_at=null");
      expect(await read(doctor)).toHaveLength(1);
      if (reason === "ended") await db.exec("UPDATE doctor_students SET ended_at=now()");
      if (reason === "demoted") await db.exec(`DELETE FROM user_roles WHERE user_id='${doctor}'`);
      if (reason === "suspended")
        await db.exec(`UPDATE profiles SET status='suspended' WHERE id='${doctor}'`);
      expect(await read(doctor)).toHaveLength(0);
    } finally {
      await db.close();
    }
  },
  120_000,
);
