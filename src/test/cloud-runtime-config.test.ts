import { describe, expect, it } from "vitest";
import { PUBLIC_CLOUD_DEFAULTS } from "@/lib/cloud-build-config";
import { configureNetlifyCloud } from "@/lib/cloud-runtime-config.server";

describe("Netlify Supabase runtime configuration", () => {
  it("supplies the verified public settings when Functions has no overrides", () => {
    const env: NodeJS.ProcessEnv = {};

    configureNetlifyCloud(env);

    expect(env["SUPABASE_URL"] === PUBLIC_CLOUD_DEFAULTS.VITE_SUPABASE_URL).toBe(true);
    expect(
      env["SUPABASE_PUBLISHABLE_KEY"] === PUBLIC_CLOUD_DEFAULTS.VITE_SUPABASE_PUBLISHABLE_KEY,
    ).toBe(true);
    expect(env["SUPABASE_SERVICE_ROLE_KEY"]).toBeUndefined();
  });

  it("accepts matching aliases and preserves the server credential", () => {
    const env = {
      SUPABASE_URL: PUBLIC_CLOUD_DEFAULTS.VITE_SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY: PUBLIC_CLOUD_DEFAULTS.VITE_SUPABASE_PUBLISHABLE_KEY,
      SUPABASE_SERVICE_ROLE_KEY: "test-service-role",
    };

    configureNetlifyCloud(env);

    expect(env.SUPABASE_SERVICE_ROLE_KEY).toBe("test-service-role");
  });

  it("rejects conflicting Functions aliases without exposing their values", () => {
    const env = { SUPABASE_URL: "wrong-url", SUPABASE_PUBLISHABLE_KEY: "wrong-key" };

    expect(() => configureNetlifyCloud(env)).toThrow(/SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY\.$/);
    expect(() => configureNetlifyCloud(env)).not.toThrow(/wrong-(url|key)/);
    expect(env).toEqual({ SUPABASE_URL: "wrong-url", SUPABASE_PUBLISHABLE_KEY: "wrong-key" });
  });
});
