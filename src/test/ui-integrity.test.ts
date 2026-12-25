import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("UI assets and punctuation integrity", () => {
  it("points root favicon to files that actually exist in public/", () => {
    const root = readFileSync("src/routes/__root.tsx", "utf8");
    expect(root).not.toContain('href="/favicon.png"');
    expect(existsSync("public/favicon.svg")).toBe(true);
    expect(existsSync("public/favicon.ico")).toBe(true);
  });

  it("does not contain corrupted '?' punctuation in core user-facing screens", () => {
    const checked = [
      "src/routes/demo.tsx",
      "src/routes/cases.$id.tsx",
      "src/routes/review/index.tsx",
      "src/components/encounter/interview.tsx",
    ];
    for (const file of checked) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(/\d\?\d/);
      expect(text, file).not.toContain("\\n? ${");
      expect(text, file).not.toContain("only ? no");
      expect(text, file).not.toContain("visual ? not");
      expect(text, file).not.toContain("case ? scripted");
      expect(text, file).not.toContain("Listening? press");
      expect(text, file).not.toContain("Writing the draft?");
    }
  });
});
