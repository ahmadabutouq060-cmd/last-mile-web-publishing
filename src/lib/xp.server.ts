import { supabaseAdmin as admin } from "@/integrations/supabase/client.server";
import { type Ctx, requireAdmin, requireUniversity } from "./account.server";
import { extTable } from "./additive-db";
import { audit } from "./provision.server";
import { DEFAULT_LEVEL_THRESHOLDS, DEFAULT_XP_RULES, type XpEventKind } from "./xp";

/**
 * Idempotent server-only XP transaction writer.
 * Relies on UNIQUE (event_id) in `public.xp_transactions` so duplicate calls never double-award.
 */
export async function recordXpTransaction(input: {
  universityId: string;
  studentId: string;
  eventId: string;
  eventKind: XpEventKind;
  encounterId?: string | null;
  caseId?: string | null;
  xpAmount: number;
  reason: string;
}): Promise<{ awarded: boolean; duplicate: boolean }> {
  if (input.xpAmount <= 0) return { awarded: false, duplicate: false };
  const { error } = await extTable(admin, "xp_transactions").insert({
    university_id: input.universityId,
    student_id: input.studentId,
    event_id: input.eventId,
    event_kind: input.eventKind,
    encounter_id: input.encounterId ?? null,
    case_id: input.caseId ?? null,
    xp_amount: Math.floor(input.xpAmount),
    reason: input.reason,
  });
  if (error) {
    if (error.code === "23505") return { awarded: false, duplicate: true };
    throw new Error("Could not record XP transaction.");
  }
  return { awarded: true, duplicate: false };
}

export async function getUniversityXpConfig(ctx: Ctx) {
  const universityId = await requireUniversity(ctx);
  const [rulesRes, levelsRes, settingsRes] = await Promise.all([
    extTable(ctx.supabase, "xp_rules")
      .select("event_kind,xp_amount")
      .eq("university_id", universityId),
    extTable(ctx.supabase, "level_thresholds")
      .select("level,title,title_ar,min_xp")
      .eq("university_id", universityId)
      .order("level", { ascending: true }),
    extTable(ctx.supabase, "university_leaderboard_settings")
      .select("enabled,show_academic_year")
      .eq("university_id", universityId)
      .maybeSingle(),
  ]);
  if (rulesRes.error || levelsRes.error || settingsRes.error) {
    throw new Error("Could not load university XP settings.");
  }

  const rules = { ...DEFAULT_XP_RULES } as Record<string, number>;
  for (const r of rulesRes.data ?? []) {
    if (r.event_kind in rules) rules[r.event_kind] = Number(r.xp_amount);
  }
  const levels = (levelsRes.data?.length ?? 0) > 0 ? levelsRes.data : DEFAULT_LEVEL_THRESHOLDS;
  const leaderboard = {
    enabled: Boolean(settingsRes.data?.enabled ?? false),
    showAcademicYear: Boolean(settingsRes.data?.show_academic_year ?? true),
  };
  return { rules, levels, leaderboard };
}

export async function saveXpRule(ctx: Ctx, input: { eventKind: XpEventKind; xpAmount: number }) {
  const universityId = await requireAdmin(ctx);
  const { error } = await extTable(admin, "xp_rules").upsert(
    {
      university_id: universityId,
      event_kind: input.eventKind,
      xp_amount: input.xpAmount,
      updated_by: ctx.userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "university_id,event_kind" },
  );
  if (error) throw new Error("Could not save XP rule.");
  await audit({
    actor: ctx.userId,
    action: "xp_rule.updated",
    targetType: "university",
    targetId: universityId,
    targetLabel: input.eventKind,
    notes: `Set XP amount to ${input.xpAmount}`,
  });
  return { saved: true };
}

export async function saveLeaderboardSettings(
  ctx: Ctx,
  input: { enabled: boolean; showAcademicYear: boolean },
) {
  const universityId = await requireAdmin(ctx);
  const { error } = await extTable(admin, "university_leaderboard_settings").upsert(
    {
      university_id: universityId,
      enabled: input.enabled,
      show_academic_year: input.showAcademicYear,
      updated_by: ctx.userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "university_id" },
  );
  if (error) throw new Error("Could not save leaderboard settings.");
  await audit({
    actor: ctx.userId,
    action: "leaderboard.settings_updated",
    targetType: "university",
    targetId: universityId,
    targetLabel: input.enabled ? "Enabled" : "Disabled",
    notes: `Show academic year: ${input.showAcademicYear}`,
  });
  return { saved: true };
}

export async function getUniversityLeaderboard(ctx: Ctx) {
  await requireUniversity(ctx);
  const { data, error } = await extTable(ctx.supabase, "university_leaderboard_v")
    .select("display_alias,academic_year,total_xp,unique_cases_completed,rank_position")
    .order("rank_position", { ascending: true })
    .limit(50);
  if (error) throw new Error("Could not load university leaderboard.");
  return (data ?? []) as {
    display_alias: string;
    academic_year: string | null;
    total_xp: number;
    unique_cases_completed: number;
    rank_position: number;
  }[];
}
