import { supabaseAdmin as admin } from "@/integrations/supabase/client.server";
import { type Ctx, requireAdmin, requireClinician, requireUniversity } from "./account.server";
import { extTable, type HelpStatus } from "./additive-db";
import { audit } from "./provision.server";

export type HelpRequestRow = {
  id: string;
  university_id: string;
  student_id: string;
  assigned_doctor_id: string | null;
  case_id: string | null;
  encounter_id: string | null;
  status: HelpStatus;
  question: string;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
};

export type HelpResponseRow = {
  id: string;
  request_id: string;
  author_id: string;
  body: string;
  attachment_path: string | null;
  created_at: string;
};

/**
 * Pure helper: selects the assigned doctor for a student, or null (university admin fallback).
 */
export function resolveAssignedDoctor(
  links: readonly { doctor_id: string; ended_at: string | null }[],
): string | null {
  const active = links.find((l) => l.ended_at === null);
  return active?.doctor_id ?? null;
}

export async function createHelpRequest(
  ctx: Ctx,
  input: {
    caseId?: string | null | undefined;
    encounterId?: string | null | undefined;
    question: string;
  },
) {
  const universityId = await requireUniversity(ctx);
  if (input.encounterId) {
    const { data: enc, error: encError } = await admin
      .from("encounters")
      .select("id,user_id,university_id,case_id")
      .eq("id", input.encounterId)
      .maybeSingle();
    if (encError || !enc || enc.user_id !== ctx.userId || enc.university_id !== universityId) {
      throw new Error("That encounter is not available to your account.");
    }
  }
  if (input.caseId) {
    const { data: c, error: cError } = await admin
      .from("clinical_cases")
      .select("id,university_id,status")
      .eq("id", input.caseId)
      .maybeSingle();
    if (cError || !c || c.university_id !== universityId) {
      throw new Error("That clinical case is not available in your university.");
    }
  }

  const { data: links, error: linkError } = await admin
    .from("doctor_students")
    .select("doctor_id,ended_at")
    .eq("student_id", ctx.userId)
    .is("ended_at", null)
    .order("created_at", { ascending: false })
    .limit(5);
  if (linkError) throw new Error("Could not resolve your supervising doctor.");

  const assignedDoctorId = resolveAssignedDoctor(links ?? []);

  const { data: created, error } = await extTable(admin, "supervisor_help_requests")
    .insert({
      university_id: universityId,
      student_id: ctx.userId,
      assigned_doctor_id: assignedDoctorId,
      case_id: input.caseId ?? null,
      encounter_id: input.encounterId ?? null,
      status: "Pending",
      question: input.question,
    })
    .select("*")
    .single();
  if (error || !created) throw new Error("Could not create your help request.");

  await audit({
    actor: ctx.userId,
    action: "help_request.created",
    targetType: "help_request",
    targetId: created.id,
    targetLabel: input.question.slice(0, 80),
    notes: assignedDoctorId ? "Assigned to doctor" : "Routed to university admin fallback",
  });

  return created as HelpRequestRow;
}

export async function listMyHelpRequests(ctx: Ctx) {
  await requireUniversity(ctx);
  const { data: requests, error } = await extTable(ctx.supabase, "supervisor_help_requests")
    .select("*")
    .eq("student_id", ctx.userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error("Could not load your help requests.");

  const rows = (requests ?? []) as HelpRequestRow[];
  const ids = rows.map((r) => r.id);
  const { data: responses, error: respError } = ids.length
    ? await extTable(ctx.supabase, "supervisor_help_responses")
        .select("*")
        .in("request_id", ids)
        .order("created_at", { ascending: true })
    : { data: [], error: null };
  if (respError) throw new Error("Could not load help responses.");

  const grouped = new Map<string, HelpResponseRow[]>();
  for (const r of (responses ?? []) as HelpResponseRow[]) {
    const list = grouped.get(r.request_id) ?? [];
    list.push(r);
    grouped.set(r.request_id, list);
  }

  return rows.map((r) => ({ ...r, responses: grouped.get(r.id) ?? [] }));
}

export async function listSupervisorHelpQueue(ctx: Ctx) {
  const universityId = await requireClinician(ctx);
  const { data: requests, error } = await extTable(ctx.supabase, "supervisor_help_requests")
    .select("*")
    .eq("university_id", universityId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Could not load supervisor help requests.");

  const rows = (requests ?? []) as HelpRequestRow[];
  const ids = rows.map((r) => r.id);
  const studentIds = [...new Set(rows.map((r) => r.student_id))];

  const [respRes, profRes] = await Promise.all([
    ids.length
      ? extTable(ctx.supabase, "supervisor_help_responses")
          .select("*")
          .in("request_id", ids)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    studentIds.length
      ? admin.from("profiles").select("id,display_name,email").in("id", studentIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (respRes.error || profRes.error) throw new Error("Could not load help request details.");

  const names = new Map(
    (profRes.data ?? []).map((p) => [p.id, p.display_name || p.email || "Student"]),
  );
  const grouped = new Map<string, HelpResponseRow[]>();
  for (const r of (respRes.data ?? []) as HelpResponseRow[]) {
    const list = grouped.get(r.request_id) ?? [];
    list.push(r);
    grouped.set(r.request_id, list);
  }

  return rows.map((r) => ({
    ...r,
    student_name: names.get(r.student_id) ?? "Student",
    responses: grouped.get(r.id) ?? [],
  }));
}

export async function respondToHelpRequest(
  ctx: Ctx,
  input: { requestId: string; body: string; status?: HelpStatus | undefined },
) {
  const universityId = await requireUniversity(ctx);
  const { data: req, error: reqError } = await extTable(ctx.supabase, "supervisor_help_requests")
    .select("*")
    .eq("id", input.requestId)
    .eq("university_id", universityId)
    .maybeSingle();
  if (reqError || !req) throw new Error("Help request not found or not permitted.");

  const row = req as HelpRequestRow;
  const isStudentOwner = row.student_id === ctx.userId;

  const { data: response, error: respError } = await extTable(admin, "supervisor_help_responses")
    .insert({
      request_id: row.id,
      author_id: ctx.userId,
      body: input.body,
    })
    .select("*")
    .single();
  if (respError || !response) throw new Error("Could not save your response.");

  const nextStatus: HelpStatus = isStudentOwner ? row.status : (input.status ?? "Answered");
  if (!isStudentOwner) {
    const { error: updError } = await extTable(admin, "supervisor_help_requests")
      .update({
        status: nextStatus,
        updated_at: new Date().toISOString(),
        resolved_at: nextStatus === "Resolved" ? new Date().toISOString() : null,
      })
      .eq("id", row.id);
    if (updError) throw new Error("Response saved, but status could not be updated.");
  }

  await audit({
    actor: ctx.userId,
    action: "help_request.responded",
    targetType: "help_request",
    targetId: row.id,
    targetLabel: nextStatus,
    notes: isStudentOwner ? "Student follow-up" : "Supervisor reply",
  });

  return response as HelpResponseRow;
}

export async function updateHelpRequestStatus(
  ctx: Ctx,
  input: { requestId: string; status: HelpStatus },
) {
  const universityId = await requireClinician(ctx);
  // Ensure callers updating unassigned requests are university admins
  const { data: req, error: reqError } = await extTable(ctx.supabase, "supervisor_help_requests")
    .select("*")
    .eq("id", input.requestId)
    .eq("university_id", universityId)
    .maybeSingle();
  if (reqError || !req) throw new Error("Help request not found or not permitted.");
  const row = req as HelpRequestRow;
  if (row.assigned_doctor_id && row.assigned_doctor_id !== ctx.userId) {
    await requireAdmin(ctx);
  }
  const { error } = await extTable(admin, "supervisor_help_requests")
    .update({
      status: input.status,
      updated_at: new Date().toISOString(),
      resolved_at: input.status === "Resolved" ? new Date().toISOString() : null,
    })
    .eq("id", row.id);
  if (error) throw new Error("Could not update help request status.");

  await audit({
    actor: ctx.userId,
    action: "help_request.status_changed",
    targetType: "help_request",
    targetId: row.id,
    targetLabel: input.status,
    notes: `Status changed to ${input.status}`,
  });

  return { ok: true, status: input.status };
}
