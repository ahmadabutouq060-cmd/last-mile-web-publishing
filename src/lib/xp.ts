import { PASS_MARK } from "./clinical";

/** Missing or malformed assessment values are not a scored attempt. Zero is valid. */
export function assessmentScore(value: unknown): number | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const score = Number(value);
  return Number.isFinite(score) ? score : null;
}

export const DEFAULT_XP_RULES = {
  case_completion: 50,
  excellent_bonus: 30,
  virtual_patient_session: 40,
  approved_quiz: 20,
  error_identification: 25,
  learning_objective: 30,
  repeat_improvement: 15,
} as const;

export type XpRules = {
  [K in keyof typeof DEFAULT_XP_RULES]: number;
};

export type LevelDefinition = {
  level: number;
  title: string;
  title_ar: string;
  minXp: number;
};

export const DEFAULT_LEVEL_THRESHOLDS: LevelDefinition[] = [
  { level: 1, title: "Beginner", title_ar: "مبتدئ", minXp: 0 },
  { level: 2, title: "Learner", title_ar: "متعلّم", minXp: 100 },
  { level: 3, title: "Developing", title_ar: "متطوّر", minXp: 250 },
  { level: 4, title: "Skilled", title_ar: "متمكّن", minXp: 450 },
  { level: 5, title: "Advanced", title_ar: "متقدّم", minXp: 700 },
  { level: 6, title: "Clinical Explorer", title_ar: "مستكشف سريري", minXp: 1000 },
  { level: 7, title: "Clinical Achiever", title_ar: "منجز سريري", minXp: 1400 },
  { level: 8, title: "Expert Learner", title_ar: "متعلّم خبير", minXp: 1900 },
  { level: 9, title: "Master Learner", title_ar: "متعلّم متقن", minXp: 2500 },
  { level: 10, title: "Elite Learner", title_ar: "متعلّم متميّز", minXp: 3200 },
];

export type XpEventKind =
  | "case_completion"
  | "excellent_bonus"
  | "virtual_patient_session"
  | "approved_quiz"
  | "error_identification"
  | "learning_objective"
  | "repeat_improvement";

export type XpTransaction = {
  eventId: string;
  kind: XpEventKind;
  encounterId: string;
  caseId: string;
  caseTitle: string;
  xp: number;
  occurredAt: string;
  reason: string;
};

export type AttemptSummaryForXp = {
  id: string;
  case_id: string;
  title: string;
  specialty?: string | null;
  status: string;
  attempt: number;
  created_at: string;
  completed_at: string | null;
  score: number | null;
  review: string | null;
  clinical_rating: string | null;
  communication_percent?: number | null;
  reasoning_percent?: number | null;
};

export type StudentXpSummary = {
  totalXp: number;
  level: LevelDefinition;
  nextLevel: LevelDefinition | null;
  progressPercent: number;
  xpToNext: number;
  transactions: XpTransaction[];
};

export function resolveLevel(
  totalXp: number,
  thresholds: readonly LevelDefinition[] = DEFAULT_LEVEL_THRESHOLDS,
): {
  level: LevelDefinition;
  nextLevel: LevelDefinition | null;
  progressPercent: number;
  xpToNext: number;
} {
  const sorted = [...thresholds].sort((a, b) => a.minXp - b.minXp);
  const safeXp = Math.max(0, Math.floor(totalXp));
  let current = sorted[0] ?? DEFAULT_LEVEL_THRESHOLDS[0]!;
  let next: LevelDefinition | null = null;

  for (let i = 0; i < sorted.length; i++) {
    const entry = sorted[i]!;
    if (safeXp >= entry.minXp) {
      current = entry;
      next = sorted[i + 1] ?? null;
    } else {
      break;
    }
  }

  if (!next) {
    return { level: current, nextLevel: null, progressPercent: 100, xpToNext: 0 };
  }

  const span = Math.max(1, next.minXp - current.minXp);
  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round(((safeXp - current.minXp) / span) * 100)),
  );
  return {
    level: current,
    nextLevel: next,
    progressPercent,
    xpToNext: Math.max(0, next.minXp - safeXp),
  };
}

/**
 * Computes verified XP strictly from completed, scored encounters.
 * Uses deterministic unique event IDs so the same qualifying event cannot award duplicate XP.
 */
export function computeStudentXp(
  attempts: readonly AttemptSummaryForXp[],
  rules: XpRules = DEFAULT_XP_RULES,
  thresholds: readonly LevelDefinition[] = DEFAULT_LEVEL_THRESHOLDS,
): StudentXpSummary {
  const seenEvents = new Set<string>();
  const transactions: XpTransaction[] = [];

  const pushTx = (tx: XpTransaction) => {
    if (tx.xp <= 0 || seenEvents.has(tx.eventId)) return;
    seenEvents.add(tx.eventId);
    transactions.push(tx);
  };

  // Process chronologically so improvement bonuses evaluate against prior attempts accurately.
  const completed = attempts
    .flatMap((a) => {
      const score = assessmentScore(a.score);
      return a.status === "Completed" && score != null ? [{ ...a, score }] : [];
    })
    .sort((a, b) => {
      const ta = new Date(a.completed_at ?? a.created_at).getTime();
      const tb = new Date(b.completed_at ?? b.created_at).getTime();
      return ta - tb;
    });

  const completedCaseRewarded = new Set<string>();
  const bestByCase = new Map<string, number>();

  for (const a of completed) {
    const score = a.score;
    const occurredAt = a.completed_at ?? a.created_at;

    // Award base case completion XP once per distinct case to prevent farming repeated attempts.
    if (!completedCaseRewarded.has(a.case_id)) {
      completedCaseRewarded.add(a.case_id);
      pushTx({
        eventId: `xp:case_complete:${a.case_id}`,
        kind: "case_completion",
        encounterId: a.id,
        caseId: a.case_id,
        caseTitle: a.title,
        xp: rules.case_completion,
        occurredAt,
        reason: "Completed eligible clinical case",
      });
    }

    // Award excellent bonus once per distinct case upon achieving >= 90.
    if (score >= 90) {
      pushTx({
        eventId: `xp:excellent:${a.case_id}`,
        kind: "excellent_bonus",
        encounterId: a.id,
        caseId: a.case_id,
        caseTitle: a.title,
        xp: rules.excellent_bonus,
        occurredAt,
        reason: "Excellent verified performance (90+)",
      });
    }

    const prevBest = bestByCase.get(a.case_id);
    if (prevBest != null && score > prevBest) {
      pushTx({
        eventId: `xp:improve:${a.id}`,
        kind: "repeat_improvement",
        encounterId: a.id,
        caseId: a.case_id,
        caseTitle: a.title,
        xp: rules.repeat_improvement,
        occurredAt,
        reason: `Improved score from ${prevBest} to ${score}`,
      });
    }
    bestByCase.set(a.case_id, prevBest == null ? score : Math.max(prevBest, score));
  }

  const totalXp = transactions.reduce((sum, tx) => sum + tx.xp, 0);
  const { level, nextLevel, progressPercent, xpToNext } = resolveLevel(totalXp, thresholds);

  return {
    totalXp,
    level,
    nextLevel,
    progressPercent,
    xpToNext,
    transactions: [...transactions].reverse(),
  };
}

export type MyClinicalCaseRow = {
  caseId: string;
  title: string;
  specialty: string | null;
  completedAt: string | null;
  attemptCount: number;
  latestScore: number | null;
  bestScore: number | null;
  communicationPercent: number | null;
  reasoningPercent: number | null;
  status: string;
  review: string | null;
  clinicalRating: string | null;
  latestEncounterId: string;
  needsImprovement: boolean;
};

/**
 * Aggregates a student's own encounter records into one summary row per clinical case.
 */
export function buildMyClinicalCases(
  attempts: readonly AttemptSummaryForXp[],
): MyClinicalCaseRow[] {
  const byCase = new Map<string, AttemptSummaryForXp[]>();
  for (const a of attempts) {
    const list = byCase.get(a.case_id) ?? [];
    list.push(a);
    byCase.set(a.case_id, list);
  }

  const rows: MyClinicalCaseRow[] = [];
  for (const [caseId, list] of byCase.entries()) {
    const sorted = [...list].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
    const latest = sorted[0]!;
    const scored = sorted.filter((a) => a.score != null);
    const latestScored = scored[0] ?? null;
    const bestScore = scored.length ? Math.max(...scored.map((a) => a.score ?? 0)) : null;

    rows.push({
      caseId,
      title: latest.title,
      specialty: latest.specialty ?? null,
      completedAt: latestScored?.completed_at ?? latestScored?.created_at ?? null,
      attemptCount: sorted.length,
      latestScore: latestScored?.score ?? null,
      bestScore,
      communicationPercent: latestScored?.communication_percent ?? null,
      reasoningPercent: latestScored?.reasoning_percent ?? null,
      status: latest.status,
      review: latestScored?.review ?? null,
      clinicalRating: latestScored?.clinical_rating ?? null,
      latestEncounterId: latestScored?.id ?? latest.id,
      needsImprovement: bestScore != null && bestScore < PASS_MARK,
    });
  }

  return rows.sort((a, b) => {
    const ta = a.completedAt ? new Date(a.completedAt).getTime() : 0;
    const tb = b.completedAt ? new Date(b.completedAt).getTime() : 0;
    return tb - ta;
  });
}

/**
 * Quality-first ranking formula that avoids rewarding quantity or repeat spam alone.
 * All components are normalized 0..100 before weighting.
 */
export function computeLeaderboardScore(input: {
  averageScore: number;
  reasoningPercent: number;
  uniqueCasesCompleted: number;
  improvementBonusCount: number;
  consistencyPercent: number;
}): number {
  const clamp = (n: number) => Math.min(100, Math.max(0, n));
  const avg = clamp(input.averageScore);
  const reasoning = clamp(input.reasoningPercent);
  const breadth = clamp((input.uniqueCasesCompleted / 10) * 100);
  const improvement = clamp(input.improvementBonusCount * 20);
  const consistency = clamp(input.consistencyPercent);

  return (
    Math.round(
      (avg * 0.45 + reasoning * 0.2 + breadth * 0.15 + improvement * 0.1 + consistency * 0.1) * 10,
    ) / 10
  );
}
