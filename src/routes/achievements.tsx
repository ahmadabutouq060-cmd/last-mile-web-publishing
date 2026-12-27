import { createFileRoute } from "@tanstack/react-router";
import { Award, Lock } from "lucide-react";
import { PageHeading } from "@/components/clinical-shell";
import { RolePage, privateHead } from "@/components/role-ui";
import { useDashboard } from "@/hooks/use-dashboard";
import { earnedAchievements, PASS_MARK } from "@/lib/clinical";
import { computeLeaderboardScore } from "@/lib/xp";
import { useI18n } from "@/lib/i18n";
import { RankEmblem } from "@/components/rank-emblem";
import { DailyChallengesPanel } from "@/components/daily-challenges";
import { UniversityLeaderboardCard } from "@/components/xp-leaderboard";

export const Route = createFileRoute("/achievements")({
  component: Page,
  head: privateHead("Achievements", "Milestones you have reached in your clinical practice."),
});

function Page() {
  const { tr } = useI18n();
  return (
    <RolePage title={tr("Achievements", "الإنجازات")}>
      <PageHeading
        eyebrow={tr("MILESTONES", "المحطات")}
        title={tr("Achievements", "الإنجازات")}
        description={tr(
          "Earned from your own completed encounters.",
          "تُكتسب من مقابلاتك المكتملة.",
        )}
      />
      <CurrentRank />
      <XpOverview />
      <UniversityLeaderboardCard />
      <DailyChallengesPanel />
      <RankingFormulaCard />
      <Badges />
      <XpHistory />
    </RolePage>
  );
}

function RankingFormulaCard() {
  const { tr } = useI18n();
  const data = useDashboard();
  const completed = data.attempts.filter((a) => a.score != null);
  const averageScore = completed.length
    ? completed.reduce((t, a) => t + (a.score ?? 0), 0) / completed.length
    : 0;
  const reasoningVals = completed
    .map((a) => a.reasoning_percent)
    .filter((v): v is number => v != null);
  const reasoningPercent = reasoningVals.length
    ? reasoningVals.reduce((t, v) => t + v, 0) / reasoningVals.length
    : 0;
  const uniqueCasesCompleted = new Set(completed.map((a) => a.case_id)).size;
  const improvementBonusCount = data.xp.transactions.filter(
    (t) => t.kind === "repeat_improvement",
  ).length;
  const consistencyPercent = completed.length
    ? (completed.filter((a) => (a.score ?? 0) >= PASS_MARK).length / completed.length) * 100
    : 0;
  const rankingScore = computeLeaderboardScore({
    averageScore,
    reasoningPercent,
    uniqueCasesCompleted,
    improvementBonusCount,
    consistencyPercent,
  });

  return (
    <section className="card mb-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="eyebrow">{tr("UNIVERSITY RANKING SCORE", "درجة الترتيب الجامعي")}</p>
          <p className="muted mt-1 max-w-2xl text-xs">
            {tr(
              "Quality-first formula: 45% verified average, 20% clinical reasoning, 15% unique cases, 10% improvement, 10% consistency. Repeated attempts cannot inflate your score unfairly.",
              "معادلة تركز على الجودة: 45% متوسط الدرجات، 20% التفكير السريري، 15% تنوّع الحالات، 10% التحسّن، 10% الثبات. لا يمكن للمحاولات المتكرّرة تضخيم درجتك بشكل غير عادل.",
            )}
          </p>
        </div>
        <div className="text-end">
          <strong className="font-heading text-2xl text-primary" dir="ltr">
            {completed.length ? rankingScore : "—"}
          </strong>
          <span className="muted block text-xs">/ 100</span>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-5">
        {[
          [tr("Average", "المتوسط"), completed.length ? `${Math.round(averageScore)}%` : "—"],
          [
            tr("Reasoning", "التفكير"),
            reasoningVals.length ? `${Math.round(reasoningPercent)}%` : "—",
          ],
          [tr("Unique cases", "حالات مختلفة"), String(uniqueCasesCompleted)],
          [tr("Improvements", "التحسّن"), String(improvementBonusCount)],
          [
            tr("Consistency", "الثبات"),
            completed.length ? `${Math.round(consistencyPercent)}%` : "—",
          ],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-accent p-2.5">
            <span className="muted block">{k}</span>
            <strong className="text-sm">{v}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}

function XpOverview() {
  const { tr, lang } = useI18n();
  const { xp } = useDashboard();
  return (
    <section className="card mb-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow">{tr("VERIFIED EXPERIENCE & LEVEL", "الخبرة الموثّقة والمستوى")}</p>
          <h2 className="mt-1 font-heading text-xl font-bold">
            {lang === "ar"
              ? `المستوى ${xp.level.level}: ${xp.level.title_ar}`
              : `Level ${xp.level.level}: ${xp.level.title}`}
          </h2>
          <p className="muted mt-1 text-xs">
            {tr(
              "XP is calculated server-side from verified completed encounters with duplicate prevention. It tracks educational engagement, not clinical competence.",
              "تُحسب نقاط الخبرة من الخادم وفق مقابلات مكتملة موثّقة مع منع التكرار، لقياس التفاعل التعليمي وليس الكفاءة السريرية الفعلية.",
            )}
          </p>
        </div>
        <div className="text-end">
          <strong className="font-heading text-2xl text-primary" dir="ltr">
            {xp.totalXp} XP
          </strong>
          <p className="muted text-xs">
            {xp.nextLevel
              ? tr(
                  `${xp.xpToNext} XP to Level ${xp.nextLevel.level} (${xp.nextLevel.title})`,
                  `${xp.xpToNext} نقطة للمستوى ${xp.nextLevel.level} (${xp.nextLevel.title_ar})`,
                )
              : tr("Maximum level reached", "تم بلوغ أعلى مستوى")}
          </p>
        </div>
      </div>
      <div className="mt-4 h-2 overflow-hidden rounded-full bg-accent">
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${xp.progressPercent}%` }}
        />
      </div>
    </section>
  );
}

function XpHistory() {
  const { tr, lang } = useI18n();
  const { xp } = useDashboard();
  return (
    <section className="card mt-6">
      <h2 className="card-title">{tr("Recent XP transactions", "سجل نقاط الخبرة الأخير")}</h2>
      {xp.transactions.length === 0 ? (
        <p className="muted mt-2 text-sm">
          {tr(
            "Complete an encounter to earn verified XP.",
            "أكمل مقابلة لاكتساب نقاط خبرة موثّقة.",
          )}
        </p>
      ) : (
        <ul className="mt-3 grid divide-y divide-border text-sm">
          {xp.transactions.slice(0, 12).map((tx) => (
            <li
              key={tx.eventId}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5"
            >
              <div className="min-w-0">
                <strong className="block truncate">{tx.caseTitle}</strong>
                <span className="muted text-xs">
                  {tx.reason} ·{" "}
                  {new Date(tx.occurredAt).toLocaleDateString(lang === "ar" ? "ar" : "en-GB", {
                    dateStyle: "medium",
                  })}
                </span>
              </div>
              <span className="status-badge approved shrink-0" dir="ltr">
                +{tx.xp} XP
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CurrentRank() {
  const { tr } = useI18n();
  const data = useDashboard();
  return (
    <section className="card mb-5 flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="eyebrow">{tr("CURRENT PRACTICE RANK", "رتبة التدريب الحالية")}</p>
        <p className="muted mt-1 text-sm">
          {tr(
            "Your suggested case level adapts to your recent scores.",
            "يتكيّف مستوى الحالات المقترح مع درجاتك الأخيرة.",
          )}
        </p>
      </div>
      <RankEmblem level={data.adaptive.target} />
    </section>
  );
}

function Badges() {
  const { tr } = useI18n();
  const data = useDashboard();
  const scoredAttempts = data.attempts.filter((a) => a.score != null);
  const earned = new Set(
    earnedAchievements(
      scoredAttempts.map((a) => ({ caseId: a.case_id, score: a.score ?? 0 })),
      data.adaptive.specialties.length,
    ),
  );
  if (scoredAttempts.filter((a) => (a.score ?? 0) >= PASS_MARK).length >= 3) {
    earned.add("consistent");
  }
  const commVals = scoredAttempts
    .map((a) => a.communication_percent)
    .filter((v): v is number => v != null);
  if (commVals.length && commVals.reduce((t, v) => t + v, 0) / commVals.length >= 80) {
    earned.add("communicator");
  }
  const reasonVals = scoredAttempts
    .map((a) => a.reasoning_percent)
    .filter((v): v is number => v != null);
  if (reasonVals.length && reasonVals.reduce((t, v) => t + v, 0) / reasonVals.length >= 80) {
    earned.add("reasoner");
  }
  const all = [
    {
      id: "first",
      t: tr("First patient", "أول مريض"),
      d: tr("Complete your first encounter.", "أكمل أول مقابلة."),
    },
    {
      id: "pass",
      t: tr("Passed a case", "اجتياز حالة"),
      d: tr("Score 70 or more on a case.", "احصل على 70 أو أكثر في حالة."),
    },
    {
      id: "excellent",
      t: tr("Excellent", "ممتاز"),
      d: tr("Score 90 or more on a case.", "احصل على 90 أو أكثر في حالة."),
    },
    {
      id: "five",
      t: tr("Five encounters", "خمس مقابلات"),
      d: tr("Complete five encounters.", "أكمل خمس مقابلات."),
    },
    {
      id: "improver",
      t: tr("Came back stronger", "عودة أقوى"),
      d: tr("Improve your score on a repeated case.", "حسّن درجتك في حالة مكرّرة."),
    },
    {
      id: "explorer",
      t: tr("Explorer", "مستكشف"),
      d: tr("Complete cases in three specialties.", "أكمل حالات في ثلاثة تخصصات."),
    },
    {
      id: "consistent",
      t: tr("Consistent performer", "أداء ثابت"),
      d: tr("Pass three or more completed encounters.", "اجتز ثلاث مقابلات مكتملة أو أكثر."),
    },
    {
      id: "communicator",
      t: tr("Clear communicator", "تواصل واضح"),
      d: tr("Maintain 80%+ average in Patient Communication.", "حافظ على 80% أو أكثر في التواصل."),
    },
    {
      id: "reasoner",
      t: tr("Clinical reasoner", "تفكير سريري"),
      d: tr(
        "Maintain 80%+ average in Clinical Reasoning.",
        "حافظ على 80% أو أكثر في التفكير السريري.",
      ),
    },
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {all.map((a) => {
        const has = earned.has(a.id);
        return (
          <div key={a.id} className={`card flex items-center gap-4 ${has ? "" : "opacity-60"}`}>
            <span className="round-icon !m-0 shrink-0">{has ? <Award /> : <Lock />}</span>
            <div className="min-w-0">
              <strong className="block">{a.t}</strong>
              <span className="muted text-xs">{a.d}</span>
              <span className={`status-badge mt-2 w-fit ${has ? "approved" : "neutral"}`}>
                {has ? tr("Earned", "مكتسب") : tr("Not yet", "ليس بعد")}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
