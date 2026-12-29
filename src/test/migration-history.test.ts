// @vitest-environment node
import type { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { readdirSync, readFileSync } from "node:fs";
import { intendedChanges, recordsAfter, type IntendedChange } from "./migration-records";
import { createTestDb } from "./pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const folder = "drizzle/migrations";
const journal: { entries: { idx: number; tag: string }[] } = JSON.parse(
  readFileSync(`${folder}/meta/_journal.json`, "utf8"),
);
const tags = journal.entries.sort((a, b) => a.idx - b.idx).map((entry) => entry.tag);

// Only what the hosted platform provides before the first migration runs.
// Never add application tables here: the migrations must create those themselves.
const platform = `
  CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
  CREATE SCHEMA extensions;
  CREATE SCHEMA auth;
  GRANT USAGE ON SCHEMA auth TO authenticated;
  CREATE TABLE auth.users(id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  CREATE SCHEMA storage;
  CREATE TABLE storage.objects(bucket_id text, name text);
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
    SELECT trim_array(string_to_array(name, '/'), 1)
  $$;
`;

it("lists every migration file in the journal", () => {
  const files = readdirSync(folder).filter((file) => file.endsWith(".sql"));
  expect(files.sort()).toEqual(tags.map((tag) => `${tag}.sql`).sort());
});

async function applyHistory(db: PGlite) {
  await db.exec(platform);
  for (const tag of tags) {
    try {
      await db.exec(readFileSync(`${folder}/${tag}.sql`, "utf8"));
    } catch (error) {
      throw new Error(`Migration ${tag}.sql failed: ${(error as Error).message}`, {
        cause: error,
      });
    }
  }
}

async function run(db: PGlite, label: string, sql: string) {
  try {
    await db.exec(sql);
  } catch (error) {
    throw new Error(`${label} failed: ${(error as Error).message}`, { cause: error });
  }
}

type Row = Record<string, string | null>;
type Table = { columns: string[]; key: string[]; rows: Row[] };
type Loss = { table: string; column?: string; detail: string };

// Every stored row, with each value as text so that nothing is rounded or reinterpreted.
async function snapshot(db: PGlite) {
  const { rows: tables } = await db.query<{ name: string; columns: string[]; key: string[] }>(`
    SELECT format('%I.%I', n.nspname, c.relname) AS name,
      ARRAY(SELECT attname::text FROM pg_attribute
        WHERE attrelid = c.oid AND attnum > 0 AND NOT attisdropped ORDER BY attnum) AS columns,
      ARRAY(SELECT a.attname::text FROM pg_index i
        JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
        WHERE i.indrelid = c.oid AND i.indisprimary) AS key
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind IN ('r', 'p') AND n.nspname NOT IN ('pg_catalog', 'information_schema')
  `);
  const result = new Map<string, Table>();
  for (const { name, columns, key } of tables) {
    const values = columns.map((column) => `"${column}"::text AS "${column}"`).join(", ");
    const { rows } = await db.query<Row>(`SELECT ${values} FROM ${name}`);
    result.set(name, { columns, key, rows });
  }
  return result;
}

// What was there before and is now gone or different. New tables, columns and rows are fine.
function losses(before: Map<string, Table>, after: Map<string, Table>) {
  const found: Loss[] = [];
  for (const [table, old] of before) {
    if (!old.rows.length) continue;
    const now = after.get(table);
    if (!now) {
      found.push({ table, detail: `table gone, ${old.rows.length} row(s) removed` });
      continue;
    }
    const kept = old.columns.filter((column) => now.columns.includes(column));
    for (const column of old.columns) {
      if (kept.includes(column) || old.rows.every((row) => row[column] === null)) continue;
      found.push({ table, column, detail: "column holding values is gone" });
    }
    // Without a usable primary key, a row is only recognised if every kept value matches.
    const key = old.key.length && old.key.every((c) => kept.includes(c)) ? old.key : kept;
    const identify = (row: Row) => JSON.stringify(key.map((column) => row[column]));
    const remaining = new Map<string, Row[]>();
    for (const row of now.rows) {
      const matches = remaining.get(identify(row));
      if (matches) matches.push(row);
      else remaining.set(identify(row), [row]);
    }
    let removed = 0;
    const changed = new Map<string, string[]>();
    for (const row of old.rows) {
      const match = remaining.get(identify(row))?.pop();
      if (!match) {
        removed++;
        continue;
      }
      for (const column of kept) {
        if (row[column] === match[column]) continue;
        const example = `${JSON.stringify(row[column])} became ${JSON.stringify(match[column])}`;
        changed.set(column, [...(changed.get(column) ?? []), example]);
      }
    }
    if (removed) found.push({ table, detail: `${removed} row(s) removed or unrecognisable` });
    for (const [column, examples] of changed) {
      const detail = `${examples.length} value(s) changed, for example ${examples[0]}`;
      found.push({ table, column, detail });
    }
  }
  return found;
}

const covers = (change: IntendedChange, loss: Loss) =>
  change.table === loss.table && change.column === loss.column;

describe("detecting lost or altered records", () => {
  let db: PGlite;

  // One database for every case, as starting one is slow. Each case is rolled back.
  beforeAll(async () => {
    db = await createTestDb();
    await db.exec(`
      CREATE TABLE public.t(id int PRIMARY KEY, filled text, empty text);
      INSERT INTO public.t VALUES (1, 'a', NULL), (2, 'b', NULL);
      CREATE TABLE public.keyless(value text);
      INSERT INTO public.keyless VALUES ('same'), ('same');
    `);
  }, 120_000);

  afterAll(async () => {
    await db?.close();
  });

  async function lossesFrom(migration: string) {
    await db.exec("BEGIN");
    try {
      const before = await snapshot(db);
      await db.exec(migration);
      return losses(before, await snapshot(db)).map(({ table, column }) =>
        column ? `${table}.${column}` : table,
      );
    } finally {
      await db.exec("ROLLBACK");
    }
  }

  it.each([
    ["a deleted row", "DELETE FROM public.t WHERE id = 1", ["public.t"]],
    ["an overwritten value", "UPDATE public.t SET filled = 'z'", ["public.t.filled"]],
    ["a value set where there was none", "UPDATE public.t SET empty = ''", ["public.t.empty"]],
    ["a dropped filled column", "ALTER TABLE public.t DROP COLUMN filled", ["public.t.filled"]],
    ["a dropped table", "DROP TABLE public.t", ["public.t"]],
    [
      "one of two identical rows deleted",
      "DELETE FROM public.keyless WHERE ctid = (SELECT min(ctid) FROM public.keyless)",
      ["public.keyless"],
    ],
  ])("reports %s", async (_, migration, expected) => {
    expect(await lossesFrom(migration)).toEqual(expected);
  });

  it("accepts additions and dropping an empty column", async () => {
    const migration = `
      ALTER TABLE public.t DROP COLUMN empty;
      ALTER TABLE public.t ADD COLUMN added text NOT NULL DEFAULT 'new';
      INSERT INTO public.t(id) VALUES (3);
    `;
    expect(await lossesFrom(migration)).toEqual([]);
  });
});

it("applies the whole migration history in order without losing existing records", async () => {
  // A misspelt or renamed key would otherwise skip its records without failing.
  expect(tags).toEqual(expect.arrayContaining(Object.keys(recordsAfter)));
  expect(tags).toEqual(expect.arrayContaining(Object.keys(intendedChanges)));
  const db = await createTestDb({ extensions: { vector } });
  try {
    await db.exec(platform);
    // Each table, with the migration that created it.
    const createdBy = new Map<string, string>();
    for (const tag of tags) {
      const before = await snapshot(db);
      await run(db, `Migration ${tag}.sql`, readFileSync(`${folder}/${tag}.sql`, "utf8"));
      const found = losses(before, await snapshot(db));
      const declared = intendedChanges[tag] ?? [];
      // Soft, so that one run lists what every migration does.
      expect
        .soft(
          found.filter((loss) => !declared.some((change) => covers(change, loss))),
          `${tag}.sql lost or altered records; declare intended changes in migration-records.ts`,
        )
        .toEqual([]);
      expect
        .soft(
          declared.filter((change) => !found.some((loss) => covers(change, loss))),
          `${tag}.sql no longer makes these declared changes`,
        )
        .toEqual([]);
      const { rows } = await db.query<{ name: string }>(
        "SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public'",
      );
      for (const { name } of rows) if (!createdBy.has(name)) createdBy.set(name, tag);
      const records = recordsAfter[tag];
      if (records) await run(db, `Adding records after ${tag}.sql`, records);
    }
    // Every table needs records, or later rules on it only ever meet an empty table.
    const { rows } = await db.query<{ name: string }>(
      "SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY 1",
    );
    const sparse: string[] = [];
    for (const { name } of rows) {
      const result = await db.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM public."${name}"`,
      );
      // platform_settings can only ever hold one row.
      const needed = name === "platform_settings" ? 1 : 2;
      if (result.rows[0]!.total < needed)
        sparse.push(
          `${name}: add at least ${needed} row(s) to recordsAfter["${createdBy.get(name)}"]`,
        );
    }
    expect(sparse, "tables without made-up records in src/test/migration-records.ts").toEqual([]);
  } finally {
    await db.close();
  }
}, 120_000);

// The access rules as they stand after every migration, not as any one file wrote them.
// Super admins are left out: they read across universities by design.
describe("university isolation after the whole migration history", () => {
  const id = (university: number, n: number) =>
    `${university}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const people = (u: number) => ({ student: id(u, 1), doctor: id(u, 2), admin: id(u, 3) });
  const records = (u: number) => ({
    university: id(u, 0),
    published: id(u, 10),
    draft: id(u, 11),
    attempt: id(u, 20),
    assessment: id(u, 30),
    challenge: id(u, 40),
    challengeAttempt: id(u, 50),
  });
  const universities = [
    { name: "first", own: 8, other: 9 },
    { name: "second", own: 9, other: 8 },
  ];
  let db: PGlite;

  beforeAll(async () => {
    db = await createTestDb({ extensions: { vector } });
    await applyHistory(db);
    for (const { own, other } of universities) {
      const r = records(own);
      await db.exec(
        `INSERT INTO public.universities(id,name) VALUES ('${r.university}','University ${own}')`,
      );
      for (const [role, user] of Object.entries(people(own))) {
        await db.exec(`
          INSERT INTO public.profiles(id,display_name,university_id) VALUES ('${user}','${role} ${own}','${r.university}');
          INSERT INTO public.user_roles(user_id,role) VALUES ('${user}','${role}');
        `);
      }
      const { student, doctor } = people(own);
      await db.exec(`
        INSERT INTO public.doctor_settings(doctor_id,can_view_all_students) VALUES ('${doctor}',true);
        INSERT INTO public.clinical_cases(id,title,status,university_id) VALUES
          ('${r.published}','Published','Published','${r.university}'),
          ('${r.draft}','Draft','Draft','${r.university}');
        INSERT INTO public.encounters(id,user_id,case_id,case_version,title,university_id)
          VALUES ('${r.attempt}','${student}','${r.published}',1,'Attempt','${r.university}');
        INSERT INTO public.assessment_results(id,encounter_id,submission,report)
          VALUES ('${r.assessment}','${r.attempt}','{}','{}');
        INSERT INTO public.daily_challenges(id,university_id,scheduled_date,title,objective,prompt,status,approved_by,approved_at)
          VALUES ('${r.challenge}','${r.university}',CURRENT_DATE,'Challenge','Objective','Prompt','Published','${doctor}',now());
        INSERT INTO public.daily_challenge_attempts(id,challenge_id,student_id,answer)
          VALUES ('${r.challengeAttempt}','${r.challenge}','${student}','Answer');
      `);
      // A link left over from before someone changed university must not open access.
      await db.exec(`
        INSERT INTO public.doctor_students(doctor_id,student_id)
          VALUES ('${doctor}','${people(other).student}');
      `);
    }
  }, 120_000);

  afterAll(async () => {
    await db?.close();
  });

  async function visibleTo(user: string, table: string) {
    await db.exec(
      `SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${user}',false);`,
    );
    try {
      const { rows } = await db.query<{ id: string }>(`SELECT id FROM public.${table}`);
      return rows.map((row) => row.id).sort();
    } finally {
      await db.exec("RESET ROLE;");
    }
  }

  describe.each(universities)("$name university", ({ own }) => {
    it.each(["student", "doctor", "admin"] as const)(
      "its %s reads no profiles, cases or attempts from the other",
      async (role) => {
        const user = people(own)[role];
        const r = records(own);
        const staff = role !== "student";
        // Exact lists: the other university is absent, and the rules are not just denying all.
        expect(await visibleTo(user, "profiles")).toEqual(
          staff ? Object.values(people(own)).sort() : [user],
        );
        expect(await visibleTo(user, "clinical_cases")).toEqual(
          staff ? [r.published, r.draft] : [r.published],
        );
        expect(await visibleTo(user, "encounters")).toEqual([r.attempt]);
        expect(await visibleTo(user, "assessment_results")).toEqual([r.assessment]);
        expect(await visibleTo(user, "daily_challenge_attempts")).toEqual([r.challengeAttempt]);
      },
    );
  });
});
