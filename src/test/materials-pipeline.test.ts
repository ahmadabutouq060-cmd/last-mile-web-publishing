import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));
vi.mock("@/lib/account.server", () => ({ requireClinician: vi.fn() }));
vi.mock("@/lib/clinical-ai.server", () => ({ draftJson: vi.fn() }));
vi.mock("@/lib/provision.server", () => ({ audit: vi.fn() }));

import { materialGenerateCaseSchema, materialRegisterSchema } from "@/lib/additive-db";
import { chunkMaterialText, materialPathAllowed, sha256Hex } from "@/lib/materials.server";

describe("Material-to-Case pipeline helpers", () => {
  it("chunks educational text deterministically with stable SHA-256 checksums", () => {
    const text = "Paragraph one about reversible pulpitis.\n\nParagraph two about cold testing.";
    const first = chunkMaterialText(text, 50);
    const second = chunkMaterialText(text, 50);
    expect(first.length).toBe(2);
    expect(first[0]?.page_number).toBe(1);
    expect(first[1]?.page_number).toBe(2);
    expect(first[0]?.checksum).toBe(sha256Hex(first[0]!.excerpt));
    expect(first).toEqual(second);
    expect(chunkMaterialText("   ")).toEqual([]);
  });

  it("enforces university-scoped material storage paths and rejects traversal", () => {
    expect(materialPathAllowed("materials/uni-a/lecture.pdf", "uni-a")).toBe(true);
    expect(materialPathAllowed("materials/uni-b/lecture.pdf", "uni-a")).toBe(false);
    expect(materialPathAllowed("materials/uni-a/../uni-b/lecture.pdf", "uni-a")).toBe(false);
  });

  it("validates register and generate-case payloads", () => {
    expect(
      materialRegisterSchema.safeParse({
        filename: "endo.txt",
        mimeType: "text/plain",
        sizeBytes: 120,
        extractedText: "Short text about symptomatic irreversible pulpitis findings.",
      }).success,
    ).toBe(true);
    expect(
      materialRegisterSchema.safeParse({
        filename: "bad.exe",
        mimeType: "text/plain",
        sizeBytes: 120,
        extractedText: "Short text about symptomatic irreversible pulpitis findings.",
      }).success,
    ).toBe(true);
    expect(
      materialRegisterSchema.safeParse({
        filename: "too-short.txt",
        mimeType: "text/plain",
        sizeBytes: 10,
        extractedText: "tiny",
      }).success,
    ).toBe(false);
    expect(
      materialGenerateCaseSchema.safeParse({
        materialId: "11111111-1111-4111-8111-111111111111",
        specialty: "Endodontics",
        difficulty: "Intermediate",
      }).success,
    ).toBe(true);
  });
});
