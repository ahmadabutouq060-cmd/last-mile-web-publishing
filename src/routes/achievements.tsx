import { createFileRoute } from "@tanstack/react-router";
import { Award, Lock } from "lucide-react";
import { PageHeading } from "@/components/clinical-shell";
import { RolePage, privateHead } from "@/components/role-ui";
import { useDashboard } from "@/hooks/use-dashboard";
import { earnedAchievements } from "@/lib/clinical";
import { useI18n } from "@/lib/i18n";
import { RankEmblem } from "@/components/rank-emblem";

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
      <Badges />
      <XpHistory />
    </RolePage>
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
          {tr("Complete an encounter to earn verified XP.", "أكمل مقابلة لاكتساب نقاط خبرة موثّقة.")}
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
  const earned = earnedAchievements(
    data.attempts
      .filter((a) => a.score != null)
      .map((a) => ({ caseId: a.case_id, score: a.score ?? 0 })),
    data.adaptive.specialties.length,
  );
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
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {all.map((a) => {
        const has = earned.includes(a.id);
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
