// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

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

it("applies the whole migration history in order to an empty database", async () => {
  const db = new PGlite({ extensions: { vector } });
  try {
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
  } finally {
    await db.close();
  }
}, 120_000);
