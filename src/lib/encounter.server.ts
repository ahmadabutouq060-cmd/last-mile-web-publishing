import { z } from "zod";
import { assessmentProblems } from "./case-readiness";
import { assessmentScore, buildMyClinicalCases, computeStudentXp } from "./xp";
import type { Database, Json } from "@/integrations/supabase/types";
import { supabaseAdmin as admin } from "@/integrations/supabase/client.server";
import { type Ctx, isClinician, mediaUrl, requireUniversity } from "./account.server";
import {
  AiError,
  guideHint,
  judgeChecklists,
  patientTurn,
  speak,
  transcribe,
} from "./clinical-ai.server";
import {
  EXAM_CATALOG,
  type AssessmentReport,
  FACT_CATEGORIES,
  MAX_HINTS,
  PASS_MARK,
  type Lang,
  type Mode,
  type ReportCategory,
  type Submission,
  type Verdict,
  asMode,
  caseAvailable,
  checklistScore,
  examExpired,
  coverageScore,
  examScore,
  factSchema,
  forbiddenTerms,
  historyCoverage,
  identitySchema,
  missingSubmissionFields,
  nextDifficulty,
  publicPatient,
  patientPublicSchema,
  recommendCases,
  performanceLevel,
  reportSchema,
  reportTotal,
  rubricSchema,
  submissionDraftSchema,
  verifiedReferences,
} from "./clinical";

type EncounterRow = Database["public"]["Tables"]["encounters"]["Row"];
const asObject = (j: Json | null | undefined): Record<string, Json | undefined> =>
  j && typeof j === "object" && !Array.isArray(j) ? j : {};
const asLang = (l: string): Lang => (l === "ar" ? "ar" : "en");

async function ownedEncounter(ctx: Ctx, id: string) {
  const { data } = await admin.from("encounters").select("*").eq("id", id).maybeSingle();
  if (!data || data.user_id !== ctx.userId)
    throw new Error("Encounter not found for this account.");
  return data;
}

async function requireLiveCase(encounter: EncounterRow) {
  const { data: c } = await admin
    .from("clinical_cases")
    .select("status,version")
    .eq("id", encounter.case_id)
    .maybeSingle();
  if (!c || !caseAvailable(c.status, c.version, encounter.case_version, encounter.is_preview))
    throw new Error(
      "This case has changed or is no longer published. Your saved work is kept; start a new attempt once it is available again.",
    );
}

const strings = (j: Json | null | undefined) => z.array(z.string()).catch([]).parse(j);

/** Exam conditions: once the time limit has passed the interview closes and only the written reasoning remains. */
async function closeIfExamOver(encounter: EncounterRow) {
  if (
    encounter.status !== "Active" ||
    !examExpired(encounter.mode, encounter.created_at, encounter.time_limit_minutes)
  )
    return false;
  await admin
    .from("encounters")
    .update({ status: "Reasoning", interview_ended_at: new Date().toISOString() })
    .eq("id", encounter.id)
    .eq("status", "Active");
  return true;
}
const EXAM_OVER =
  "The exam time for the interview is over. Continue to your diagnosis and treatment plan.";

function coveredFacts(messages: { role: string; fact_ids: Json }[]) {
  const covered = new Set<string>();
  for (const m of messages)
    if (m.role === "assistant" && Array.isArray(m.fact_ids))
      for (const f of m.fact_ids) if (typeof f === "string") covered.add(f);
  return covered;
}

async function patientOf(caseId: string) {
  const { data } = await admin
    .from("patient_facts")
    .select("*")
    .eq("case_id", caseId)
    .maybeSingle();
  if (!data) throw new Error("The patient record for this case is not available.");
  return {
    identity: identitySchema.parse(data.identity),
    personality: data.personality,
    personalityType: data.personality_type,
    voice: data.voice,
    facts: z.array(factSchema).parse(data.facts),
  };
}

export async function startEncounter(
  ctx: Ctx,
  input: { caseId: string; lang: Lang; preview: boolean; mode: Mode },
) {
  const { data: c } = await ctx.supabase
    .from("clinical_cases")
    .select("id,title,status,version,university_id,estimated_minutes")
    .eq("id", input.caseId)
    .maybeSingle();
  if (!c) throw new Error("This case is not available to your account.");
  if (input.preview) {
    if (!(await isClinician(ctx)))
      throw new Error("Only doctors can test a case before it is published.");
  } else if (c.status !== "Published") throw new Error("This case is not published yet.");
  await patientOf(c.id);
  const { count } = await admin
    .from("encounters")
    .select("id", { count: "exact", head: true })
    .eq("user_id", ctx.userId)
    .eq("case_id", c.id)
    .eq("is_preview", input.preview);
  const { data, error } = await admin
    .from("encounters")
    .insert({
      user_id: ctx.userId,
      case_id: c.id,
      case_version: c.version,
      title: c.title,
      mode: input.mode,
      time_limit_minutes: input.mode === "Exam" ? c.estimated_minutes : null,
      language: input.lang,
      attempt_number: (count ?? 0) + 1,
      university_id: c.university_id,
      is_preview: input.preview,
    })
    .select("id")
    .single();
  if (error) throw new Error("Could not start the encounter.");
  return { id: data.id };
}

export async function encounterView(ctx: Ctx, id: string) {
  const { data: found } = await ctx.supabase
    .from("encounters")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!found) throw new Error("Encounter not found or not available to this account.");
  const owner = found.user_id === ctx.userId;
  if (
    !owner &&
    (!(await isClinician(ctx)) || found.university_id !== (await requireUniversity(ctx)))
  )
    throw new Error("Encounter not found or not available to this account.");
  const encounter =
    owner && (await closeIfExamOver(found)) ? { ...found, status: "Reasoning" } : found;
  const mode = asMode(encounter.mode);
  const [messages, actions, submission, assessment, clinicalCase, exams, student, patientRecord] =
    await Promise.all([
      ctx.supabase
        .from("encounter_messages")
        .select("id,role,content,created_at")
        .eq("encounter_id", id)
        .order("created_at")
        .order("id")
        .limit(600),
      ctx.supabase
        .from("encounter_actions")
        .select("id,kind,description,details,created_at")
        .eq("encounter_id", id)
        .order("created_at")
        .limit(200),
      ctx.supabase
        .from("encounter_submissions")
        .select("data,submitted_at,updated_at")
        .eq("encounter_id", id)
        .maybeSingle(),
      ctx.supabase.from("assessment_results").select("*").eq("encounter_id", id).maybeSingle(),
      admin
        .from("clinical_cases")
        .select(
          "id,title,title_ar,specialty,difficulty,status,version,summary,summary_ar,learning_objectives,patient_public,estimated_minutes,university_id",
        )
        .eq("id", encounter.case_id)
        .maybeSingle(),
      admin
        .from("examinations")
        .select("id,name,name_ar,instructions,sort_order")
        .eq("case_id", encounter.case_id)
        .order("sort_order"),
      owner
        ? Promise.resolve({ data: null })
        : admin
            .from("profiles")
            .select("display_name,email")
            .eq("id", encounter.user_id)
            .maybeSingle(),
      patientOf(encounter.case_id),
    ]);
  if (messages.error || actions.error || submission.error || assessment.error || !clinicalCase.data)
    throw new Error("Could not load this encounter.");
  const patient = publicPatient({
    identity: patientRecord.identity,
    personality_type: patientRecord.personalityType as "calm",
  });
  const caseUniversity = clinicalCase.data.university_id;
  patient.portrait = await mediaUrl(patient.portrait, caseUniversity);
  const custom = (exams.data ?? [])
    .filter((e) => !EXAM_CATALOG.some((c) => c.id === e.id))
    .map((e) => ({ id: e.id, en: e.name, ar: e.name_ar || e.name }));
  const instructions = Object.fromEntries(
    (exams.data ?? []).filter((e) => e.instructions).map((e) => [e.id, e.instructions]),
  );
  const hints = (actions.data ?? [])
    .filter((a) => a.kind === "hint")
    .map((a) => {
      const d = asObject(a.details);
      return {
        id: a.id,
        question: typeof d["question"] === "string" ? d["question"] : "",
        text: typeof d["hint"] === "string" ? d["hint"] : "",
        created_at: a.created_at,
      };
    });
  // Guided learning only: how much of each history area the student has explored so far (counts, never the content).
  let guide: { area: string; covered: number; total: number }[] | null = null;
  if (owner && mode === "Guided" && encounter.status === "Active") {
    const [patient, said] = await Promise.all([
      patientOf(encounter.case_id),
      admin.from("encounter_messages").select("role,fact_ids").eq("encounter_id", id).limit(600),
    ]);
    const coverage = historyCoverage(patient.facts, coveredFacts(said.data ?? []));
    guide = FACT_CATEGORIES.filter((k) => coverage[k].total > 0).map((k) => ({
      area: k,
      ...coverage[k],
    }));
  }
  const actionList = await Promise.all(
    (actions.data ?? [])
      .filter((a) => a.kind !== "hint")
      .map(async (a) => {
        const d = asObject(a.details);
        const image =
          typeof d["image_path"] === "string"
            ? await mediaUrl(d["image_path"], caseUniversity)
            : "";
        return {
          id: a.id,
          kind: a.kind,
          description: a.description,
          created_at: a.created_at,
          examination: typeof d["examination"] === "string" ? d["examination"] : "",
          available: d["available"] !== false,
          result: typeof d["result"] === "string" ? d["result"] : "",
          result_ar: typeof d["result_ar"] === "string" ? d["result_ar"] : "",
          note: typeof d["note"] === "string" ? d["note"] : "",
          image,
        };
      }),
  );
  let adjustments: {
    id: string;
    category: string;
    previous_score: number;
    new_score: number;
    reason: string;
    created_at: string;
  }[] = [];
  if (assessment.data) {
    const { data } = await ctx.supabase
      .from("assessment_adjustments")
      .select("id,category,previous_score,new_score,reason,created_at")
      .eq("assessment_id", assessment.data.id)
      .order("created_at", { ascending: false })
      .limit(50);
    adjustments = data ?? [];
  }
  const report = assessment.data ? reportSchema.safeParse(assessment.data.report) : null;
  const c = clinicalCase.data;
  return {
    viewer: owner ? ("owner" as const) : ("reviewer" as const),
    student: student.data ? { name: student.data.display_name || student.data.email } : null,
    encounter,
    mode,
    deadline:
      mode === "Exam" && encounter.time_limit_minutes != null
        ? new Date(
            new Date(encounter.created_at).getTime() + encounter.time_limit_minutes * 60_000,
          ).toISOString()
        : null,
    hints,
    guide,
    maxHints: MAX_HINTS,
    available: caseAvailable(c.status, c.version, encounter.case_version, encounter.is_preview),
    clinicalCase: {
      id: c.id,
      title: c.title,
      title_ar: c.title_ar,
      specialty: c.specialty,
      difficulty: c.difficulty,
      summary: c.summary,
      summary_ar: c.summary_ar,
      objectives: z.array(z.string()).catch([]).parse(c.learning_objectives),
    },
    patient,
    examCatalog: [...EXAM_CATALOG.map((e) => ({ ...e })), ...custom],
    examInstructions: instructions,
    messages: messages.data ?? [],
    actions: actionList,
    submission: submission.data
      ? {
          data: submissionDraftSchema.parse(submission.data.data ?? {}),
          submitted_at: submission.data.submitted_at,
        }
      : null,
    assessment:
      assessment.data && assessmentScore(assessment.data.score) != null
        ? {
            id: assessment.data.id,
            status: assessment.data.status,
            score: Number(assessment.data.score),
            original_score: Number(assessment.data.original_score),
            clinical_rating: assessment.data.clinical_rating,
            clinical_rating_note: assessment.data.clinical_rating_note,
            reviewed_at: assessment.data.reviewed_at,
            created_at: assessment.data.created_at,
            report: report?.success ? report.data : null,
          }
        : null,
    adjustments,
  };
}

/** Returns only the safe data already shown in a completed encounter report. */
export async function compareEncounterAttempts(
  ctx: Ctx,
  input: { caseId: string; leftId: string; rightId: string },
) {
  if (!ctx.userId) throw new Error("Sign in to compare completed attempts.");
  if (input.leftId === input.rightId) throw new Error("Choose two different attempts.");
  const ids = [input.leftId, input.rightId];
  const { data: encounters, error } = await ctx.supabase
    .from("encounters")
    .select(
      "id,user_id,university_id,case_id,status,attempt_number,mode,created_at,case_version,is_preview",
    )
    .in("id", ids);
  if (error || !encounters || encounters.length !== 2)
    throw new Error("Completed attempts not found.");
  const clinician = await isClinician(ctx);
  const university = clinician ? await requireUniversity(ctx) : null;
  const { data: reviewPermission } = clinician
    ? await ctx.supabase
        .from("doctor_settings")
        .select("can_review_assessments")
        .eq("doctor_id", ctx.userId)
        .maybeSingle()
    : { data: null };
  const rows = ids.map((id) => encounters.find((row) => row.id === id)!);
  for (const row of rows) {
    if (row.case_id !== input.caseId || row.status !== "Completed")
      throw new Error("Choose completed attempts from the same case.");
    if (
      row.user_id !== ctx.userId &&
      (!clinician ||
        reviewPermission?.can_review_assessments === false ||
        row.is_preview ||
        !university ||
        row.university_id !== university)
    )
      throw new Error("You are not permitted to compare this attempt.");
  }
  const [assessments, actions] = await Promise.all([
    ctx.supabase.from("assessment_results").select("encounter_id,report").in("encounter_id", ids),
    ctx.supabase.from("encounter_actions").select("encounter_id,details").in("encounter_id", ids),
  ]);
  if (assessments.error || actions.error)
    throw new Error("Could not load completed attempt reports.");
  return rows.map((row) => {
    const assessment = assessments.data.find((a) => a.encounter_id === row.id);
    const report = assessment ? reportSchema.safeParse(assessment.report) : null;
    if (!report?.success) throw new Error("A completed attempt report is not available.");
    const examinations = actions.data
      .filter((action) => action.encounter_id === row.id)
      .filter((action) => {
        const d = asObject(action.details);
        return d["available"] !== undefined && typeof d["examination"] === "string";
      })
      .map((action) => String(asObject(action.details)["examination"]));
    return {
      id: row.id,
      attempt_number: row.attempt_number,
      mode: row.mode,
      created_at: row.created_at,
      case_version: row.case_version,
      report: report.data,
      examinations,
    };
  });
}

export async function sendMessage(ctx: Ctx, input: { id: string; question: string }) {
  const encounter = await ownedEncounter(ctx, input.id);
  if (encounter.status !== "Active") throw new Error("The interview has ended for this attempt.");
  if (await closeIfExamOver(encounter)) throw new Error(EXAM_OVER);
  await requireLiveCase(encounter);
  const [patient, keys, history] = await Promise.all([
    patientOf(encounter.case_id),
    admin
      .from("clinical_keys")
      .select("diagnosis,pulpal_diagnosis,apical_diagnosis,differentials")
      .eq("case_id", encounter.case_id)
      .maybeSingle(),
    admin
      .from("encounter_messages")
      .select("role,content,parts")
      .eq("encounter_id", encounter.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(400),
  ]);
  if (history.error) throw new Error("Could not load the conversation.");
  const past = [...(history.data ?? [])].reverse();
  const reassurances = past.filter(
    (m) =>
      m.role === "assistant" &&
      asObject(Array.isArray(m.parts) ? m.parts[0] : null)["intent"] === "reassurance",
  ).length;
  const diagnoses = [
    keys.data?.diagnosis ?? "",
    keys.data?.pulpal_diagnosis ?? "",
    keys.data?.apical_diagnosis ?? "",
    ...z.array(z.string()).catch([]).parse(keys.data?.differentials),
  ];
  const turn = await patientTurn({
    identity: patient.identity,
    personality: patient.personality,
    personalityType: patient.personalityType,
    facts: patient.facts,
    history: past.map((m) => ({
      role: m.role === "user" ? "student" : "patient",
      content: m.content,
    })),
    question: input.question,
    lang: asLang(encounter.language),
    forbidden: forbiddenTerms(diagnoses),
    reassurances,
  });
  await requireLiveCase(encounter);
  const latest = await ownedEncounter(ctx, input.id);
  if (latest.status !== "Active" || (await closeIfExamOver(latest))) throw new Error(EXAM_OVER);
  if (latest.language !== encounter.language)
    throw new Error(
      "The interview language changed. Please send the question again / تغيّرت لغة المقابلة؛ أرسل السؤال مرة أخرى.",
    );
  const now = Date.now();
  const { error } = await admin.from("encounter_messages").insert([
    {
      encounter_id: encounter.id,
      role: "user",
      content: input.question,
      fact_ids: [],
      parts: [],
      created_at: new Date(now).toISOString(),
    },
    {
      encounter_id: encounter.id,
      role: "assistant",
      content: turn.reply,
      fact_ids: turn.factIds,
      parts: [{ intent: turn.intent, source: turn.source }],
      created_at: new Date(now + 1).toISOString(),
    },
  ]);
  if (error) {
    console.error("[encounter] message save failed", error.message);
    throw new Error("The answer could not be saved. Please send your question again.");
  }
  return { answer: turn.reply };
}

export async function requestExamination(ctx: Ctx, input: { id: string; examination: string }) {
  const encounter = await ownedEncounter(ctx, input.id);
  if (encounter.status !== "Active")
    throw new Error("Examinations can only be requested during the interview.");
  if (await closeIfExamOver(encounter)) throw new Error(EXAM_OVER);
  await requireLiveCase(encounter);
  const { data: existing, error: existingError } = await admin
    .from("encounter_actions")
    .select("id,details")
    .eq("encounter_id", encounter.id)
    .limit(200);
  if (existingError) throw new Error("Could not load previous examination requests.");
  const previous = (existing ?? []).find(
    (a) => asObject(a.details)["examination"] === input.examination,
  );
  if (previous)
    return { available: asObject(previous.details)["available"] !== false, repeated: true };
  const { data: exam, error: examError } = await admin
    .from("examinations")
    .select("*")
    .eq("case_id", encounter.case_id)
    .eq("id", input.examination)
    .maybeSingle();
  if (examError) throw new Error("Could not load the examination.");
  const catalog = EXAM_CATALOG.find((e) => e.id === input.examination);
  if (!exam) {
    if (!catalog) throw new Error("That examination does not exist.");
    const { error } = await admin.from("encounter_actions").insert({
      encounter_id: encounter.id,
      kind: "examination_unavailable",
      description: catalog.en,
      details: { examination: catalog.id, available: false },
    });
    if (error) throw new Error("Could not record the request.");
    return { available: false, repeated: false };
  }
  const { error } = await admin.from("encounter_actions").insert({
    encounter_id: encounter.id,
    kind: "examination",
    description: exam.name,
    details: {
      examination: exam.id,
      available: true,
      result: exam.result,
      result_ar: exam.result_ar,
      image_path: exam.image_path,
    },
  });
  if (error) throw new Error("Could not save the examination.");
  return { available: true, repeated: false };
}

/** Guided learning only. The guide is a separate tutor that is never given the diagnosis, the answer key or any result the student has not seen. */
export async function requestHint(ctx: Ctx, input: { id: string; question: string }) {
  const encounter = await ownedEncounter(ctx, input.id);
  if (asMode(encounter.mode) !== "Guided")
    throw new Error("Hints are only available in Guided learning.");
  if (encounter.status !== "Active") throw new Error("Hints are available during the interview.");
  await requireLiveCase(encounter);
  const [patient, keys, exams, messages, actions, c] = await Promise.all([
    patientOf(encounter.case_id),
    admin
      .from("clinical_keys")
      .select("diagnosis,pulpal_diagnosis,apical_diagnosis,differentials")
      .eq("case_id", encounter.case_id)
      .maybeSingle(),
    admin
      .from("examinations")
      .select("id,name,name_ar,recommended")
      .eq("case_id", encounter.case_id)
      .order("sort_order"),
    admin
      .from("encounter_messages")
      .select("role,content,fact_ids")
      .eq("encounter_id", encounter.id)
      .order("created_at")
      .order("id")
      .limit(600),
    admin
      .from("encounter_actions")
      .select("kind,description,details")
      .eq("encounter_id", encounter.id)
      .order("created_at")
      .limit(200),
    admin.from("clinical_cases").select("specialty").eq("id", encounter.case_id).maybeSingle(),
  ]);
  if (messages.error || actions.error || exams.error)
    throw new Error("Could not load the encounter.");
  if ((actions.data ?? []).filter((a) => a.kind === "hint").length >= MAX_HINTS)
    throw new Error(`You have used all ${MAX_HINTS} hints for this attempt.`);
  const lang = asLang(encounter.language);
  const coverage = historyCoverage(patient.facts, coveredFacts(messages.data ?? []));
  const requested = new Set(
    (actions.data ?? [])
      .map((a) => asObject(a.details)["examination"])
      .filter((x): x is string => typeof x === "string"),
  );
  const pending = (exams.data ?? [])
    .filter((e) => e.recommended && !requested.has(e.id))
    .map((e) => (lang === "ar" && e.name_ar) || e.name);
  const hint = await guideHint({
    lang,
    specialty: c.data?.specialty ?? "Dentistry",
    chiefComplaint: patient.identity.chiefComplaint,
    openAreas: FACT_CATEGORIES.filter((k) => coverage[k].covered < coverage[k].total),
    exploredAreas: FACT_CATEGORIES.filter(
      (k) => coverage[k].total > 0 && coverage[k].covered === coverage[k].total,
    ),
    pendingExaminations: pending,
    examinationsDone: (actions.data ?? [])
      .filter((a) => a.kind === "examination")
      .map((a) => a.description),
    studentQuestions: (messages.data ?? [])
      .filter((m) => m.role === "user")
      .slice(-12)
      .map((m) => m.content),
    question: input.question,
    forbidden: forbiddenTerms([
      keys.data?.diagnosis ?? "",
      keys.data?.pulpal_diagnosis ?? "",
      keys.data?.apical_diagnosis ?? "",
      ...strings(keys.data?.differentials),
    ]),
  });
  const { error } = await admin.from("encounter_actions").insert({
    encounter_id: encounter.id,
    kind: "hint",
    description: "Hint",
    details: { question: input.question, hint },
  });
  if (error) throw new Error("The hint could not be saved. Please ask again.");
  return { hint };
}

export async function saveExamNote(
  ctx: Ctx,
  input: { id: string; actionId: string; note: string },
) {
  const encounter = await ownedEncounter(ctx, input.id);
  if (encounter.status === "Completed") throw new Error("This attempt is locked.");
  const { data: action } = await admin
    .from("encounter_actions")
    .select("id,details")
    .eq("id", input.actionId)
    .eq("encounter_id", encounter.id)
    .maybeSingle();
  if (!action) throw new Error("Examination not found.");
  const { error } = await admin
    .from("encounter_actions")
    .update({ details: { ...asObject(action.details), note: input.note } })
    .eq("id", action.id);
  if (error) throw new Error("Could not save the note.");
  return { saved: true };
}

export async function saveNotes(ctx: Ctx, input: { id: string; notes: string }) {
  const encounter = await ownedEncounter(ctx, input.id);
  if (encounter.status === "Completed") throw new Error("This attempt is locked.");
  const { error } = await admin
    .from("encounters")
    .update({ notes: input.notes })
    .eq("id", encounter.id);
  if (error) throw new Error("Could not save your notes.");
  return { saved: true };
}

export async function setLanguage(ctx: Ctx, input: { id: string; lang: Lang }) {
  const encounter = await ownedEncounter(ctx, input.id);
  if (encounter.status === "Completed") throw new Error("This attempt is locked.");
  const { error } = await admin
    .from("encounters")
    .update({ language: input.lang })
    .eq("id", encounter.id);
  if (error) throw new Error("Could not save the interview language / تعذّر حفظ لغة المقابلة.");
  return { saved: true };
}

export async function endInterview(ctx: Ctx, id: string) {
  const encounter = await ownedEncounter(ctx, id);
  if (encounter.status !== "Active") return { saved: true };
  const { error } = await admin
    .from("encounters")
    .update({ status: "Reasoning", interview_ended_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error("Could not end the interview.");
  return { saved: true };
}

export async function saveDraft(ctx: Ctx, input: { id: string; data: Submission }) {
  const encounter = await ownedEncounter(ctx, input.id);
  if (encounter.status !== "Reasoning")
    throw new Error("Drafts can be saved once the interview has ended and before submission.");
  const { data: current } = await admin
    .from("encounter_submissions")
    .select("submitted_at")
    .eq("encounter_id", encounter.id)
    .maybeSingle();
  if (current?.submitted_at)
    throw new Error("This submission is final and can no longer be changed.");
  const payload = { data: input.data, updated_at: new Date().toISOString() };
  const result = current
    ? await admin
        .from("encounter_submissions")
        .update(payload)
        .eq("encounter_id", encounter.id)
        .is("submitted_at", null)
        .select("encounter_id")
        .maybeSingle()
    : await admin
        .from("encounter_submissions")
        .insert({ encounter_id: encounter.id, ...payload })
        .select("encounter_id")
        .maybeSingle();
  if (result.error || !result.data)
    throw new Error(
      "Draft not saved; the attempt may already be submitted. Refresh to check / لم تُحفظ المسودة؛ قد تكون المقابلة أُرسلت. حدّث الصفحة للتحقق.",
    );
  return { saved: true };
}

/** Saves the final submission first, then assesses it. A failed assessment leaves the saved submission ready to retry. */
export async function submitEncounter(ctx: Ctx, input: { id: string; data: Submission }) {
  const encounter = await ownedEncounter(ctx, input.id);
  const existing = await admin
    .from("assessment_results")
    .select("score")
    .eq("encounter_id", encounter.id)
    .maybeSingle();
  if (existing.error)
    throw new Error("Could not check the saved assessment / تعذّر التحقق من التقييم المحفوظ.");
  if (existing.data) {
    const score = assessmentScore(existing.data.score);
    if (score == null)
      throw new Error("The saved assessment has no score. Please ask your doctor to review it.");
    const { error } = await admin
      .from("encounters")
      .update({
        status: "Completed",
        completed_at: encounter.completed_at ?? new Date().toISOString(),
      })
      .eq("id", encounter.id);
    if (error)
      throw new Error(
        "Your report is saved. Retry to update the attempt status / تقريرك محفوظ؛ أعد المحاولة لتحديث الحالة.",
      );
    return { total: score };
  }
  if (encounter.status !== "Reasoning")
    throw new Error("End the interview before submitting / أنهِ المقابلة قبل الإرسال.");
  await requireLiveCase(encounter);
  const config = await admin
    .from("clinical_keys")
    .select("rubric")
    .eq("case_id", encounter.case_id)
    .maybeSingle();
  const rubric = rubricSchema.safeParse(config.data?.rubric);
  const problems = rubric.success
    ? assessmentProblems(rubric.data)
    : ["Missing assessment rubric / معايير التقييم غير مكتملة."];
  if (config.error || problems.length)
    throw new AiError(
      `A doctor must complete the rubric before final submission / يجب أن يكمل الطبيب المعايير قبل الإرسال: ${problems.join(" ")}`,
    );
  const current = await admin
    .from("encounter_submissions")
    .select("data,submitted_at")
    .eq("encounter_id", encounter.id)
    .maybeSingle();
  if (current.error) throw new Error("Could not load the saved submission.");
  let submission = input.data;
  if (current.data?.submitted_at) submission = submissionDraftSchema.parse(current.data.data ?? {});
  else {
    const missing = missingSubmissionFields(submission);
    if (missing.length) throw new Error(`Please complete / أكمل: ${missing.join(", ")}.`);
    const now = new Date().toISOString();
    const payload = { data: submission, submitted_at: now, updated_at: now };
    const saved = current.data
      ? await admin
          .from("encounter_submissions")
          .update(payload)
          .eq("encounter_id", encounter.id)
          .is("submitted_at", null)
          .select("data")
          .maybeSingle()
      : await admin
          .from("encounter_submissions")
          .insert({ encounter_id: encounter.id, ...payload })
          .select("data")
          .maybeSingle();
    if (saved.error || !saved.data) {
      const locked = await admin
        .from("encounter_submissions")
        .select("data,submitted_at")
        .eq("encounter_id", encounter.id)
        .maybeSingle();
      if (locked.error || !locked.data?.submitted_at)
        throw new Error(
          "Could not save your final answer. Your draft is kept / تعذّر حفظ الإجابة النهائية؛ مسودتك محفوظة.",
        );
      submission = submissionDraftSchema.parse(locked.data.data);
    }
  }
  const report = await assess(encounter, submission);
  await requireLiveCase(encounter);
  const stored = await admin.from("assessment_results").insert({
    encounter_id: encounter.id,
    submission,
    report,
    status: "Pending Doctor Review",
    score: report.total,
    original_score: report.total,
  });
  let total = report.total;
  if (stored.error) {
    const concurrent = await admin
      .from("assessment_results")
      .select("score")
      .eq("encounter_id", encounter.id)
      .maybeSingle();
    if (concurrent.error || !concurrent.data)
      throw new AiError(
        "Your final answer is saved but its report could not be stored. Retry the assessment / إجابتك محفوظة لكن تعذّر حفظ التقرير؛ أعد التقييم.",
      );
    const score = assessmentScore(concurrent.data.score);
    if (score == null)
      throw new AiError("The saved assessment has no score. Please ask your doctor to review it.");
    total = score;
  }
  const completed = await admin
    .from("encounters")
    .update({ status: "Completed", completed_at: new Date().toISOString() })
    .eq("id", encounter.id);
  if (completed.error)
    throw new AiError(
      "The report is saved. Retry to finish updating the attempt / التقرير محفوظ؛ أعد المحاولة لتحديث حالة المقابلة.",
    );
  return { total };
}

async function assess(encounter: EncounterRow, submission: Submission): Promise<AssessmentReport> {
  const lang = asLang(encounter.language);
  const [patient, keys, exams, messages, actions, clinicalCase] = await Promise.all([
    patientOf(encounter.case_id),
    admin.from("clinical_keys").select("*").eq("case_id", encounter.case_id).maybeSingle(),
    admin
      .from("examinations")
      .select("id,name,recommended,interpretation")
      .eq("case_id", encounter.case_id)
      .order("sort_order"),
    admin
      .from("encounter_messages")
      .select("role,content,fact_ids")
      .eq("encounter_id", encounter.id)
      .order("created_at")
      .order("id")
      .limit(600),
    admin
      .from("encounter_actions")
      .select("kind,description,details")
      .eq("encounter_id", encounter.id)
      .order("created_at")
      .limit(200),
    admin
      .from("clinical_cases")
      .select("summary,summary_ar,learning_objectives")
      .eq("id", encounter.case_id)
      .maybeSingle(),
  ]);
  if (
    !keys.data ||
    keys.error ||
    exams.error ||
    messages.error ||
    actions.error ||
    clinicalCase.error
  )
    throw new Error("Could not load the assessment evidence. Your submission is saved.");
  const rubric = rubricSchema.parse(keys.data.rubric);
  const problems = assessmentProblems(rubric);
  if (problems.length)
    throw new AiError(
      `The doctor must complete the rubric before assessment / يجب أن يكمل الطبيب المعايير: ${problems.join(" ")}`,
    );
  const covered = coveredFacts(messages.data ?? []);
  const requested = new Set<string>();
  const shown: { examination: string; result: string }[] = [];
  for (const a of actions.data ?? []) {
    if (a.kind !== "examination") continue;
    const d = asObject(a.details);
    if (d["available"] === false || typeof d["examination"] !== "string") continue;
    requested.add(d["examination"]);
    shown.push({
      examination: a.description,
      result:
        lang === "ar" && typeof d["result_ar"] === "string" && d["result_ar"]
          ? d["result_ar"]
          : typeof d["result"] === "string"
            ? d["result"]
            : "",
    });
  }
  const examList = exams.data ?? [];
  const judged = rubric.filter(
    (r) => r.key !== "history" && r.key !== "examination" && r.items.length > 0,
  );
  const judgement = await judgeChecklists({
    lang,
    checklists: judged.map((r) => ({
      key: r.key,
      category: r.category,
      criteria: r.criteria,
      items: r.items,
    })),
    answerKey: {
      diagnosis: keys.data.diagnosis,
      pulpal_diagnosis: keys.data.pulpal_diagnosis,
      apical_diagnosis: keys.data.apical_diagnosis,
      differentials: keys.data.differentials,
      reasoning: keys.data.reasoning,
      interpretation: keys.data.interpretation,
      radiographic_interpretation: keys.data.radiographic_interpretation,
      treatment_plan: keys.data.treatment_plan,
      follow_up: keys.data.follow_up,
      patient_education: keys.data.patient_education,
      critical_findings: keys.data.critical_findings,
    },
    transcript: (messages.data ?? []).map((m) => ({
      speaker: m.role === "user" ? "student" : "patient",
      text: m.content,
    })),
    examinations: shown,
    submission,
  });
  const ar = lang === "ar";
  const missedFacts = patient.facts.filter((f) => !covered.has(f.id));
  const indicated = examList.filter((e) => e.recommended);
  const missedExams = indicated.filter((e) => !requested.has(e.id));
  const extraExams = examList.filter((e) => !e.recommended && requested.has(e.id));
  const categories: ReportCategory[] = rubric.map((r) => {
    if (r.key === "history") {
      const got = patient.facts.filter((f) => covered.has(f.id));
      return {
        key: r.key,
        category: r.category,
        maximum: r.weight,
        score: coverageScore(patient.facts, covered, r.weight),
        explanation: ar
          ? `استخلصتَ ${got.length} من ${patient.facts.length} معلومة من المريض. المعلومات الأساسية تُحتسب مضاعفة.`
          : `You elicited ${got.length} of ${patient.facts.length} pieces of information from the patient. Critical information counts double.`,
        evidence: got.map((f) => f.topic),
        expected: r.criteria,
        advice: missedFacts.length
          ? ar
            ? `في المرة القادمة اسأل عن: ${missedFacts
                .slice(0, 5)
                .map((f) => f.topic)
                .join("؛ ")}.`
            : `Next time ask about: ${missedFacts
                .slice(0, 5)
                .map((f) => f.topic)
                .join("; ")}.`
          : ar
            ? "قصة مرضية كاملة."
            : "A complete history.",
        items: [],
      };
    }
    if (r.key === "examination") {
      return {
        key: r.key,
        category: r.category,
        maximum: r.weight,
        score: examScore(examList, requested, r.weight),
        explanation: ar
          ? `طلبتَ ${indicated.length - missedExams.length} من ${indicated.length} فحصًا مستطبًّا.${extraExams.length ? ` وطلبتَ أيضًا ${extraExams.length} فحصًا غير ضروري لهذه الحالة.` : ""}`
          : `You requested ${indicated.length - missedExams.length} of the ${indicated.length} indicated examinations.${extraExams.length ? ` You also requested ${extraExams.length} that added little in this case.` : ""}`,
        evidence: examList.filter((e) => requested.has(e.id)).map((e) => e.name),
        expected: r.criteria,
        advice: missedExams.length
          ? ar
            ? `فحوص لم تُطلب: ${missedExams.map((e) => e.name).join("؛ ")}.`
            : `Not requested: ${missedExams.map((e) => e.name).join("; ")}.`
          : ar
            ? "اختيار مناسب للفحوص."
            : "Appropriate selection of examinations.",
        items: [],
      };
    }
    const j = judgement.categories.find((c) => c.key === r.key);
    const verdicts: Record<string, Verdict | undefined> = Object.fromEntries(
      (j?.items ?? []).map((i) => [i.id, i.verdict]),
    );
    return {
      key: r.key,
      category: r.category,
      maximum: r.weight,
      score: checklistScore(
        r.items.map((i) => i.id),
        verdicts,
        r.weight,
      ),
      explanation: j?.explanation ?? "",
      evidence: [],
      expected: r.key === "diagnosis" ? keys.data!.diagnosis : r.criteria,
      advice: j?.advice ?? "",
      items: r.items.map((i) => {
        const v = j?.items.find((x) => x.id === i.id);
        return {
          id: i.id,
          text: i.text,
          verdict: v?.verdict ?? "not_met",
          evidence: v?.evidence ?? "",
        };
      }),
    };
  });
  const total = reportTotal(categories);
  return {
    version: 2,
    total,
    level: performanceLevel(total),
    summary: judgement.summary,
    categories,
    strengths: judgement.strengths.slice(0, 6),
    weaknesses: judgement.weaknesses.slice(0, 6),
    missed: [...missedFacts.map((f) => f.topic), ...missedExams.map((e) => e.name)],
    incorrect: judgement.incorrect.slice(0, 6),
    recommendations: judgement.recommendations.slice(0, 6),
    coverage: historyCoverage(patient.facts, covered),
    mode: asMode(encounter.mode),
    hints: (actions.data ?? []).filter((a) => a.kind === "hint").length,
    // Copied from the doctor-approved answer key at assessment time, so the report always matches the version the student practised on.
    teaching: {
      case_summary: (ar && clinicalCase.data?.summary_ar) || clinicalCase.data?.summary || "",
      diagnosis: keys.data.diagnosis,
      pulpal_diagnosis: keys.data.pulpal_diagnosis,
      apical_diagnosis: keys.data.apical_diagnosis,
      differentials: strings(keys.data.differentials),
      positive_findings: strings(keys.data.critical_findings),
      negative_findings: strings(keys.data.negative_findings),
      missed_history: missedFacts.map((f) => f.topic),
      missing_investigations: missedExams.map((e) => e.name),
      unnecessary_investigations: extraExams.map((e) => e.name),
      interpretation: keys.data.interpretation,
      investigation_notes: examList
        .filter((e) => e.interpretation && (e.recommended || requested.has(e.id)))
        .map((e) => ({ name: e.name, interpretation: e.interpretation })),
      radiographic_interpretation: keys.data.radiographic_interpretation,
      reasoning: keys.data.reasoning,
      treatment_plan: keys.data.treatment_plan,
      follow_up: keys.data.follow_up,
      patient_education: keys.data.patient_education,
      common_mistakes: strings(keys.data.common_mistakes),
      objectives: strings(clinicalCase.data?.learning_objectives).length
        ? strings(clinicalCase.data?.learning_objectives)
        : strings(keys.data.objectives),
      references: verifiedReferences(keys.data.reading_list),
    },
  };
}

export async function speakMessage(ctx: Ctx, input: { id: string; messageId: string }) {
  const { data: message } = await ctx.supabase
    .from("encounter_messages")
    .select("content,role,encounter_id")
    .eq("id", input.messageId)
    .eq("encounter_id", input.id)
    .maybeSingle();
  if (!message || message.role !== "assistant") throw new Error("Message not found.");
  const { data: encounter } = await ctx.supabase
    .from("encounters")
    .select("case_id")
    .eq("id", input.id)
    .maybeSingle();
  if (!encounter) throw new Error("Encounter not found.");
  const { data: patient } = await admin
    .from("patient_facts")
    .select("voice,personality_type")
    .eq("case_id", encounter.case_id)
    .maybeSingle();
  return speak(
    message.content.slice(0, 700),
    patient?.voice ?? "Kore",
    patient?.personality_type ?? "calm",
  );
}

export async function transcribeVoice(file: Blob, lang: Lang) {
  if (file.size < 1024)
    throw new Error("That recording was too short. Hold the button and speak, then try again.");
  if (file.size > 8 * 1024 * 1024)
    throw new Error("That recording is too long. Keep each question under a minute.");
  const text = await transcribe(file, lang);
  if (!text) throw new Error("No speech was heard. Please try again.");
  return { text: text.slice(0, 1500) };
}

/* ---------- Student dashboard ---------- */

export async function studentDashboard(ctx: Ctx) {
  const [cases, encounters] = await Promise.all([
    ctx.supabase
      .from("clinical_cases")
      .select(
        "id,title,title_ar,specialty,difficulty,topic,case_type,summary,summary_ar,patient_public,estimated_minutes,version,ai_generated,university_id",
      )
      .eq("status", "Published")
      .order("published_at", { ascending: false })
      .order("id")
      .limit(200),
    ctx.supabase
      .from("encounters")
      .select(
        "id,case_id,title,status,mode,language,attempt_number,created_at,completed_at,assessment_results(score,status,clinical_rating,report)",
      )
      .eq("user_id", ctx.userId)
      .eq("is_preview", false)
      .order("created_at", { ascending: false })
      .order("id")
      .limit(500),
  ]);
  if (cases.error || encounters.error)
    throw new Error("Could not load your workspace. Please try again.");
  const caseList = await Promise.all(
    cases.data.map(async (c) => {
      const p = patientPublicSchema.parse(c.patient_public ?? {});
      return {
        id: c.id,
        title: c.title,
        title_ar: c.title_ar,
        specialty: c.specialty,
        difficulty: c.difficulty,
        topic: c.topic,
        case_type: c.case_type,
        summary: c.summary,
        summary_ar: c.summary_ar,
        estimated_minutes: c.estimated_minutes,
        patient: { ...p, portrait: await mediaUrl(p.portrait, c.university_id) },
      };
    }),
  );
  // Specialty and level of every case the student has attempted, including cases since withdrawn.
  const attempted = [...new Set(encounters.data.map((e) => e.case_id))];
  const { data: caseMeta } = attempted.length
    ? await admin.from("clinical_cases").select("id,specialty,difficulty,topic").in("id", attempted)
    : { data: [] };
  const metaOf = new Map((caseMeta ?? []).map((c) => [c.id, c]));
  const sums = new Map<
    string,
    { category: string; got: number; max: number; low: number; seen: number }
  >();
  const areas = new Map<string, { missed: number; seen: number }>();
  const bySpecialty = new Map<string, { total: number; count: number }>();
  const attempts = encounters.data.map((e) => {
    const a = Array.isArray(e.assessment_results) ? e.assessment_results[0] : e.assessment_results;
    let communication_percent: number | null = null;
    let reasoning_percent: number | null = null;
    if (a) {
      const report = reportSchema.safeParse(a.report);
      if (report.success) {
        for (const c of report.data.categories) {
          const s = sums.get(c.key) ?? { category: c.category, got: 0, max: 0, low: 0, seen: 0 };
          s.got += c.score;
          s.max += c.maximum;
          s.seen += 1;
          if (c.maximum > 0 && c.score / c.maximum < 0.6) s.low += 1;
          sums.set(c.key, s);
          if (c.key === "communication" && c.maximum > 0)
            communication_percent = Math.round((100 * c.score) / c.maximum);
          if (c.key === "reasoning" && c.maximum > 0)
            reasoning_percent = Math.round((100 * c.score) / c.maximum);
        }
        for (const [area, v] of Object.entries(report.data.coverage)) {
          if (!v.total) continue;
          const s = areas.get(area) ?? { missed: 0, seen: 0 };
          s.seen += 1;
          if (v.covered < v.total) s.missed += 1;
          areas.set(area, s);
        }
      }
      const specialty = metaOf.get(e.case_id)?.specialty;
      const score = assessmentScore(a.score);
      if (specialty && score != null) {
        const s = bySpecialty.get(specialty) ?? { total: 0, count: 0 };
        s.total += score;
        s.count += 1;
        bySpecialty.set(specialty, s);
      }
    }
    const specialty = metaOf.get(e.case_id)?.specialty ?? null;
    return {
      id: e.id,
      case_id: e.case_id,
      title: e.title,
      specialty,
      status: e.status,
      mode: asMode(e.mode),
      language: e.language,
      attempt: e.attempt_number,
      created_at: e.created_at,
      completed_at: e.completed_at,
      score: assessmentScore(a?.score),
      review: a?.status ?? null,
      clinical_rating: a?.clinical_rating ?? null,
      communication_percent,
      reasoning_percent,
    };
  });
  const skills = [...sums.entries()]
    .map(([key, s]) => ({
      key,
      category: s.category,
      percent: s.max ? Math.round((100 * s.got) / s.max) : 0,
      attempts: s.seen,
      low_count: s.low,
    }))
    .sort((a, b) => b.percent - a.percent);
  const scored = attempts.filter((a) => a.score != null).reverse();
  const best: Record<string, number> = {};
  for (const a of scored) best[a.case_id] = Math.max(best[a.case_id] ?? 0, a.score ?? 0);
  const specialties = [...bySpecialty.entries()].map(([specialty, s]) => ({
    specialty,
    average: Math.round((10 * s.total) / s.count) / 10,
    attempts: s.count,
  }));
  const target = nextDifficulty(
    scored.map((a) => ({
      difficulty: metaOf.get(a.case_id)?.difficulty ?? "",
      score: a.score ?? 0,
    })),
  );
  const repeated = [
    ...[...sums.entries()]
      .filter(([, s]) => s.low >= 2)
      .map(([key, s]) => ({
        kind: "criterion" as const,
        key,
        label: s.category,
        count: s.low,
        of: s.seen,
      })),
    ...[...areas.entries()]
      .filter(([, s]) => s.missed >= 2)
      .map(([key, s]) => ({
        kind: "history" as const,
        key,
        label: key,
        count: s.missed,
        of: s.seen,
      })),
  ]
    .sort((a, b) => b.count / b.of - a.count / a.of)
    .slice(0, 6);
  const xp = computeStudentXp(attempts);
  const myClinicalCases = buildMyClinicalCases(attempts);
  return {
    cases: caseList,
    attempts,
    skills,
    xp,
    myClinicalCases,
    adaptive: {
      target,
      weak: skills.filter((s) => s.percent < PASS_MARK).reverse(),
      specialties,
      repeated,
      recommended: recommendCases(
        caseList,
        best,
        specialties.filter((s) => s.average < PASS_MARK).map((s) => s.specialty),
        target,
      ).slice(0, 4),
    },
  };
}
