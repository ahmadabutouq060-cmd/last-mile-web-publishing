import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { approveAndPublishCase, publicationProblems } from "@/lib/case-readiness";
import { casePayloadSchema, rubricTotal } from "@/lib/clinical";

const sql = readFileSync(
  resolve(
    process.cwd(),
    ".lovable/migrate-external-project/sql/0011_add_sara_cracked_tooth_case.sql",
  ),
  "utf8",
);

describe("approveAndPublishCase partial-failure handling", () => {
  it("runs approve then publish sequentially and returns Published", async () => {
    const calls: string[] = [];
    const transition = vi.fn(async (action: "approve" | "publish") => {
      calls.push(action);
      return action === "approve" ? "Approved" : "Published";
    });
    expect(await approveAndPublishCase(transition, "Looks good")).toEqual({
      status: "Published",
    });
    expect(calls).toEqual(["approve", "publish"]);
  });

  it("clearly reports when approve succeeds and publish fails", async () => {
    const transition = vi.fn(async (action: "approve" | "publish") => {
      if (action === "approve") return "Approved";
      throw new Error("permission denied");
    });
    await expect(approveAndPublishCase(transition, "Looks good")).rejects.toThrow(
      /currently Approved \(not yet Published\).*permission denied/,
    );
  });
});

describe("Sara, 34 — tooth 25 SQL migration readiness", () => {
  it("keeps the imported draft blocked until its patient and case images are added", () => {
    const jsonbBlocks = [...sql.matchAll(/\$dbj\$([\s\S]*?)\$dbj\$::jsonb/g)].map((m) =>
      JSON.parse(m[1]!),
    );
    // Order in 0011: objectives, patient_public, identity, facts, differentials, objectives(keys), rubric, critical, negative, common_mistakes, reading_list
    const [
      objectives,
      patientPublic,
      identity,
      facts,
      differentials,
      ,
      rubric,
      criticalFindings,
      negativeFindings,
      commonMistakes,
      references,
    ] = jsonbBlocks;

    expect(sql).toContain("'44444444-4444-4444-8444-000000000025'");
    expect(sql).toContain("'Under Review'");
    expect(sql).toContain("$dbt$Restorative Dentistry$dbt$");
    expect(rubricTotal(rubric)).toBe(100);
    expect(patientPublic.chiefComplaint).toBeTruthy();

    const examIds = [
      "extraoral",
      "intraoral",
      "visual",
      "bite",
      "cold",
      "percussion",
      "palpation",
      "probing",
      "mobility",
      "radiograph",
    ];
    const examinations = examIds.map((id) => {
      const m = sql.match(
        new RegExp(
          `\\('44444444-4444-4444-8444-000000000025','${id}',\\$dbt\\$(.*?)\\$dbt\\$,\\$dbt\\$(.*?)\\$dbt\\$,\\$dbt\\$(.*?)\\$dbt\\$,\\$dbt\\$(.*?)\\$dbt\\$,\\$dbt\\$(.*?)\\$dbt\\$,\\$dbt\\$(.*?)\\$dbt\\$,'',(true|false),\\d+\\)`,
        ),
      );
      if (!m) throw new Error(`Missing exam row for ${id}`);
      return {
        id,
        name: m[1]!,
        name_ar: m[2]!,
        result: m[3]!,
        result_ar: m[4]!,
        instructions: m[5]!,
        interpretation: m[6]!,
        image_path: "",
        recommended: m[7] === "true",
      };
    });

    const payload = casePayloadSchema.parse({
      title: "Sara, 34 — tooth 25",
      title_ar: "سارة، 34 — السن 25",
      specialty: "Restorative Dentistry",
      difficulty: "Intermediate",
      topic: "Pain on biting",
      case_type: "Routine consultation",
      summary:
        "Fictional educational patient. A 34-year-old woman presents with sharp, brief pain on biting and especially upon releasing pressure on her upper left second premolar.",
      summary_ar:
        "مريضة تعليمية افتراضية. سيدة عمرها 34 عامًا تعاني من ألم حاد قصير عند العضّ وخصوصًا عند تحرير الضغط على الضاحك الثاني العلوي الأيسر.",
      estimated_minutes: 20,
      objectives,
      identity,
      personality_type: "anxious",
      personality:
        "Slightly anxious about needing root canal treatment or losing the tooth; answers politely in short first-person sentences and only shares details asked directly. Communication style never changes clinical facts.",
      voice: "Aoede",
      facts,
      examinations,
      diagnosis: "Incomplete crown fracture (Cracked tooth syndrome), tooth 25 — vital pulp",
      pulpal_diagnosis: "",
      apical_diagnosis: "",
      differentials,
      reasoning:
        "Sharp, brief pain triggered specifically upon releasing biting pressure (rebound pain) occurs when an incomplete crown fracture flexes under load.",
      interpretation:
        "Rebound pain on selective palatal cusp release supports incomplete crown fracture.",
      radiographic_interpretation: "Written radiographic description only (no image supplied).",
      critical_findings: criticalFindings,
      negative_findings: negativeFindings,
      common_mistakes: commonMistakes,
      references,
      treatment_plan:
        "Isolate with rubber dam and remove the existing MOD amalgam under magnification to inspect the crack.",
      follow_up:
        "Re-evaluate symptoms and pulp sensibility after temporization/stabilization and again at 3–6 months.",
      patient_education:
        "Reassure Sara that a root canal is not needed right now while the pulp remains vital.",
      rubric,
    });

    expect(references).toHaveLength(2);
    expect(references.every((r: { verified: boolean }) => r.verified)).toBe(true);
    expect(publicationProblems(payload)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("fictional patient portrait"),
        expect.stringContaining("doctor-reviewed case image"),
      ]),
    );
  });
});
