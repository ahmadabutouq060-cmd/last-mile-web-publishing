import { supabaseAdmin as admin } from "@/integrations/supabase/client.server";
import { type Ctx, requireUniversity } from "./account.server";
import { extTable } from "./additive-db";
import { recordXpTransaction } from "./xp.server";

export type PublicDailyChallenge = {
  id: string;
  university_id: string;
  scheduled_date: string;
  title: string;
  title_ar: string;
  objective: string;
  prompt: string;
  xp_reward: number;
  status: string;
};

export function normalizeAnswer(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Pure grader helper: checks student answer against server-only answer_key JSON.
 */
export function gradeChallengeAnswer(
  submitted: string,
  answerKey: { answer?: string; accepted?: string[] },
): boolean {
  const norm = normalizeAnswer(submitted);
  if (!norm) return false;
  const targets = [
    ...(typeof answerKey.answer === "string" ? [answerKey.answer] : []),
    ...(Array.isArray(answerKey.accepted) ? answerKey.accepted : []),
  ].map(normalizeAnswer);
  return targets.some((t) => t.length > 0 && t === norm);
}

/**
 * Reads strictly from `daily_challenges_public_v` — never exposes `daily_challenge_answer_keys`.
 */
export async function listPublicDailyChallenges(ctx: Ctx) {
  await requireUniversity(ctx);
  const { data, error } = await extTable(ctx.supabase, "daily_challenges_public_v")
    .select("*")
    .order("scheduled_date", { ascending: false })
    .limit(30);
  if (error) throw new Error("Could not load daily challenges.");
  return (data ?? []) as PublicDailyChallenge[];
}

export type ChallengeAttemptRow = {
  id: string;
  challenge_id: string;
  answer: string;
  is_correct: boolean;
  xp_awarded: number;
  created_at: string;
};

export async function listMyChallengeAttempts(ctx: Ctx): Promise<ChallengeAttemptRow[]> {
  await requireUniversity(ctx);
  const { data, error } = await extTable(ctx.supabase, "daily_challenge_attempts")
    .select("id,challenge_id,answer,is_correct,xp_awarded,created_at")
    .eq("student_id", ctx.userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error("Could not load your challenge history.");
  return (data ?? []) as ChallengeAttemptRow[];
}

/**
 * Grades a student's daily challenge submission server-side using the isolated
 * `daily_challenge_answer_keys` table, prevents duplicate attempts, and awards XP idempotently.
 */
export async function submitDailyChallengeAttempt(
  ctx: Ctx,
  input: { challengeId: string; answer: string },
) {
  const universityId = await requireUniversity(ctx);

  const { data: pub, error: pubError } = await extTable(ctx.supabase, "daily_challenges_public_v")
    .select("id,university_id,title,xp_reward,status")
    .eq("id", input.challengeId)
    .maybeSingle();
  if (pubError || !pub || pub.university_id !== universityId) {
    throw new Error("That daily challenge is not available in your university.");
  }

  const { data: keyRow, error: keyError } = await extTable(admin, "daily_challenge_answer_keys")
    .select("answer_key,explanation")
    .eq("challenge_id", input.challengeId)
    .maybeSingle();
  if (keyError || !keyRow) {
    throw new Error("This challenge has no validated answer key yet.");
  }

  const isCorrect = gradeChallengeAnswer(
    input.answer,
    (keyRow.answer_key ?? {}) as { answer?: string; accepted?: string[] },
  );
  const xpReward = isCorrect ? Math.max(0, Number(pub.xp_reward ?? 0)) : 0;

  const { data: attempt, error: insError } = await extTable(admin, "daily_challenge_attempts")
    .insert({
      challenge_id: input.challengeId,
      student_id: ctx.userId,
      answer: input.answer,
      is_correct: isCorrect,
      xp_awarded: xpReward,
    })
    .select("id,is_correct,xp_awarded,created_at")
    .single();
  if (insError) {
    if (insError.code === "23505") {
      throw new Error("You have already submitted an answer for this daily challenge.");
    }
    throw new Error("Could not record your challenge attempt.");
  }

  if (xpReward > 0) {
    await recordXpTransaction({
      universityId,
      studentId: ctx.userId,
      eventId: `xp:daily_challenge:${input.challengeId}:${ctx.userId}`,
      eventKind: "approved_quiz",
      xpAmount: xpReward,
      reason: `Daily challenge: ${pub.title}`,
    });
  }

  return {
    attemptId: attempt.id as string,
    isCorrect,
    xpAwarded: xpReward,
    explanation: String(keyRow.explanation ?? ""),
  };
}
