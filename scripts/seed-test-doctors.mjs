// Provision two confirmed test doctor accounts in Supabase / Lovable Cloud.
// Usage (NEVER hardcode passwords in git; pass via environment variables):
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
//   DOCTOR_1_PASSWORD='...' DOCTOR_2_PASSWORD='...' \
//   DOCTOR_UNIVERSITY_ID=22222222-2222-4222-8222-222222222222 \
//   node scripts/seed-test-doctors.mjs
//
// WARNING: Delete or rotate these test accounts before any public/production launch.

import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

// Local-only fallback for ignored .env.local. Existing process variables win.
try {
  const localEnv = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
  for (const line of localEnv.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match || process.env[match[1]]) continue;
    const raw = match[2].replace(/^(['"])(.*)\1$/, "$2");
    process.env[match[1]] = raw;
  }
} catch {
  // Environment variables are also supported directly; a missing local file is normal.
}

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const UNIVERSITY_ID = process.env.DOCTOR_UNIVERSITY_ID || "22222222-2222-4222-8222-222222222222";
const DOCTOR_1_PASSWORD = process.env.DOCTOR_1_PASSWORD;
const DOCTOR_2_PASSWORD = process.env.DOCTOR_2_PASSWORD;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Missing required env vars: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}
if (!DOCTOR_1_PASSWORD || !DOCTOR_2_PASSWORD) {
  console.error("Missing required env vars: DOCTOR_1_PASSWORD and DOCTOR_2_PASSWORD.");
  process.exit(1);
}
if (DOCTOR_1_PASSWORD.length < 8 || DOCTOR_2_PASSWORD.length < 8) {
  console.error("Doctor passwords must be at least 8 characters.");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const DOCTORS = [
  {
    email: "dr.tariq@dentbridge.test",
    name: "Dr. Tariq Al-Mansoor",
    password: DOCTOR_1_PASSWORD,
  },
  {
    email: "dr.lina@dentbridge.test",
    name: "Dr. Lina Haddad",
    password: DOCTOR_2_PASSWORD,
  },
];

async function findUserByEmail(email) {
  let page = 1;
  while (page <= 20) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Failed to list auth users: ${error.message}`);
    const hit = data.users.find((u) => (u.email || "").toLowerCase() === email.toLowerCase());
    if (hit) return hit;
    if (data.users.length < 200) return null;
    page += 1;
  }
  return null;
}

async function ensureDoctor(doc) {
  let user = await findUserByEmail(doc.email);
  if (user) {
    const { data, error } = await supabase.auth.admin.updateUserById(user.id, {
      password: doc.password,
      email_confirm: true,
      user_metadata: { ...(user.user_metadata ?? {}), name: doc.name },
    });
    if (error) throw new Error(`Failed updating auth user ${doc.email}: ${error.message}`);
    user = data.user;
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email: doc.email,
      password: doc.password,
      email_confirm: true,
      user_metadata: { name: doc.name },
    });
    if (error) throw new Error(`Failed creating auth user ${doc.email}: ${error.message}`);
    user = data.user;
  }

  const userId = user.id;

  const { error: profileErr } = await supabase.from("profiles").upsert(
    {
      id: userId,
      email: doc.email,
      display_name: doc.name,
      status: "active",
      university_id: UNIVERSITY_ID,
    },
    { onConflict: "id" },
  );
  if (profileErr)
    throw new Error(`Failed upserting profile for ${doc.email}: ${profileErr.message}`);

  const { error: roleErr } = await supabase
    .from("user_roles")
    .upsert({ user_id: userId, role: "doctor" }, { onConflict: "user_id,role" });
  if (roleErr) throw new Error(`Failed upserting doctor role for ${doc.email}: ${roleErr.message}`);

  const { error: removeStudentErr } = await supabase
    .from("user_roles")
    .delete()
    .eq("user_id", userId)
    .eq("role", "student");
  if (removeStudentErr) {
    throw new Error(`Failed removing student role for ${doc.email}: ${removeStudentErr.message}`);
  }

  const { error: settingsErr } = await supabase.from("doctor_settings").upsert(
    {
      doctor_id: userId,
      can_publish_cases: true,
      can_view_all_students: false,
      can_review_assessments: true,
    },
    { onConflict: "doctor_id" },
  );
  if (settingsErr) {
    throw new Error(`Failed upserting doctor_settings for ${doc.email}: ${settingsErr.message}`);
  }

  console.log(
    JSON.stringify({
      id: userId,
      email: doc.email,
      display_name: doc.name,
      role: "doctor",
      university_id: UNIVERSITY_ID,
      can_publish_cases: true,
      status: "active",
    }),
  );
}

const { data: uni, error: uniErr } = await supabase
  .from("universities")
  .select("id,name")
  .eq("id", UNIVERSITY_ID)
  .maybeSingle();
if (uniErr || !uni) {
  console.error(`University ${UNIVERSITY_ID} not found in public.universities.`);
  process.exit(1);
}

for (const doc of DOCTORS) {
  await ensureDoctor(doc);
}
console.log(`Provisioned 2 test doctors for ${uni.name} (${uni.id}).`);
