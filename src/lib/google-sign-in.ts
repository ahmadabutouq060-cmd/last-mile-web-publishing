import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";

// The managed Lovable Cloud project (see cloud-build-config.ts). Repeated here because importing
// that module would put a second backend address and key into the browser build.
export const MANAGED_PROJECT_ID = "odmpbxolfqmbtgqosrqd";
const EXTERNAL_HOSTS = ["replit.app", "replit.dev", "netlify.app", "vercel.app"];

/** Lovable's broker (/~oauth/initiate) exists only on Lovable hosting with its managed backend. */
export function usesLovableBroker(projectId: string | undefined, hostname: string): boolean {
  return (
    projectId === MANAGED_PROJECT_ID && !EXTERNAL_HOSTS.some((h) => hostname.endsWith(`.${h}`))
  );
}

/** Starts Google sign-in and returns through /auth/callback on the current origin. */
export async function startGoogleSignIn(): Promise<{ error: Error | null }> {
  const redirectTo = `${window.location.origin}/auth/callback`;
  if (usesLovableBroker(import.meta.env["VITE_SUPABASE_PROJECT_ID"], window.location.hostname)) {
    const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: redirectTo });
    return { error: result.error ?? null };
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo },
  });
  return { error };
}
