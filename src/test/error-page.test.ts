import { describe, expect, it } from "vitest";

import { renderErrorPage } from "@/lib/error-page";

describe("renderErrorPage", () => {
  it("shows a safe Supabase setup diagnostic for missing public connection settings", () => {
    const html = renderErrorPage(
      new Error(
        "Missing Supabase environment variable(s): SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY. Connect Supabase in Lovable Cloud.",
      ),
    );

    expect(html).toContain("missing its Supabase connection settings");
    expect(html).toContain("connect the intended Supabase project in Lovable Cloud");
    expect(html).toContain("service credentials must never be placed in the browser");
    expect(html).not.toContain("SUPABASE_PUBLISHABLE_KEY");
  });

  it("does not expose service credentials or exception details", () => {
    const html = renderErrorPage(new Error("SUPABASE_SERVICE_ROLE_KEY=private-secret-value"));

    expect(html).toContain("Something went wrong on our end");
    expect(html).not.toContain("private-secret-value");
    expect(html).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });
});
