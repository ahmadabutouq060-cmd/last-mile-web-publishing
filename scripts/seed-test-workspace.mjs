// Creates only the two named QA identities in an explicitly selected existing test university.
// Default: dry run. Never prints secrets or resets existing users' passwords.
import { createClient } from "@supabase/supabase-js";
import { existsSync } from "node:fs";

for (const path of [".env.local", ".env"]) if (existsSync(path)) process.loadEnvFile(path);
const tag = "dentbridge-qa-20261225";
const accounts = [
  {
    email: process.env.TEST_STUDENT_EMAIL?.trim().toLowerCase(),
    name: "QA Student / طالب تجريبي",
    role: "student",
    password: process.env.TEST_STUDENT_PASSWORD,
  },
  {
    email: process.env.TEST_DOCTOR_EMAIL?.trim().toLowerCase(),
    name: "QA Doctor / دكتور تجريبي",
    role: "doctor",
    password: process.env.TEST_DOCTOR_PASSWORD,
  },
];
const apply = process.argv.includes("--apply");
if (!apply) {
  console.log(
    JSON.stringify(
      {
        mode: "dry-run",
        creates: accounts.map(({ email, role }) => ({ email, role })),
        university: process.env.TEST_UNIVERSITY_ID ?? "not selected",
        liveAccountsCreated: false,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}
for (const name of [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "TEST_UNIVERSITY_ID",
  "TEST_STUDENT_EMAIL",
  "TEST_DOCTOR_EMAIL",
  "TEST_STUDENT_PASSWORD",
  "TEST_DOCTOR_PASSWORD",
])
  if (!process.env[name])
    throw new Error(
      `Missing ${name}. Configure locally or in server Secrets; never paste values into chat or git.`,
    );
if (
  accounts.some(
    ({ email }) =>
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email) ||
      /\.(test|invalid|localhost|example)$/iu.test(email),
  )
)
  throw new Error(
    "Use real email addresses you control. Lovable rejects reserved placeholder domains.",
  );
if (accounts[0].email === accounts[1].email)
  throw new Error("Use distinct student and doctor addresses.");
if (accounts.some(({ password }) => password.length < 16))
  throw new Error("Use separate test passwords of at least 16 characters.");
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const universityId = process.env.TEST_UNIVERSITY_ID;
const checked = (result, label) => {
  if (result.error)
    throw new Error(
      `${label} failed. Stop and inspect backend permissions; no credentials are logged.`,
    );
  return result.data;
};
const university = checked(
  await db.from("universities").select("id,name").eq("id", universityId).maybeSingle(),
  "University lookup",
);
if (!university || !/test|testing|تجريب/i.test(university.name))
  throw new Error(
    "Select an existing clearly named test university. No university is created or renamed by this script.",
  );
async function find(email) {
  for (let page = 1; page <= 100; page++) {
    const data = checked(await db.auth.admin.listUsers({ page, perPage: 200 }), "Account lookup");
    const user = data.users.find((u) => u.email?.toLowerCase() === email);
    if (user) return user;
    if (data.users.length < 200) return null;
  }
  throw new Error("Account lookup limit reached. No duplicate account was created.");
}
// Preflight both identities before writing either one.
for (const account of accounts) {
  account.existing = await find(account.email);
  if (account.existing && account.existing.user_metadata?.dentbridge_test_tag !== tag)
    throw new Error("A matching identity exists without this test marker. It will not be changed.");
  if (account.existing) {
    const profile = checked(
      await db.from("profiles").select("university_id").eq("id", account.existing.id).maybeSingle(),
      "Profile preflight",
    );
    if (profile && profile.university_id !== universityId)
      throw new Error("Existing QA identity belongs to a different university.");
  }
}
for (const account of accounts) {
  const user =
    account.existing ??
    checked(
      await db.auth.admin.createUser({
        email: account.email,
        password: account.password,
        email_confirm: true,
        user_metadata: { name: account.name, dentbridge_test_tag: tag },
      }),
      "Account creation",
    ).user;
  account.id = user.id;
  checked(
    await db.from("profiles").upsert(
      {
        id: user.id,
        email: account.email,
        display_name: account.name,
        status: "active",
        university_id: universityId,
      },
      { onConflict: "id" },
    ),
    "Test profile",
  );
  checked(
    await db
      .from("user_roles")
      .upsert(
        { user_id: user.id, role: account.role },
        { onConflict: "user_id,role", ignoreDuplicates: true },
      ),
    "Test role",
  );
  if (account.role === "doctor") {
    checked(
      await db.from("user_roles").delete().eq("user_id", user.id).eq("role", "student"),
      "Replace test student role",
    );
    checked(
      await db.from("doctor_settings").upsert(
        {
          doctor_id: user.id,
          can_publish_cases: true,
          can_review_assessments: true,
          can_view_all_students: false,
        },
        { onConflict: "doctor_id" },
      ),
      "Test doctor settings",
    );
  }
  console.log(
    `${account.role}: ${account.email} (${account.existing ? "reused; password unchanged" : "created and confirmed"})`,
  );
}
const [student, doctor] = accounts;
const links = checked(
  await db
    .from("doctor_students")
    .select("id")
    .eq("doctor_id", doctor.id)
    .eq("student_id", student.id)
    .is("ended_at", null),
  "Test assignment lookup",
);
if (!links.length)
  checked(
    await db
      .from("doctor_students")
      .insert({ doctor_id: doctor.id, student_id: student.id, note: tag }),
    "Test assignment",
  );
checked(
  await db.from("audit_logs").insert({
    actor_id: null,
    action: "testing.workspace_seeded",
    target_type: "university",
    target_id: universityId,
    target_label: university.name,
    notes: tag,
  }),
  "Test audit entry",
);
console.log(
  "QA accounts and doctor/student link ready. Sign in as the doctor and use the existing starter-case action. Nothing was published and no grades were fabricated.",
);
