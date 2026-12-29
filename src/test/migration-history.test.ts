// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { recordsAfter } from "./migration-records";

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

async function run(db: PGlite, label: string, sql: string) {
  try {
    await db.exec(sql);
  } catch (error) {
    throw new Error(`${label} failed: ${(error as Error).message}`, { cause: error });
  }
}

it("applies the whole migration history in order over existing records", async () => {
  // A misspelt or renamed key would otherwise skip its records without failing.
  expect(tags).toEqual(expect.arrayContaining(Object.keys(recordsAfter)));
  const lastRecords = tags.filter((tag) => tag in recordsAfter).at(-1);
  const db = new PGlite({ extensions: { vector } });
  try {
    await db.exec(platform);
    for (const tag of tags) {
      await run(db, `Migration ${tag}.sql`, readFileSync(`${folder}/${tag}.sql`, "utf8"));
      const records = recordsAfter[tag];
      if (!records) continue;
      await run(db, `Adding records after ${tag}.sql`, records);
      if (tag !== lastRecords) continue;
      // Every table that exists by now must have records for later migrations to meet.
      const { rows } = await db.query<{ name: string }>(
        "SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public'",
      );
      const sparse: string[] = [];
      for (const { name } of rows) {
        const result = await db.query<{ total: number }>(
          `SELECT count(*)::int AS total FROM public."${name}"`,
        );
        // platform_settings can only ever hold one row.
        if (result.rows[0]!.total < (name === "platform_settings" ? 1 : 2)) sparse.push(name);
      }
      expect(sparse, "tables without representative records").toEqual([]);
    }
  } finally {
    await db.close();
  }
}, 120_000);
