import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  google: vi.fn(),
  password: vi.fn(),
  broker: vi.fn(),
  search: {} as Record<string, string>,
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options, useSearch: () => mocks.search }),
  Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
  useNavigate: () => vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signInWithOAuth: mocks.google, signInWithPassword: mocks.password } },
}));
vi.mock("@/integrations/lovable", () => ({ lovable: { auth: { signInWithOAuth: mocks.broker } } }));
vi.mock("@/hooks/use-clinical-auth", () => ({
  useClinicalAuth: () => ({ user: null, account: null, accountError: null, loading: false }),
}));
vi.mock("@/components/clinical-shell", () => ({ LanguageToggle: () => null }));
vi.mock("@/components/site-links", () => ({ SiteLinks: () => null }));

import { PUBLIC_CLOUD_DEFAULTS } from "@/lib/cloud-build-config";
import { MANAGED_PROJECT_ID, usesLovableBroker } from "@/lib/google-sign-in";
import { Route as CallbackRoute } from "@/routes/auth.callback";
import { Route as LoginRoute } from "@/routes/login";

const Login = LoginRoute.options.component as ComponentType;
const Callback = CallbackRoute.options.component as ComponentType;
const callbackUrl = `${window.location.origin}/auth/callback`;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.search = {};
  mocks.google.mockResolvedValue({ error: null });
  mocks.password.mockResolvedValue({ error: null });
  mocks.broker.mockResolvedValue({ error: null, redirected: true });
  vi.stubEnv("VITE_GOOGLE_AUTH_ENABLED", "true");
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  window.history.replaceState(null, "", "/");
});

const clickGoogle = () =>
  fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));

describe("Google sign-in routing", () => {
  it("uses the broker only for the managed backend on Lovable hosting", () => {
    expect(MANAGED_PROJECT_ID).toBe(PUBLIC_CLOUD_DEFAULTS.VITE_SUPABASE_PROJECT_ID);
    expect(usesLovableBroker(MANAGED_PROJECT_ID, "app.lovable.app")).toBe(true);
    expect(usesLovableBroker(MANAGED_PROJECT_ID, "clinic.example.edu")).toBe(true);
    expect(usesLovableBroker(MANAGED_PROJECT_ID, "app.replit.app")).toBe(false);
    expect(usesLovableBroker("kznzkzoaptslgjzaccqj", "app.replit.app")).toBe(false);
    expect(usesLovableBroker("kznzkzoaptslgjzaccqj", "clinic.example.edu")).toBe(false);
  });

  it("asks Supabase directly for an external backend", async () => {
    vi.stubEnv("VITE_SUPABASE_PROJECT_ID", "kznzkzoaptslgjzaccqj");
    render(<Login />);
    clickGoogle();
    await waitFor(() =>
      expect(mocks.google).toHaveBeenCalledWith({
        provider: "google",
        options: { redirectTo: callbackUrl },
      }),
    );
    expect(mocks.broker).not.toHaveBeenCalled();
  });

  it("keeps the Lovable broker for managed hosting", async () => {
    vi.stubEnv("VITE_SUPABASE_PROJECT_ID", MANAGED_PROJECT_ID);
    render(<Login />);
    clickGoogle();
    await waitFor(() =>
      expect(mocks.broker).toHaveBeenCalledWith("google", { redirect_uri: callbackUrl }),
    );
    expect(mocks.google).not.toHaveBeenCalled();
  });
});

describe("sign-in redirect errors", () => {
  it.each([
    ["?error=access_denied&error_description=Call+this+number", "cancelled or refused"],
    ["#error=server_error&error_code=unexpected_failure", "did not complete"],
  ])("shows fixed wording on the callback for %s", async (suffix, expected) => {
    window.history.replaceState(null, "", `/auth/callback${suffix}`);
    render(<Callback />);
    expect((await screen.findByRole("alert")).textContent).toContain(expected);
    expect(document.body.textContent).not.toContain("Call this number");
    expect(document.body.textContent).not.toContain("Your email is verified");
  });

  it("never shows address-bar text on the login page", () => {
    mocks.search = { error: "access_denied", error_description: "Call this number" };
    render(<Login />);
    expect(screen.getByRole("alert").textContent).toContain("cancelled or refused");
    expect(document.body.textContent).not.toContain("Call this number");
  });
});

describe("password sign-in", () => {
  it("still sends the normalised email and unchanged password", async () => {
    render(<Login />);
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "Student@Example.TEST" },
    });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Pass word 123" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() =>
      expect(mocks.password).toHaveBeenCalledWith({
        email: "student@example.test",
        password: "Pass word 123",
      }),
    );
    expect(mocks.google).not.toHaveBeenCalled();
  });
});
