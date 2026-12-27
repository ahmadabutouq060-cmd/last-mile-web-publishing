import { describe, expect, it } from "vitest";
import { cloudBuildDefines, PUBLIC_CLOUD_DEFAULTS } from "@/lib/cloud-build-config";

describe("managed Cloud build identity", () => {
  it("provides all public connection values without a local environment file", () => {
    const definitions = cloudBuildDefines({}, {});
    for (const [key, expected] of Object.entries(PUBLIC_CLOUD_DEFAULTS)) {
      expect(JSON.parse(definitions[`import.meta.env.${key}`]!)).toBe(expected);
    }
    expect(Object.keys(definitions)).toHaveLength(3);
  });
  it("accepts only the verified managed public connection", () => {
    expect(cloudBuildDefines(PUBLIC_CLOUD_DEFAULTS, {})).toEqual({});
    expect(cloudBuildDefines({}, PUBLIC_CLOUD_DEFAULTS)).toEqual({});
  });
  it("stops mismatched builds without printing the supplied value", () => {
    for (const key of Object.keys(PUBLIC_CLOUD_DEFAULTS)) {
      expect(() => cloudBuildDefines({ [key]: "untrusted-value" }, {})).toThrow(
        `${key} does not match`,
      );
      try {
        cloudBuildDefines({}, { [key]: "untrusted-value" });
      } catch (error) {
        expect(String(error)).not.toContain("untrusted-value");
      }
    }
  });

  it("reports every mismatched public setting in one error", () => {
    const resolveDefines = () =>
      cloudBuildDefines(
        { VITE_SUPABASE_URL: "wrong-url", VITE_SUPABASE_PROJECT_ID: "wrong-id" },
        { VITE_SUPABASE_PUBLISHABLE_KEY: "wrong-key" },
      );

    expect(resolveDefines).toThrow(
      /^VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, VITE_SUPABASE_PROJECT_ID do not match/,
    );
    expect(resolveDefines).not.toThrow(/wrong-(url|id|key)/);
  });
});
