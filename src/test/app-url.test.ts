import { describe, expect, it } from "vitest";
import { canonicalAppOrigin } from "@/lib/app-url.server";

describe("canonicalAppOrigin", () => {
  it("uses the configured canonical HTTPS origin instead of the request host", () => {
    expect(
      canonicalAppOrigin("https://dentbridge.example/", "https://untrusted.example/path"),
    ).toBe("https://dentbridge.example");
  });

  it("allows a loopback request origin for local development only", () => {
    expect(canonicalAppOrigin(undefined, "http://localhost:5173/")).toBe("http://localhost:5173");
    expect(() => canonicalAppOrigin(undefined, "https://untrusted.example/")).toThrow(
      "APP_URL must be configured",
    );
  });

  it.each([
    "http://dentbridge.example",
    "https://dentbridge.example/other-path",
    "https://user:password@dentbridge.example",
    "https://dentbridge.example/?next=https://attacker.example",
  ])("rejects unsafe configured origin %s", (value) => {
    expect(() => canonicalAppOrigin(value)).toThrow();
  });
});
