// Offline regression probe: an isolated in-memory PostgreSQL only, never the hosted database.
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";

const doctor = "11111111-1111-4111-8111-111111111111";
const student = "22222222-2222-4222-8222-222222222222";
const university = "33333333-3333-4333-8333-333333333333";
const group = "44444444-4444-4444-8444-444444444444";
const fixture = await readFile("src/test/selected-security-policies.test.ts", "utf8");
const template = fixture.match(/await db\.exec\(`([\s\S]*?)`\);/u)?.[1];
if (!template) throw new Error("The isolated test fixture changed; update this probe before use.");
const values = { doctor, student, university, group };
const sql = template.replace(/\$\{(doctor|student|university|group)\}/gu, (_, key) => values[key]);
const db = new PGlite();
try {
  await db.exec(sql);
  for (const name of [
    "0003_fix_selected_access_and_assistant_findings.sql",
    "0004_keep_specialty_preferences_private.sql",
    "0005_restrict_assistant_reply_writes.sql",
  ])
    await db.exec(await readFile(`drizzle/migrations/${name}`, "utf8"));
  // The existing admin move operation preserves old links. Reproduce that stale-link state.
  await db.exec(
    `UPDATE profiles SET university_id='55555555-5555-4555-8555-555555555555' WHERE id='${student}';`,
  );
  await db.exec(
    `SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${doctor}',false);`,
  );
  const rows = (await db.query(`SELECT id FROM profiles WHERE id='${student}'`)).rows;
  await db.exec("RESET ROLE;");
  const exposed = rows.length > 0;
  console.log(
    JSON.stringify(
      {
        scope: "offline PGlite reproduction of repository policies; not live Supabase",
        check:
          "doctor must not read a student moved to another university through stale direct/group relationships",
        passed: !exposed,
        crossUniversityRowsVisible: rows.length,
        requiredAction: exposed
          ? "Lovable-managed RLS repair and staging validation; see SECURITY_AUDIT.md"
          : null,
      },
      null,
      2,
    ),
  );
  if (exposed) process.exitCode = 1;
} finally {
  await db.close();
}
