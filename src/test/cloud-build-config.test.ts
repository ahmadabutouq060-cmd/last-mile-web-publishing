import { describe, expect, it } from "vitest";
import { cloudBuildDefines, PUBLIC_CLOUD_DEFAULTS } from "@/lib/cloud-build-config";

describe("managed Cloud build identity", () => {
  it("enables Google for the explicit ASU backend with matching public settings", () => {
    const url = "https://kznzkzoaptslgjzaccqj.supabase.co";
    const key = "sb_publishable_test_only";
    const runtime = {
      DENTBRIDGE_BACKEND: "asu-supabase",
      SUPABASE_URL: url,
      SUPABASE_PUBLISHABLE_KEY: key,
    };
    const browser = { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key };
    expect(cloudBuildDefines(runtime, browser)["import.meta.env.VITE_GOOGLE_AUTH_ENABLED"]).toBe(
      JSON.stringify("true"),
    );
    expect(
      cloudBuildDefines({ SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key }, browser)[
        "import.meta.env.VITE_GOOGLE_AUTH_ENABLED"
      ],
    ).toBe(JSON.stringify("true"));
    expect(() =>
      cloudBuildDefines({ ...runtime, SUPABASE_URL: "https://wrong.example" }, browser),
    ).toThrow("matching browser and server project settings");
  });

  it("provides all public connection values without a local environment file", () => {
    const definitions = cloudBuildDefines({}, {});
    for (const [key, expected] of Object.entries(PUBLIC_CLOUD_DEFAULTS)) {
      expect(JSON.parse(definitions[`import.meta.env.${key}`]!)).toBe(expected);
    }
    expect(definitions["import.meta.env.VITE_GOOGLE_AUTH_ENABLED"]).toBe(JSON.stringify("true"));
    expect(Object.keys(definitions)).toHaveLength(4);
  });
  it("accepts only the verified managed public connection", () => {
    const google = { "import.meta.env.VITE_GOOGLE_AUTH_ENABLED": JSON.stringify("true") };
    expect(cloudBuildDefines(PUBLIC_CLOUD_DEFAULTS, {})).toEqual(google);
    expect(cloudBuildDefines({}, PUBLIC_CLOUD_DEFAULTS)).toEqual(google);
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
});
