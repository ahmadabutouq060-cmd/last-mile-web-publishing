import { describe, expect, it } from "vitest";
import { detectMentionedTeeth, toothName } from "@/components/encounter/odontogram";

describe("odontogram helpers", () => {
  it("names permanent teeth in English and Arabic", () => {
    expect(toothName("25", "en")).toContain("premolar 25");
    expect(toothName("25", "ar")).toContain("ضاحك 25");
  });
  it("extracts only valid FDI tooth IDs", () => {
    expect(detectMentionedTeeth("tooth 25")).toEqual(["25"]);
    expect(detectMentionedTeeth("teeth 24, 25, and 26")).toEqual(["24", "25", "26"]);
    expect(detectMentionedTeeth("السن 25")).toEqual(["25"]);
    expect(detectMentionedTeeth("99, 250, and 2026")).toEqual([]);
  });
});
