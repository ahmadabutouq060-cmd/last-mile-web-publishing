import {
  rubricTotal,
  validateCasePayload,
  type CasePayload,
  type RubricCategory,
} from "./clinical";

export function assessmentProblems(rubric: RubricCategory[]): string[] {
  const problems: string[] = [];
  if (rubricTotal(rubric) !== 100)
    problems.push("Rubric weights must total 100 / يجب أن يكون مجموع الأوزان 100.");
  if (new Set(rubric.map((r) => r.key)).size !== rubric.length)
    problems.push("Duplicate rubric categories / معايير تقييم مكررة.");
  for (const r of rubric) {
    if (!["history", "examination"].includes(r.key) && r.weight > 0 && !r.items.length)
      problems.push(`Complete the checklist: ${r.category} / أكمل بنود هذا المعيار.`);
    if (new Set(r.items.map((i) => i.id)).size !== r.items.length)
      problems.push(`Duplicate item IDs: ${r.category} / معرّفات بنود مكررة.`);
  }
  return problems;
}

export const CASE_IMAGE_MIMES = ["image/png", "image/jpeg", "image/webp"] as const;
export const CASE_IMAGE_ACCEPT = CASE_IMAGE_MIMES.join(",");
export const CASE_IMAGE_MAX_BYTES = 8 * 1024 * 1024;

/** Maps allowed raster image MIME types to safe extensions; rejects SVG and arbitrary types. */
export function caseImageExtension(mime: string): "png" | "jpg" | "webp" | null {
  if (mime === "image/png") return "png";
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/webp") return "webp";
  return null;
}

async function caseImageSignatureMatches(file: File): Promise<boolean> {
  const bytes = await new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error("Could not read image file."));
    reader.onload = () => {
      if (!(reader.result instanceof ArrayBuffer)) {
        reject(new Error("Could not read image file."));
        return;
      }
      resolve(new Uint8Array(reader.result));
    };
    reader.readAsArrayBuffer(file.slice(0, 12));
  });
  if (file.type === "image/png")
    return [137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte);
  if (file.type === "image/jpeg")
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (file.type === "image/webp")
    return (
      bytes.length >= 12 &&
      String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
    );
  return false;
}

/** Store a validated image without issuing a transferable signed viewing link. */
export async function uploadCaseImage(
  upload: (
    path: string,
    file: File,
    options: { contentType: string; upsert: false },
  ) => PromiseLike<{ error: unknown }>,
  path: string,
  file: File,
): Promise<void> {
  if (!caseImageExtension(file.type) || file.size < 1 || file.size > CASE_IMAGE_MAX_BYTES)
    throw new Error("Choose a PNG, JPG or WebP image under 8 MB.");
  if (!(await caseImageSignatureMatches(file)))
    throw new Error("The selected file does not match its PNG, JPG, or WebP image type.");
  const { error } = await upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error("The image could not be uploaded.");
}

/** Filters server-side case transition errors so actionable messages reach the clinician. */
export function caseTransitionErrorMessage(raw: string): string {
  if (
    raw.includes("not available") ||
    raw.includes("not permitted") ||
    raw.includes("Doctor access required") ||
    raw.includes("incomplete") ||
    raw.includes("changed")
  )
    return raw;
  return "Unable to record this decision. Refresh to check the latest case version.";
}

/**
 * Runs approve followed by publish sequentially (approve does not increment version in the DB RPC).
 * If publish fails after approve succeeds, throws a clear partial-failure message so the clinician
 * knows the case is Approved (not Published) and can retry Publish directly.
 */
export async function approveAndPublishCase(
  transition: (action: "approve" | "publish", note: string) => Promise<unknown>,
  note: string,
): Promise<{ status: "Published" }> {
  await transition("approve", note);
  try {
    await transition("publish", "");
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error ?? "");
    throw new Error(
      `The case was approved, but publishing failed. It is currently Approved (not yet Published). Try clicking "Publish to students".${detail ? ` (${detail})` : ""} / تم اعتماد الحالة، لكن تعذّر النشر. حالتها الآن معتمدة (غير منشورة بعد). اضغط «نشر للطلاب» للمحاولة مجددًا.`,
    );
  }
  return { status: "Published" };
}

/** Publication is stricter than saving a draft. No missing medical fact is filled by AI. */
export function publicationProblems(p: CasePayload): string[] {
  const problems = [...validateCasePayload(p), ...assessmentProblems(p.rubric)];
  if (!p.identity.portrait.trim())
    problems.push(
      "Add a fictional patient portrait before publication / أضف صورة افتراضية للمريض قبل النشر.",
    );
  if (!p.examinations.some((exam) => exam.image_path.trim()))
    problems.push(
      "Add at least one doctor-reviewed case image before publication / أضف صورة حالة واحدة راجعها الطبيب قبل النشر.",
    );
  if (!p.topic.trim() || !p.objectives.length)
    problems.push("Add a clinical topic and learning objectives / أضف الموضوع والأهداف التعليمية.");
  for (const category of ["medical", "medications", "allergies"] as const) {
    if (!p.facts.some((f) => f.category === category && f.answer.trim()))
      problems.push(
        `Add doctor-reviewed ${category} facts, or explicitly document that they are unknown / أضف هذه المعلومات أو وثّق أنها غير معروفة.`,
      );
  }
  if (!p.references.some((r) => r.verified))
    problems.push(
      "Verify at least one real source before publication / تحقق من مرجع حقيقي واحد على الأقل قبل النشر.",
    );
  if (
    !p.title_ar.trim() ||
    !p.identity.name_ar.trim() ||
    !p.identity.chiefComplaint_ar.trim() ||
    p.facts.some((f) => !f.answer_ar.trim()) ||
    p.examinations.some((e) => !e.result_ar.trim())
  )
    problems.push(
      "Complete the Arabic patient facts and examination results / أكمل حقائق المريض ونتائج الفحوص بالعربية.",
    );
  return [...new Set(problems)];
}

export type ReadinessMissing =
  | "topic"
  | "medical"
  | "medications"
  | "allergies"
  | "references"
  | "arabic"
  | "rubric"
  | "patient_image"
  | "case_image"
  | "other";

/** Compact, safe readiness summary for doctor workspace lists. */
export function summarizeCaseReadiness(payload: CasePayload) {
  const blockers = publicationProblems(payload);
  const missing = new Set<ReadinessMissing>();
  for (const problem of blockers) {
    if (problem.includes("clinical topic") || problem.includes("learning objectives"))
      missing.add("topic");
    else if (problem.includes("medical facts")) missing.add("medical");
    else if (problem.includes("medications facts")) missing.add("medications");
    else if (problem.includes("allergies facts")) missing.add("allergies");
    else if (problem.includes("Verify at least one real source")) missing.add("references");
    else if (problem.includes("fictional patient portrait")) missing.add("patient_image");
    else if (problem.includes("doctor-reviewed case image")) missing.add("case_image");
    else if (problem.includes("Arabic patient facts")) missing.add("arabic");
    else if (problem.includes("Rubric weights")) missing.add("rubric");
    else missing.add("other");
  }
  return {
    ready: blockers.length === 0,
    blockerCount: blockers.length,
    blockers,
    missing: [...missing],
  };
}
