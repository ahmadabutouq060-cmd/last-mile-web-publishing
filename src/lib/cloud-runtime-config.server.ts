import { PUBLIC_CLOUD_DEFAULTS } from "./cloud-build-config";

const publicSettings = {
  SUPABASE_URL: PUBLIC_CLOUD_DEFAULTS.VITE_SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY: PUBLIC_CLOUD_DEFAULTS.VITE_SUPABASE_PUBLISHABLE_KEY,
};

export function configureNetlifyCloud(env: NodeJS.ProcessEnv) {
  const mismatched = Object.entries(publicSettings)
    .filter(([name, expected]) => env[name] && env[name] !== expected)
    .map(([name]) => name);
  if (mismatched.length) {
    throw new Error(
      `Netlify Functions settings do not match DentBridge's verified Lovable Cloud connection: ${mismatched.join(", ")}.`,
    );
  }

  // Set the public aliases before TanStack Start loads the authentication and account handlers.
  Object.assign(env, publicSettings);
}
