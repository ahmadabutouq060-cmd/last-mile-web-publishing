// @vitest-environment node
import type { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./pglite";

const U1 = "10000000-0000-4000-8000-000000000001";
const U2 = "20000000-0000-4000-8000-000000000002";
const A1 = "30000000-0000-4000-8000-000000000001";
const D1 = "40000000-0000-4000-8000-000000000001";
const D2 = "40000000-0000-4000-8000-000000000002";
const S1 = "50000000-0000-4000-8000-000000000001";
const S2 = "50000000-0000-4000-8000-000000000002";
const C1 = "60000000-0000-4000-8000-000000000001";
const CH1 = "70000000-0000-4000-8000-000000000001";
const REQ1 = "80000000-0000-4000-8000-000000000001";
const REQ_UNASSIGNED = "80000000-0000-4000-8000-000000000002";
const MAT1 = "90000000-0000-4000-8000-000000000001";

const sql = readFileSync(".lovable/readiness/required-cloud-schema.sql", "utf8");
let db: PGlite;

async function asUser<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(
    `SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${userId}', false);`,
  );
  try {
    return await fn();
  } finally {
    await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false);`);
  }
}

beforeAll(async () => {
  db = await createTestDb();
  await db.exec(`
    CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    GRANT USAGE ON SCHEMA public, auth TO authenticated;

    CREATE TYPE public.app_role AS ENUM ('student', 'doctor', 'admin', 'super_admin');
    CREATE TABLE public.universities (id uuid PRIMARY KEY, name text NOT NULL);
    CREATE TABLE public.profiles (
      id uuid PRIMARY KEY,
      university_id uuid REFERENCES public.universities(id),
      display_name text NOT NULL,
      academic_year text,
      status text NOT NULL DEFAULT 'active'
    );
    CREATE TABLE public.user_roles (
      user_id uuid REFERENCES public.profiles(id),
      role public.app_role NOT NULL,
      PRIMARY KEY (user_id, role)
    );
    CREATE TABLE public.doctor_students (
      doctor_id uuid REFERENCES public.profiles(id),
      student_id uuid REFERENCES public.profiles(id),
      ended_at timestamptz
    );
    CREATE TABLE public.clinical_cases (id uuid PRIMARY KEY, university_id uuid);
    CREATE TABLE public.encounters (id uuid PRIMARY KEY, user_id uuid, case_id uuid);

    CREATE FUNCTION public.my_university() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
      SELECT university_id FROM public.profiles WHERE id = auth.uid() AND status = 'active'
    $$;
    CREATE FUNCTION public.has_role(uid uuid, wanted public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
      SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id = uid AND role = wanted)
    $$;
    CREATE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
      SELECT public.has_role(auth.uid(), 'super_admin')
    $$;
    CREATE FUNCTION public.is_clinician() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
      SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('doctor', 'admin', 'super_admin'))
    $$;
    CREATE FUNCTION public.visible_student_ids() RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
      SELECT student_id FROM public.doctor_students WHERE doctor_id = auth.uid() AND ended_at IS NULL
    $$;

    INSERT INTO public.universities VALUES ('${U1}', 'Uni 1'), ('${U2}', 'Uni 2');
    INSERT INTO public.profiles (id, university_id, display_name, academic_year) VALUES
      ('${A1}', '${U1}', 'Admin 1', NULL),
      ('${D1}', '${U1}', 'Doctor 1', NULL),
      ('${D2}', '${U2}', 'Doctor 2', NULL),
      ('${S1}', '${U1}', 'Student 1', '4th'),
      ('${S2}', '${U2}', 'Student 2', '5th');
    INSERT INTO public.user_roles VALUES
      ('${A1}', 'admin'),
      ('${D1}', 'doctor'),
      ('${D2}', 'doctor'),
      ('${S1}', 'student'),
      ('${S2}', 'student');
    INSERT INTO public.doctor_students VALUES ('${D1}', '${S1}', NULL);
    INSERT INTO public.clinical_cases VALUES ('${C1}', '${U1}');
  `);

  await db.exec(sql);
  await db.exec(`


    INSERT INTO public.xp_transactions (university_id, student_id, event_id, event_kind, case_id, xp_amount, reason)
    VALUES
      ('${U1}', '${S1}', 'xp:case_complete:${C1}:s1', 'case_completion', '${C1}', 50, 'Completed case'),
      ('${U2}', '${S2}', 'xp:case_complete:${C1}:s2', 'case_completion', '${C1}', 50, 'Completed case');

    INSERT INTO public.university_leaderboard_settings (university_id, enabled) VALUES ('${U1}', false), ('${U2}', true);

    INSERT INTO public.supervisor_help_requests (id, university_id, student_id, assigned_doctor_id, case_id, status, question)
    VALUES
      ('${REQ1}', '${U1}', '${S1}', '${D1}', '${C1}', 'Pending', 'Need help with pulp testing.'),
      ('${REQ_UNASSIGNED}', '${U1}', '${S1}', NULL, '${C1}', 'Pending', 'No doctor assigned yet.');

    INSERT INTO public.daily_challenges (id, university_id, scheduled_date, title, objective, prompt, approved_by, approved_at, status)
    VALUES ('${CH1}', '${U1}', '2026-12-25', 'Daily Q', 'Obj', 'Prompt', '${D1}', now(), 'Published');

    INSERT INTO public.daily_challenge_attempts (challenge_id, student_id, answer, is_correct, xp_awarded)
    VALUES ('${CH1}', '${S1}', 'A', true, 20);

    INSERT INTO public.course_materials (id, university_id, uploaded_by, storage_path, original_filename, mime_type, size_bytes, checksum)
    VALUES ('${MAT1}', '${U1}', '${D1}', '${U1}/endo.pdf', 'endo.pdf', 'application/pdf', 1024, 'sha256-abc');
  `);
});

afterAll(async () => {
  await db.close();
});

describe("Required Cloud workflow schema (isolated 2-university Postgres)", () => {
  it("enforces duplicate XP prevention and blocks student XP writes", async () => {
    await expect(
      db.exec(`
        INSERT INTO public.xp_transactions (university_id, student_id, event_id, event_kind, case_id, xp_amount, reason)
        VALUES ('${U1}', '${S1}', 'xp:case_complete:${C1}:s1', 'case_completion', '${C1}', 50, 'Duplicate');
      `),
    ).rejects.toThrow();

    await expect(
      asUser(S1, () =>
        db.exec(`
          INSERT INTO public.xp_transactions (university_id, student_id, event_id, event_kind, case_id, xp_amount, reason)
          VALUES ('${U1}', '${S1}', 'xp:fake:s1', 'case_completion', '${C1}', 999, 'Cheat');
        `),
      ),
    ).rejects.toThrow();
  });

  it("isolates XP transactions across students and universities", async () => {
    const s1Rows = await asUser(S1, () =>
      db.query(`SELECT student_id FROM public.xp_transactions`),
    );
    expect(s1Rows.rows).toEqual([{ student_id: S1 }]);

    const d1Rows = await asUser(D1, () =>
      db.query(`SELECT student_id FROM public.xp_transactions`),
    );
    expect(d1Rows.rows).toEqual([{ student_id: S1 }]);

    const d2Rows = await asUser(D2, () =>
      db.query(`SELECT student_id FROM public.xp_transactions`),
    );
    expect(d2Rows.rows).toEqual([]);
  });

  it("hides leaderboard rows when disabled for caller's university", async () => {
    const disabled = await asUser(S1, () =>
      db.query(`SELECT * FROM public.university_leaderboard_v`),
    );
    expect(disabled.rows).toEqual([]);

    const enabled = await asUser(S2, () =>
      db.query(`SELECT display_alias, total_xp FROM public.university_leaderboard_v`),
    );
    expect(enabled.rows).toEqual([{ display_alias: "Student 2", total_xp: 50 }]);
  });

  it("routes unassigned supervisor help requests to university admin and isolates across universities", async () => {
    const d1 = await asUser(D1, () => db.query(`SELECT id FROM public.supervisor_help_requests`));
    expect(d1.rows.map((r) => (r as { id: string }).id)).toEqual([REQ1]);

    const a1 = await asUser(A1, () =>
      db.query(`SELECT id FROM public.supervisor_help_requests ORDER BY id`),
    );
    expect(a1.rows.map((r) => (r as { id: string }).id)).toEqual([REQ1, REQ_UNASSIGNED]);

    const d2 = await asUser(D2, () => db.query(`SELECT id FROM public.supervisor_help_requests`));
    expect(d2.rows).toEqual([]);

    const s2 = await asUser(S2, () => db.query(`SELECT id FROM public.supervisor_help_requests`));
    expect(s2.rows).toEqual([]);
  });

  it("prevents duplicate daily challenge attempts and blocks student access to course materials", async () => {
    await expect(
      db.exec(`
        INSERT INTO public.daily_challenge_attempts (challenge_id, student_id, answer, is_correct, xp_awarded)
        VALUES ('${CH1}', '${S1}', 'A', true, 20);
      `),
    ).rejects.toThrow();

    const s1Materials = await asUser(S1, () => db.query(`SELECT id FROM public.course_materials`));
    expect(s1Materials.rows).toEqual([]);

    const d2Materials = await asUser(D2, () => db.query(`SELECT id FROM public.course_materials`));
    expect(d2Materials.rows).toEqual([]);

    const d1Materials = await asUser(D1, () => db.query(`SELECT id FROM public.course_materials`));
    expect(d1Materials.rows).toEqual([{ id: MAT1 }]);
  });
  it("keeps draft challenges and answer keys hidden from students", async () => {
    await db.exec(`INSERT INTO daily_challenge_answer_keys VALUES ('${CH1}', '{"answer":"A"}', 'private explanation');
      UPDATE daily_challenges SET status='Draft' WHERE id='${CH1}'`);
    expect(
      (await asUser(S1, () => db.query("SELECT * FROM daily_challenges_public_v"))).rows,
    ).toEqual([]);
    await expect(
      asUser(S1, () => db.query("SELECT * FROM daily_challenge_answer_keys")),
    ).rejects.toThrow(/permission denied/);
    expect((await asUser(D1, () => db.query("SELECT id FROM daily_challenges"))).rows).toHaveLength(
      1,
    );
    await db.exec(`UPDATE daily_challenges SET status='Published' WHERE id='${CH1}'`);
    expect(
      (await asUser(S1, () => db.query("SELECT * FROM daily_challenges_public_v"))).rows,
    ).toHaveLength(1);
  });
  it("disallows direct client writes and supports the material pipeline columns", async () => {
    await expect(
      asUser(D1, () => db.exec(`UPDATE course_materials SET checksum='tampered'`)),
    ).rejects.toThrow(/permission denied/);
    await db.exec(`INSERT INTO source_passages(material_id,excerpt,checksum,page_number) VALUES ('${MAT1}','Educational passage','abc',1);
      INSERT INTO material_extraction_jobs(material_id,status) VALUES ('${MAT1}','completed')`);
    expect(
      (await asUser(D1, () => db.query("SELECT page_number FROM source_passages"))).rows,
    ).toEqual([{ page_number: 1 }]);
    expect((await asUser(S1, () => db.query("SELECT * FROM source_passages"))).rows).toEqual([]);
  });
});
