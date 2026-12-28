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
  const project = "kznzkzoaptslgjzaccqj";
  const url = `https://${project}.supabase.co`;
  const publicSetting = (name: string) => runtime[name] || file[name];
  if (
    runtime["DENTBRIDGE_BACKEND"] === "asu-supabase" ||
    publicSetting("VITE_SUPABASE_URL") === url
  ) {
    const key = publicSetting("VITE_SUPABASE_PUBLISHABLE_KEY");
    if (
      publicSetting("VITE_SUPABASE_URL") !== url ||
      runtime["SUPABASE_URL"] !== url ||
      !key?.startsWith("sb_publishable_") ||
      runtime["SUPABASE_PUBLISHABLE_KEY"] !== key ||
      (publicSetting("VITE_SUPABASE_PROJECT_ID") &&
        publicSetting("VITE_SUPABASE_PROJECT_ID") !== project)
    ) {
      throw new Error(
        "ASU Supabase requires matching browser and server project settings and a publishable key.",
      );
    }
    return {
      "import.meta.env.VITE_SUPABASE_PROJECT_ID": JSON.stringify(project),
      "import.meta.env.VITE_GOOGLE_AUTH_ENABLED": JSON.stringify("true"),
    };
  }

  const define: Record<string, string> = {};
  for (const [key, expected] of Object.entries(PUBLIC_CLOUD_DEFAULTS)) {
    const supplied = runtime[key] || file[key];
    if (supplied && supplied !== expected) {
      // Name the setting, never echo a potentially secret supplied value.
      throw new Error(
        `${key} does not match this project's verified managed Lovable Cloud connection. Build stopped; no backend was changed.`,
      );
    }
    if (!supplied) define[`import.meta.env.${key}`] = JSON.stringify(expected);
  }
  // Google is enabled on the verified managed Cloud provider. Keep this public UI flag
  // independent of the optional external-deployment branch above.
  define["import.meta.env.VITE_GOOGLE_AUTH_ENABLED"] = JSON.stringify("true");
  return define;
}
