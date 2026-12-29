// @vitest-environment node
import { describe, expect, it } from "vitest";
import { STUDENT_SECTIONS, sectionFor } from "@/lib/student-sections";

describe("student menu sections", () => {
  it("groups the existing pages under two hubs without repeating any", () => {
    const [learning, space] = STUDENT_SECTIONS;
    expect(learning!.pages.map((p) => p.path)).toEqual([
      "/cases",
      "/patient",
      "/history",
      "/assessments",
      "/assistant",
      "/vr",
    ]);
    expect(space!.pages.map((p) => p.path)).toEqual([
      "/progress",
      "/achievements",
      "/groups",
      "/profile",
    ]);
    const paths = STUDENT_SECTIONS.flatMap((s) => s.pages.map((p) => p.path));
    expect(new Set(paths).size).toBe(paths.length);
    for (const page of STUDENT_SECTIONS.flatMap((s) => s.pages))
      expect(page.link.to).toBe(page.path);
  });

  it("keeps detail pages in their section and leaves other pages out", () => {
    expect(sectionFor("/cases/abc")?.hub).toBe("/learning");
    expect(sectionFor("/encounters/abc")?.hub).toBe("/learning");
    expect(sectionFor("/learning")?.hub).toBe("/learning");
    expect(sectionFor("/profile")?.hub).toBe("/my-space");
    expect(sectionFor("/dashboard")).toBeNull();
    expect(sectionFor("/casesarchive")).toBeNull();
  });
});
