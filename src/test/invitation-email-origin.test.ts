import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getRequest: vi.fn(),
  inviteUserByEmail: vi.fn(),
}));

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { auth: { admin: { inviteUserByEmail: mocks.inviteUserByEmail } } },
}));
vi.mock("@tanstack/react-start/server", () => ({ getRequest: mocks.getRequest }));

import { sendInvitationEmail } from "@/lib/invitation-email.server";

describe("invitation email redirect origin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("APP_URL", "");
    vi.stubEnv("NODE_ENV", "production");
    mocks.getRequest.mockReturnValue({ url: "http://localhost:5173/invite" });
    mocks.inviteUserByEmail.mockResolvedValue({ data: { user: { id: "user-a" } }, error: null });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it.each(["production", "test", "staging"])(
    "rejects a localhost request origin when NODE_ENV is %s",
    async (environment) => {
      vi.stubEnv("NODE_ENV", environment);

      await expect(sendInvitationEmail("doctor@example.test")).resolves.toEqual({
        sent: false,
        reason: "unavailable",
      });
      expect(mocks.inviteUserByEmail).not.toHaveBeenCalled();
    },
  );

  it("rejects a configured localhost APP_URL outside development", async () => {
    vi.stubEnv("APP_URL", "http://localhost:5173");

    await expect(sendInvitationEmail("doctor@example.test")).resolves.toEqual({
      sent: false,
      reason: "unavailable",
    });
    expect(mocks.inviteUserByEmail).not.toHaveBeenCalled();
  });

  it("uses the canonical HTTPS APP_URL in production, ignoring the request host", async () => {
    vi.stubEnv("APP_URL", "https://dentbridge.example/");
    mocks.getRequest.mockReturnValue({ url: "https://attacker.example/invite" });

    await expect(sendInvitationEmail("doctor@example.test")).resolves.toEqual({
      sent: true,
      reason: "",
    });
    expect(mocks.getRequest).not.toHaveBeenCalled();
    expect(mocks.inviteUserByEmail).toHaveBeenCalledWith("doctor@example.test", {
      redirectTo: "https://dentbridge.example/reset-password",
    });
  });

  it("allows the loopback request origin only in development", async () => {
    vi.stubEnv("NODE_ENV", "development");

    await expect(sendInvitationEmail("doctor@example.test")).resolves.toEqual({
      sent: true,
      reason: "",
    });
    expect(mocks.inviteUserByEmail).toHaveBeenCalledWith("doctor@example.test", {
      redirectTo: "http://localhost:5173/reset-password",
    });
  });
});
