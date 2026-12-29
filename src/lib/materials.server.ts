import { createHash } from "node:crypto";
import { z } from "zod";
import { supabaseAdmin as admin } from "@/integrations/supabase/client.server";
import { type Ctx, requireClinician } from "./account.server";
import { extTable } from "./additive-db";
import { draftJson } from "./clinical-ai.server";
import { DEFAULT_RUBRIC, factSchema, identitySchema, rubricSchema } from "./clinical";
import { audit } from "./provision.server";

export type CourseMaterialSummary = {
  id: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  checksum: string;
  created_at: string;
  job_status: string;
  passage_count: number;
  linked_case_count: number;
};

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/**
 * Pure deterministic chunker so uploaded educational text is extracted once
 * into checksummed source passages and reused across case generations.
 */
export function chunkMaterialText(
  rawText: string,
  maxChars = 1200,
): { excerpt: string; checksum: string; page_number: number }[] {
  const cleaned = rawText.replace(/\r\n/g, "\n").trim();
  if (!cleaned) return [];
  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const out: { excerpt: string; checksum: string; page_number: number }[] = [];
  let buffer = "";
  let page = 1;
  const flush = () => {
    const excerpt = buffer.trim();
    if (!excerpt) return;
    out.push({ excerpt, checksum: sha256Hex(excerpt), page_number: page });
    buffer = "";
    page += 1;
  };
  for (const para of paragraphs) {
    if (para.length > maxChars) {
      flush();
      for (let i = 0; i < para.length; i += maxChars) {
        const slice = para.slice(i, i + maxChars).trim();
        if (slice) {
          out.push({ excerpt: slice, checksum: sha256Hex(slice), page_number: page });
          page += 1;
        }
      }
      continue;
    }
    if (buffer && buffer.length + para.length + 2 > maxChars) flush();
    buffer = buffer ? `${buffer}\n\n${para}` : para;
  }
  flush();
  return out;
}

export function materialPathAllowed(path: string, universityId: string): boolean {
  if (!path || path.includes("..")) return false;
  return path.startsWith(`materials/${universityId}/`);
}

export async function listCourseMaterials(ctx: Ctx): Promise<CourseMaterialSummary[]> {
  const universityId = await requireClinician(ctx);
  const { data: materials, error } = await extTable(ctx.supabase, "course_materials")
    .select("id,original_filename,mime_type,size_bytes,checksum,created_at")
    .eq("university_id", universityId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error("Could not load course materials.");
  const rows = (materials ?? []) as {
    id: string;
    original_filename: string;
    mime_type: string;
    size_bytes: number;
    checksum: string;
    created_at: string;
  }[];
  if (!rows.length) return [];

  const ids = rows.map((r) => r.id);
  const [jobsRes, passagesRes] = await Promise.all([
    extTable(ctx.supabase, "material_extraction_jobs")
      .select("material_id,status,created_at")
      .in("material_id", ids)
      .order("created_at", { ascending: false }),
    extTable(ctx.supabase, "source_passages").select("id,material_id").in("material_id", ids),
  ]);
  if (jobsRes.error || passagesRes.error) {
    throw new Error("Could not load extraction status for course materials.");
  }

  const passages = (passagesRes.data ?? []) as { id: string; material_id: string }[];
  const passageIds = passages.map((p) => p.id);
  const refsRes = passageIds.length
    ? await extTable(ctx.supabase, "case_source_references")
        .select("case_id,passage_id")
        .in("passage_id", passageIds)
    : { data: [], error: null };
  if (refsRes.error) throw new Error("Could not load case source references.");

  const jobByMaterial = new Map<string, string>();
  for (const j of (jobsRes.data ?? []) as { material_id: string; status: string }[]) {
    if (!jobByMaterial.has(j.material_id)) jobByMaterial.set(j.material_id, j.status);
  }
  const passageMaterial = new Map(passages.map((p) => [p.id, p.material_id]));
  const countByMaterial = new Map<string, number>();
  for (const p of passages) {
    countByMaterial.set(p.material_id, (countByMaterial.get(p.material_id) ?? 0) + 1);
  }
  const casesByMaterial = new Map<string, Set<string>>();
  for (const ref of (refsRes.data ?? []) as { case_id: string; passage_id: string }[]) {
    const mId = passageMaterial.get(ref.passage_id);
    if (!mId) continue;
    const set = casesByMaterial.get(mId) ?? new Set<string>();
    set.add(ref.case_id);
    casesByMaterial.set(mId, set);
  }

  return rows.map((r) => ({
    ...r,
    job_status: jobByMaterial.get(r.id) ?? "pending",
    passage_count: countByMaterial.get(r.id) ?? 0,
    linked_case_count: casesByMaterial.get(r.id)?.size ?? 0,
  }));
}

/*
 * Some projects created source_passages before page_number existed. There the order is kept in the
 * text column page_or_slide, zero-padded so that it sorts numerically.
 */
export async function insertPassages(
  materialId: string,
  chunks: ReturnType<typeof chunkMaterialText>,
) {
  const rows = chunks.map(({ excerpt, checksum }) => ({
    material_id: materialId,
    excerpt,
    checksum,
  }));
  const { error } = await extTable(admin, "source_passages").insert(
    rows.map((row, i) => ({ ...row, page_number: chunks[i]!.page_number })),
  );
  // PGRST204: PostgREST does not know the column being written.
  if (error?.code !== "PGRST204") return error;
  const retry = await extTable(admin, "source_passages").insert(
    rows.map((row, i) => ({
      ...row,
      page_or_slide: String(chunks[i]!.page_number).padStart(4, "0"),
    })),
  );
  return retry.error;
}

export async function readPassages(ctx: Ctx, materialId: string) {
  const read = (order: "page_number" | "page_or_slide") =>
    extTable(ctx.supabase, "source_passages")
      .select(`id,excerpt,${order}`)
      .eq("material_id", materialId)
      .order(order, { ascending: true })
      .limit(20);
  const result = await read("page_number");
  // 42703: undefined column.
  return result.error?.code === "42703" ? read("page_or_slide") : result;
}

export async function registerCourseMaterial(
  ctx: Ctx,
  input: {
    filename: string;
    mimeType: string;
    sizeBytes: number;
    extractedText: string;
    storagePath?: string | undefined;
  },
) {
  const universityId = await requireClinician(ctx);
  const checksum = sha256Hex(input.extractedText);

  // Deduplicate identical educational material per university so we never re-extract needlessly.
  const { data: existing } = await extTable(admin, "course_materials")
    .select("id")
    .eq("university_id", universityId)
    .eq("checksum", checksum)
    .maybeSingle();
  if (existing?.id) {
    return { id: existing.id as string, reused: true };
  }

  const safePath =
    input.storagePath && materialPathAllowed(input.storagePath, universityId)
      ? input.storagePath
      : `materials/${universityId}/${crypto.randomUUID()}-${input.filename.replace(/[^a-zA-Z0-9._-]/g, "_")}`;

  const { data: material, error: matError } = await extTable(admin, "course_materials")
    .insert({
      university_id: universityId,
      uploaded_by: ctx.userId,
      storage_path: safePath,
      original_filename: input.filename,
      mime_type: input.mimeType,
      size_bytes: input.sizeBytes,
      checksum,
    })
    .select("id")
    .single();
  if (matError || !material) throw new Error("Could not register course material.");

  const chunks = chunkMaterialText(input.extractedText);
  if (chunks.length) {
    const passError = await insertPassages(material.id, chunks);
    if (passError) {
      // A material without passages would be "reused" forever by the checksum check above.
      await extTable(admin, "course_materials").delete().eq("id", material.id);
      throw new Error("Could not store extracted source passages.");
    }
  }

  const { error: jobError } = await extTable(admin, "material_extraction_jobs").insert({
    material_id: material.id,
    status: "completed",
    error_message: null,
  });
  if (jobError) throw new Error("Could not record material extraction job.");

  await audit({
    actor: ctx.userId,
    action: "course_material.registered",
    targetType: "course_material",
    targetId: material.id as string,
    targetLabel: input.filename,
    notes: `Extracted ${chunks.length} source passages`,
  });

  return { id: material.id as string, reused: false, passages: chunks.length };
}

const materialDraftSchema = z.object({
  title: z.string().min(3).max(160),
  title_ar: z.string().max(160).default(""),
  summary: z.string().min(10).max(800),
  summary_ar: z.string().max(800).default(""),
  objectives: z.array(z.string()).min(1).max(8),
  identity: identitySchema,
  personality: z.string().max(400).default("Calm and cooperative."),
  personality_type: z
    .enum(["calm", "anxious", "fearful", "elderly", "child", "difficult", "limited_knowledge"])
    .default("calm"),
  facts: z.array(factSchema).min(2).max(20),
  diagnosis: z.string().min(3).max(300),
  differentials: z.array(z.string()).min(1).max(8),
  reasoning: z.string().min(5).max(2000),
  treatment_plan: z.string().min(5).max(2000),
  referenced_passage_ids: z.array(z.string()).default([]),
});

/**
 * Generates an UNPUBLISHED "AI Draft" clinical case grounded strictly in stored
 * `source_passages` and records `case_source_references` for doctor review.
 */
export async function generateCaseFromMaterial(
  ctx: Ctx,
  input: { materialId: string; specialty: string; difficulty: string; instructions: string },
) {
  const universityId = await requireClinician(ctx);
  const { data: material, error: matError } = await extTable(ctx.supabase, "course_materials")
    .select("id,university_id,original_filename")
    .eq("id", input.materialId)
    .eq("university_id", universityId)
    .maybeSingle();
  if (matError || !material) throw new Error("Course material not found in your university.");

  const { data: passages, error: passError } = await readPassages(ctx, input.materialId);
  if (passError || !(passages ?? []).length) {
    throw new Error("No extracted source passages are available for this material.");
  }

  const passageList = passages as { id: string; excerpt: string; page_number: number }[];
  const draft = await draftJson(
    [
      "You are creating a fictional dental education clinical case strictly grounded in the provided SOURCE_PASSAGES.",
      "Do NOT invent unsupported medical claims outside the supplied passages. Include referenced_passage_ids listing every passage ID you used.",
      "Provide realistic patient identity, personality notes, progressive patient facts (both English and Arabic where possible), primary diagnosis, differentials, clinical reasoning, and treatment plan.",
      "This case is saved strictly as an AI Draft for doctor review and will NEVER be published automatically.",
    ].join("\n"),
    JSON.stringify({
      SPECIALTY: input.specialty,
      DIFFICULTY: input.difficulty,
      DOCTOR_INSTRUCTIONS: input.instructions,
      SOURCE_PASSAGES: passageList,
    }),
    materialDraftSchema,
  );

  const { data: createdCase, error: caseError } = await admin
    .from("clinical_cases")
    .insert({
      university_id: universityId,
      created_by: ctx.userId,
      title: draft.title,
      title_ar: draft.title_ar,
      specialty: input.specialty,
      difficulty: input.difficulty,
      topic: material.original_filename.slice(0, 80),
      case_type: "Simulated / Educational",
      summary: draft.summary,
      summary_ar: draft.summary_ar,
      learning_objectives: draft.objectives,
      patient_public: {
        name: draft.identity.name,
        name_ar: draft.identity.name_ar,
        age: draft.identity.age,
        sex: draft.identity.sex,
        portrait: draft.identity.portrait,
        personality_type: draft.personality_type,
        chiefComplaint: draft.identity.chiefComplaint,
        chiefComplaint_ar: draft.identity.chiefComplaint_ar,
      },
      status: "AI Draft",
      ai_generated: true,
    })
    .select("id")
    .single();
  if (caseError || !createdCase) throw new Error("Could not save generated AI Draft case.");

  const validPassageIds = new Set(passageList.map((p) => p.id));
  const refs = draft.referenced_passage_ids.filter((id) => validPassageIds.has(id));
  const refsToInsert = refs.length ? refs : [passageList[0]!.id];

  const [pfRes, keyRes, refRes] = await Promise.all([
    admin.from("patient_facts").insert({
      case_id: createdCase.id,
      identity: draft.identity,
      personality: draft.personality,
      personality_type: draft.personality_type,
      voice: "Kore",
      facts: draft.facts,
    }),
    admin.from("clinical_keys").insert({
      case_id: createdCase.id,
      objectives: draft.objectives,
      diagnosis: draft.diagnosis,
      pulpal_diagnosis: "",
      apical_diagnosis: "",
      differentials: draft.differentials,
      reasoning: draft.reasoning,
      expected_findings: "",
      treatment_plan: draft.treatment_plan,
      rubric: rubricSchema.parse(DEFAULT_RUBRIC),
    }),
    extTable(admin, "case_source_references").insert(
      refsToInsert.map((passageId) => ({
        case_id: createdCase.id,
        passage_id: passageId,
        target_field: "case_draft",
      })),
    ),
  ]);
  if (pfRes.error || keyRes.error || refRes.error) {
    throw new Error("Case draft saved, but supporting facts or source references failed to link.");
  }

  await audit({
    actor: ctx.userId,
    action: "case.generated_from_material",
    targetType: "clinical_case",
    targetId: createdCase.id,
    targetLabel: draft.title,
    notes: `Grounded in ${material.original_filename} (${refsToInsert.length} passages)`,
  });

  return { id: createdCase.id, linkedPassages: refsToInsert.length };
}
