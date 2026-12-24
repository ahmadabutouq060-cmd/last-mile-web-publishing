import { describe, expect, it } from "vitest";
import { canonicalAppOrigin } from "@/lib/app-url.server";

describe("canonicalAppOrigin", () => {
  it("uses the configured canonical HTTPS origin instead of the request host", () => {
    expect(
      canonicalAppOrigin("https://dentbridge.example/", "https://untrusted.example/path"),
    ).toBe("https://dentbridge.example");
  });

  it("allows a loopback request origin only when local development is explicitly enabled", () => {
    expect(canonicalAppOrigin(undefined, "http://localhost:5173/", true)).toBe(
      "http://localhost:5173",
    );
    expect(() => canonicalAppOrigin(undefined, "http://localhost:5173/")).toThrow(
      "APP_URL must be configured",
    );
    expect(() => canonicalAppOrigin(undefined, "https://untrusted.example/")).toThrow(
      "APP_URL must be configured",
    );
  });

  it("rejects a configured loopback origin outside local development", () => {
    expect(() => canonicalAppOrigin("http://localhost:5173")).toThrow();
    expect(() => canonicalAppOrigin("https://localhost:5173")).toThrow();
    expect(canonicalAppOrigin("http://localhost:5173", undefined, true)).toBe(
      "http://localhost:5173",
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
