import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  generateImage: vi.fn(),
  mediaUrl: vi.fn(),
  requireClinician: vi.fn(),
}));

vi.mock("@lovable.dev/ai-gateway", () => ({ generateImage: mocks.generateImage }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));
vi.mock("@/lib/account.server", () => ({
  mediaUrl: mocks.mediaUrl,
  requireClinician: mocks.requireClinician,
}));
vi.mock("@/lib/provision.server", () => ({ audit: vi.fn() }));
vi.mock("@/lib/clinical-ai.server", () => ({
  AiError: class AiError extends Error {},
  draftJson: vi.fn(),
}));

import { generatePatientPortrait } from "@/lib/casework.server";

const onePixelPng =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/d9sAAAAASUVORK5CYII=";

function context(upload = vi.fn().mockResolvedValue({ error: null })) {
  return {
    upload,
    ctx: {
      userId: "doctor-a",
      supabase: { storage: { from: vi.fn(() => ({ upload })) } },
    } as never,
  };
}

describe("generatePatientPortrait", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireClinician.mockResolvedValue("university-a");
    mocks.mediaUrl.mockResolvedValue("https://private.example/signed-portrait");
    mocks.generateImage.mockResolvedValue({ data: [{ b64_json: onePixelPng }] });
  });

  it("requires a clinician before calling the image provider", async () => {
    mocks.requireClinician.mockRejectedValue(new Error("Doctor access required"));
    const { ctx, upload } = context();

    await expect(generatePatientPortrait(ctx, { age: 35, sex: "female" })).rejects.toThrow(
      "Doctor access required",
    );
    expect(mocks.generateImage).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it("uploads a bounded synthetic PNG under the doctor's university and returns a signed URL", async () => {
    const { ctx, upload } = context();

    const result = await generatePatientPortrait(ctx, { age: 35, sex: "female" });

    expect(result).toMatchObject({
      path: expect.stringMatching(/^university-a\/[0-9a-f-]+\.png$/i),
      url: "https://private.example/signed-portrait",
    });
    expect(mocks.generateImage.mock.calls[0]?.[0]?.prompt).not.toContain("patient name");
    expect(upload).toHaveBeenCalledWith(result.path, expect.any(Uint8Array), {
      contentType: "image/png",
      upsert: false,
    });
    expect(mocks.mediaUrl).toHaveBeenCalledWith(result.path, "university-a");
  });

  it("rejects provider output that is not a supported PNG before storage", async () => {
    mocks.generateImage.mockResolvedValue({ data: [{ b64_json: btoa("not an image") }] });
    const { ctx, upload } = context();

    await expect(generatePatientPortrait(ctx, { age: 35, sex: "female" })).rejects.toThrow(
      "not a supported PNG image",
    );
    expect(upload).not.toHaveBeenCalled();
  });

  it("returns a safe error when the provider is unavailable", async () => {
    mocks.generateImage.mockRejectedValue(new Error("provider details must stay hidden"));
    const { ctx, upload } = context();

    await expect(generatePatientPortrait(ctx, { age: 35, sex: "female" })).rejects.toThrow(
      "Portrait generation is unavailable",
    );
    expect(upload).not.toHaveBeenCalled();
  });
});
