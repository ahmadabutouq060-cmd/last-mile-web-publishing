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
});
