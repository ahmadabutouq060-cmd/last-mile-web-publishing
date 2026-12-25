import { existsSync } from "node:fs";

for (const path of [".env.local", ".env"]) if (existsSync(path)) process.loadEnvFile(path);
const names = [
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "LOVABLE_API_KEY",
  "APP_URL",
];
let missing = false;
for (const name of names) {
  const present = Boolean(process.env[name]?.trim());
  if (!present) missing = true;
  console.log(`${name}: ${present ? "configured" : "missing"}`);
}
console.log(
  "Presence checks only; credentials, provider access and database permissions are not tested.",
);
if (missing) process.exitCode = 1;
