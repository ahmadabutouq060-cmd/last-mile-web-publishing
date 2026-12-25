import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EmptyState, PageHeading, Stat } from "@/components/clinical-shell";
import { DataTable, RolePage, Section, privateHead, useDates } from "@/components/role-ui";
import { useDashboard } from "@/hooks/use-dashboard";
import { PASS_MARK } from "@/lib/clinical";
import { useI18n, useLabel } from "@/lib/i18n";
import { RankEmblem } from "@/components/rank-emblem";

export const Route = createFileRoute("/progress")({
  component: Page,
  head: privateHead("My progress", "Your score trend, skills and specialties over time."),
});

function Page() {
  const { tr } = useI18n();
  return (
    <RolePage title={tr("My progress", "تقدّمي")}>
      <PageHeading
        eyebrow={tr("CLINICAL PROGRESS", "التقدّم السريري")}
        title={tr("My progress", "تقدّمي")}
        description={tr(
          "How your scores, skills and specialties are developing.",
          "كيف تتطوّر درجاتك ومهاراتك وتخصصاتك.",
        )}
      />
      <Progress />
    </RolePage>
  );
}

function Progress() {
  const { tr, lang } = useI18n();
  const label = useLabel();
  const { date } = useDates();
  const data = useDashboard();
  const scored = data.attempts.filter((a) => a.score != null).reverse();
  const successfulCount = data.myClinicalCases.filter(
    (c) => c.bestScore != null && c.bestScore >= PASS_MARK,
  ).length;
  const needsImprovementCount = data.myClinicalCases.filter((c) => c.needsImprovement).length;
  const xp = data.xp;
  if (!data.attempts.length)
    return (
      <EmptyState
        title={tr("Nothing to show yet", "لا شيء لعرضه بعد")}
        description={tr(
          "Complete an encounter and your progress appears here.",
          "أكمل مقابلة ليظهر تقدّمك هنا.",
        )}
      />
    );
  const average = scored.length
    ? Math.round((10 * scored.reduce((t, a) => t + (a.score ?? 0), 0)) / scored.length) / 10
    : 0;
  return (
    <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label={tr("CASES ATTEMPTED", "حالات مُحاولة")} value={data.myClinicalCases.length} />
        <Stat label={tr("COMPLETED", "مكتملة")} value={scored.length} />
        <Stat
          label={tr("SUCCESSFUL CASES", "حالات ناجحة")}
          value={successfulCount}
          hint={tr(
            `${needsImprovementCount} need improvement`,
            `${needsImprovementCount} تحتاج تحسينًا`,
          )}
        />
        <Stat
          label={tr("VERIFIED XP", "نقاط الخبرة")}
          value={`${xp.totalXp} XP`}
          hint={
            lang === "ar"
              ? `المستوى ${xp.level.level}: ${xp.level.title_ar}`
              : `Level ${xp.level.level}: ${xp.level.title}`
          }
        />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label={tr("AVERAGE SCORE", "متوسط الدرجات")} value={scored.length ? average : "—"} />
        <Stat
          label={tr("BEST SCORE", "أفضل درجة")}
          value={scored.length ? Math.max(...scored.map((a) => a.score ?? 0)) : "—"}
        />
        <Stat
          label={tr("CURRENT LEVEL", "المستوى الحالي")}
          value={<RankEmblem level={data.adaptive.target} compact />}
        />
        <Stat
          label={tr("NEXT LEVEL PROGRESS", "التقدّم للمستوى التالي")}
          value={`${xp.progressPercent}%`}
          hint={
            xp.nextLevel
              ? tr(
                  `${xp.xpToNext} XP to Level ${xp.nextLevel.level}`,
                  `${xp.xpToNext} نقطة للمستوى ${xp.nextLevel.level}`,
                )
              : tr("Max level reached", "تم بلوغ أعلى مستوى")
          }
        />
      </div>

      {data.myClinicalCases.length > 0 && (
        <section className="card mt-6">
          <h2 className="card-title mb-3">{tr("My Clinical Cases", "حالاتي السريرية")}</h2>
          <DataTable
            head={[
              tr("Case", "الحالة"),
              tr("Specialty", "التخصص"),
              tr("Date", "التاريخ"),
              tr("Attempts", "المحاولات"),
              tr("Latest", "الأحدث"),
              tr("Best", "الأفضل"),
              tr("Comm.", "التواصل"),
              tr("Reasoning", "التفكير"),
              tr("Status", "الحالة"),
              "",
            ]}
            min={920}
          >
            {data.myClinicalCases.map((c) => (
              <tr key={c.caseId}>
                <td className="font-semibold">{c.title}</td>
                <td>{c.specialty ? label(c.specialty) : "—"}</td>
                <td>{c.completedAt ? date(c.completedAt) : "—"}</td>
                <td>{c.attemptCount}</td>
                <td>{c.latestScore ?? "—"}</td>
                <td>
                  <strong className={(c.bestScore ?? 0) >= PASS_MARK ? "text-primary" : ""}>
                    {c.bestScore ?? "—"}
                  </strong>
                </td>
                <td>{c.communicationPercent != null ? `${c.communicationPercent}%` : "—"}</td>
                <td>{c.reasoningPercent != null ? `${c.reasoningPercent}%` : "—"}</td>
                <td>
                  <span
                    className={`status-badge text-[11px] ${
                      c.bestScore == null ? "neutral" : c.needsImprovement ? "pending" : "approved"
                    }`}
                  >
                    {c.bestScore == null
                      ? label(c.status)
                      : c.needsImprovement
                        ? tr("Needs improvement", "يحتاج تحسينًا")
                        : tr("Passed", "ناجحة")}
                  </span>
                </td>
                <td className="text-end">
                  <Link
                    to="/encounters/$id"
                    params={{ id: c.latestEncounterId }}
                    className="text-button"
                  >
                    {c.bestScore == null
                      ? tr("Continue", "متابعة")
                      : tr("Open report", "فتح التقرير")}
                  </Link>
                </td>
              </tr>
            ))}
          </DataTable>
        </section>
      )}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Section title={tr("Score over time", "الدرجة عبر الزمن")}>
          <div className="h-60" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={scored.map((a, i) => ({ n: i + 1, score: a.score }))}
                margin={{ top: 8, right: 12, bottom: 0, left: -18 }}
              >
                <CartesianGrid stroke="var(--border)" vertical={false} />
                <XAxis dataKey="n" tickLine={false} axisLine={false} fontSize={12} />
                <YAxis domain={[0, 100]} tickLine={false} axisLine={false} fontSize={12} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="score"
                  stroke="var(--primary)"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "var(--primary)" }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Section>
        <Section title={tr("Skills", "المهارات")}>
          <ul className="grid gap-3 text-sm">
            {data.skills.map((s) => {
              const strong = s.percent >= PASS_MARK;
              return (
                <li key={s.key}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{s.category}</span>
                    <span className="flex items-center gap-2">
                      <span className="muted text-xs">
                        {tr(`${s.attempts} assessed`, `${s.attempts} تقييمات`)}
                        {s.low_count > 0
                          ? ` · ${tr(`${s.low_count} low`, `${s.low_count} منخفض`)}`
                          : ""}
                      </span>
                      <span
                        className={`status-badge text-[11px] ${strong ? "approved" : "pending"}`}
                      >
                        {strong ? tr("On track", "مسار جيد") : tr("Needs focus", "يحتاج تركيزًا")}
                      </span>
                      <strong>{s.percent}%</strong>
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-accent">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${s.percent}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          {data.adaptive.repeated.length > 0 && (
            <div className="mt-5 border-t border-border pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {tr("Repeatedly missed areas", "جوانب تكرّر إغفالها")}
              </h3>
              <ul className="mt-2 grid gap-1.5 text-xs">
                {data.adaptive.repeated.map((r) => (
                  <li key={`${r.kind}-${r.key}`} className="flex justify-between gap-2">
                    <span>{r.label}</span>
                    <span className="muted">
                      {r.count} / {r.of} {tr("attempts", "محاولات")}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Section>
        <Section title={tr("By specialty", "حسب التخصص")}>
          <ul className="grid gap-2 text-sm">
            {data.adaptive.specialties.map((s) => (
              <li key={s.specialty} className="flex justify-between gap-3">
                <span>{label(s.specialty)}</span>
                <strong>
                  {s.average}{" "}
                  <span className="muted font-normal">
                    · {tr(`${s.attempts} attempts`, `${s.attempts} محاولات`)}
                  </span>
                </strong>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </>
  );
}
