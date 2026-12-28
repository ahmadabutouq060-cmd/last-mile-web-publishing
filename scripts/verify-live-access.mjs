import { createClient } from "@supabase/supabase-js";
import { writeFileSync } from "node:fs";

process.loadEnvFile(".env.local");
const url = process.env.SUPABASE_URL;
const adminKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const publicKey = process.env.SUPABASE_PUBLISHABLE_KEY;
if (!url || !adminKey || !publicKey) throw new Error("Private local connection settings required.");
const admin = createClient(url, adminKey, {
  auth: { persistSession: false },
  global: {
    fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (headers.get("Authorization") === `Bearer ${adminKey}`) headers.delete("Authorization");
      headers.set("apikey", adminKey);
      return fetch(input, { ...init, headers });
    },
  },
});
const { data: attempt } = await admin
  .from("encounters")
  .select("id,user_id")
  .like("title", "[DEMO]%")
  .eq("status", "Completed")
  .order("created_at", { ascending: false })
  .limit(1)
  .single();
if (!attempt) throw new Error("Complete the synthetic student encounter first.");
const { data: profile } = await admin
  .from("profiles")
  .select("email")
  .eq("id", attempt.user_id)
  .single();
const { data: link, error } = await admin.auth.admin.generateLink({
  type: "magiclink",
  email: profile.email,
});
if (error) throw new Error("Could not prepare the authorized temporary student test session.");
const student = createClient(url, publicKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const session = await student.auth.verifyOtp({
  token_hash: link.properties.hashed_token,
  type: "magiclink",
});
if (session.error || session.data.user.id !== attempt.user_id)
  throw new Error("Student authentication failed.");
try {
  const roles = await student.from("user_roles").select("role").eq("user_id", attempt.user_id);
  if (roles.data?.some((row) => row.role !== "student"))
    throw new Error("Use an unprivileged student for access verification.");
  const results = [];
  for (const table of ["clinical_keys", "patient_facts"]) {
    const read = await student.from(table).select("case_id").limit(1);
    if (read.data?.length) throw new Error(`Student can directly read hidden ${table}.`);
    results.push({ table, hiddenFromStudent: true });
  }
  const report = await student
    .from("assessment_results")
    .select("id,score")
    .eq("encounter_id", attempt.id)
    .single();
  if (report.error || !report.data)
    throw new Error("Student cannot read their own saved assessment.");
  writeFileSync(
    "data/live-access-verification.json",
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        syntheticOnly: true,
        hiddenTables: results,
        ownAssessmentReadable: true,
      },
      null,
      2,
    ) + "\n",
  );
  console.log("Verified student isolation of hidden facts/keys and access to their own report.");
} finally {
  await student.auth.signOut({ scope: "local" });
}
