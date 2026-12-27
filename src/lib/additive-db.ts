import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export const HELP_STATUSES = ["Pending", "In Progress", "Answered", "Resolved"] as const;
export type HelpStatus = (typeof HELP_STATUSES)[number];

export const helpRequestCreateSchema = z.object({
  caseId: z.string().uuid().nullable().optional(),
  encounterId: z.string().uuid().nullable().optional(),
  question: z.string().trim().min(5).max(4000),
});

export const helpResponseCreateSchema = z.object({
  requestId: z.string().uuid(),
  body: z.string().trim().min(1).max(4000),
  status: z.enum(HELP_STATUSES).optional(),
});

export const helpStatusUpdateSchema = z.object({
  requestId: z.string().uuid(),
  status: z.enum(HELP_STATUSES),
});

export const challengeSubmitSchema = z.object({
  challengeId: z.string().uuid(),
  answer: z.string().trim().min(1).max(2000),
});

export const xpRuleUpdateSchema = z.object({
  eventKind: z.enum([
    "case_completion",
    "excellent_bonus",
    "virtual_patient_session",
    "approved_quiz",
    "error_identification",
    "learning_objective",
    "repeat_improvement",
  ]),
  xpAmount: z.number().int().min(0).max(1000),
});

export const leaderboardSettingsSchema = z.object({
  enabled: z.boolean(),
  showAcademicYear: z.boolean(),
});

export const materialRegisterSchema = z.object({
  filename: z.string().trim().min(1).max(200),
  mimeType: z.enum([
    "application/pdf",
    "text/plain",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ]),
  sizeBytes: z
    .number()
    .int()
    .min(1)
    .max(25 * 1024 * 1024),
  extractedText: z.string().trim().min(20).max(120_000),
  storagePath: z.string().trim().min(1).max(300).optional(),
});

export const materialGenerateCaseSchema = z.object({
  materialId: z.string().uuid(),
  specialty: z.string().trim().min(2).max(60).default("Endodontics"),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced", "Expert"]).default("Intermediate"),
  instructions: z.string().trim().max(1000).default(""),
});

/**
 * Helper for existing extension queries on this project's managed Lovable Cloud.
 * Schema and generated types are maintained through the approved migration workflow.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function extTable(client: SupabaseClient<Database>, name: string): any {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (client as any).from(name);
}
