// Public identifiers verified through this project's managed Cloud control plane.
// Never add server credentials to this object or to Vite's client definitions.
export const PUBLIC_CLOUD_DEFAULTS = {
  VITE_SUPABASE_URL: "https://c--6ac61c7a-2648-4741-a411-f77246393399-prod.lovable.cloud",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_bCGhQkmDVaU5c3SPx9MZ7g_ZCYB4SBT",
  VITE_SUPABASE_PROJECT_ID: "odmpbxolfqmbtgqosrqd",
} as const;

export function cloudBuildDefines(
  runtime: Record<string, string | undefined>,
  file: Record<string, string | undefined>,
) {
  const define: Record<string, string> = {};
  const mismatchedKeys: string[] = [];
  for (const [key, expected] of Object.entries(PUBLIC_CLOUD_DEFAULTS)) {
    const supplied = runtime[key] || file[key];
    if (!supplied) define[`import.meta.env.${key}`] = JSON.stringify(expected);
    else if (supplied !== expected) mismatchedKeys.push(key);
  }
  if (mismatchedKeys.length > 0) {
    // Report setting names only because an override may contain a secret.
    const subject = mismatchedKeys.join(", ");
    const verb = mismatchedKeys.length === 1 ? "does" : "do";
    throw new Error(
      `${subject} ${verb} not match this project's verified managed Lovable Cloud connection. Remove the mismatched overrides to use the built-in public settings.`,
    );
  }
  return define;
}
