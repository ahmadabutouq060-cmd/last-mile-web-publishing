import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Save, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import {
  getUniversityLeaderboard,
  getUniversityXpConfig,
  saveLeaderboardSettings,
  saveXpRule,
} from "@/lib/dentbridge.functions";
import { useI18n } from "@/lib/i18n";
import type { XpEventKind } from "@/lib/xp";

const XP_RULE_META: {
  kind: XpEventKind;
  en: string;
  ar: string;
  hintEn: string;
  hintAr: string;
}[] = [
  {
    kind: "case_completion",
    en: "Case completion",
    ar: "إكمال حالة سريرية",
    hintEn: "Awarded once per completed distinct clinical case.",
    hintAr: "تُمنح مرة واحدة لكل حالة سريرية مكتملة.",
  },
  {
    kind: "excellent_bonus",
    en: "Excellent performance bonus",
    ar: "مكافأة الأداء الممتاز",
    hintEn: "Bonus when a verified score reaches 90 or above.",
    hintAr: "مكافأة عند تحقيق درجة موثّقة 90 أو أعلى.",
  },
  {
    kind: "virtual_patient_session",
    en: "Virtual patient session",
    ar: "جلسة مريض افتراضي",
    hintEn: "Completing a full virtual patient dialogue.",
    hintAr: "إكمال جلسة محادثة مع مريض افتراضي.",
  },
  {
    kind: "approved_quiz",
    en: "Daily challenge / approved quiz",
    ar: "تحدٍ يومي / اختبار معتمد",
    hintEn: "Awarded for correctly answered approved challenges.",
    hintAr: "تُمنح عند الإجابة الصحيحة على التحدّيات المعتمدة.",
  },
  {
    kind: "error_identification",
    en: "Error identification",
    ar: "تحديد خطأ سريري",
    hintEn: "Correctly identifying a learning error.",
    hintAr: "تحديد خطأ تعليمي بشكل صحيح.",
  },
  {
    kind: "learning_objective",
    en: "Learning objective",
    ar: "تحقيق هدف تعليمي",
    hintEn: "Completing a verified learning objective.",
    hintAr: "إكمال هدف تعليمي موثّق.",
  },
  {
    kind: "repeat_improvement",
    en: "Improvement on repeat attempt",
    ar: "التحسّن في المحاولة المتكررة",
    hintEn: "Beating a prior best score on the same case.",
    hintAr: "تحقيق درجة أعلى من أفضل محاولة سابقة لنفس الحالة.",
  },
];

export function UniversityLeaderboardCard() {
  const { tr } = useI18n();
  const loadConfig = useServerFn(getUniversityXpConfig);
  const loadBoard = useServerFn(getUniversityLeaderboard);

  const config = useQuery({
    queryKey: ["xp", "config"],
    queryFn: () => loadConfig(),
  });
  const board = useQuery({
    queryKey: ["xp", "leaderboard"],
    queryFn: () => loadBoard(),
    enabled: config.data?.leaderboard.enabled === true,
  });

  if (config.isLoading) {
    return (
      <section className="card mb-5">
        <p className="muted text-sm">
          {tr("Loading university leaderboard…", "جارٍ تحميل لوحة الترتيب الجامعية…")}
        </p>
      </section>
    );
  }
  if (config.isError) {
    return (
      <section className="info-banner mb-5" role="alert">
        {tr("Could not load leaderboard settings.", "تعذّر تحميل إعدادات لوحة الترتيب.")}
      </section>
    );
  }

  const enabled = config.data?.leaderboard.enabled === true;
  const showYear = config.data?.leaderboard.showAcademicYear !== false;

  return (
    <section className="card mb-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow flex items-center gap-1.5">
            <Trophy size={13} className="text-primary" />
            {tr("UNIVERSITY LEADERBOARD", "لوحة الترتيب الجامعية")}
          </p>
          <p className="muted mt-1 max-w-2xl text-xs">
            {tr(
              "Privacy-safe rankings based on verified server-side XP and unique completed cases. Rankings reflect educational engagement, not clinical competence.",
              "ترتيب يحمي الخصوصية ومبني على نقاط الخبرة الموثّقة والحالات الفريدة المكتملة. يعكس الترتيب التفاعل التعليمي لا الكفاءة السريرية.",
            )}
          </p>
        </div>
        <span className={`status-badge ${enabled ? "approved" : "neutral"}`}>
          {enabled ? tr("Enabled", "مفعّلة") : tr("Disabled by university", "معطّلة من الجامعة")}
        </span>
      </div>

      {!enabled ? (
        <p className="muted mt-4 text-sm">
          {tr(
            "Your university administrator has not enabled public rankings yet.",
            "لم يُفعّل مدير جامعتك لوحة الترتيب العامة بعد.",
          )}
        </p>
      ) : board.isLoading ? (
        <p className="muted mt-4 text-sm">{tr("Loading rankings…", "جارٍ تحميل الترتيب…")}</p>
      ) : board.isError ? (
        <p className="mt-4 text-sm text-destructive" role="alert">
          {tr("Could not load university rankings.", "تعذّر تحميل ترتيب الجامعة.")}
        </p>
      ) : (board.data ?? []).length === 0 ? (
        <p className="muted mt-4 text-sm">
          {tr(
            "No verified XP transactions recorded yet in your university.",
            "لا توجد نقاط خبرة موثّقة مسجّلة في جامعتك بعد.",
          )}
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[460px] text-sm">
            <thead>
              <tr className="muted border-b border-border text-xs">
                <th className="px-3 py-2 text-start font-semibold">{tr("Rank", "الترتيب")}</th>
                <th className="px-3 py-2 text-start font-semibold">{tr("Student", "الطالب")}</th>
                {showYear && (
                  <th className="px-3 py-2 text-start font-semibold">{tr("Year", "السنة")}</th>
                )}
                <th className="px-3 py-2 text-start font-semibold">
                  {tr("Unique cases", "حالات مختلفة")}
                </th>
                <th className="px-3 py-2 text-end font-semibold">{tr("XP", "النقاط")}</th>
              </tr>
            </thead>
            <tbody>
              {(board.data ?? []).map((row) => (
                <tr
                  key={`${row.rank_position}-${row.display_alias}`}
                  className="border-b border-border last:border-0"
                >
                  <td className="px-3 py-2.5 font-semibold" dir="ltr">
                    {row.rank_position <= 3 ? (
                      <span className="status-badge approved">#{row.rank_position}</span>
                    ) : (
                      `#${row.rank_position}`
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-medium">{row.display_alias}</td>
                  {showYear && <td className="muted px-3 py-2.5">{row.academic_year ?? "—"}</td>}
                  <td className="px-3 py-2.5">{row.unique_cases_completed}</td>
                  <td className="px-3 py-2.5 text-end font-semibold text-primary" dir="ltr">
                    {row.total_xp} XP
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function UniversityXpAdminPanel() {
  const { tr, lang } = useI18n();
  const qc = useQueryClient();
  const loadConfig = useServerFn(getUniversityXpConfig);
  const saveRuleFn = useServerFn(saveXpRule);
  const saveSettingsFn = useServerFn(saveLeaderboardSettings);

  const config = useQuery({
    queryKey: ["xp", "config"],
    queryFn: () => loadConfig(),
  });

  const [draftRules, setDraftRules] = useState<Record<string, number>>({});
  const [enabled, setEnabled] = useState(false);
  const [showYear, setShowYear] = useState(true);

  useEffect(() => {
    if (!config.data) return;
    setDraftRules(config.data.rules);
    setEnabled(config.data.leaderboard.enabled);
    setShowYear(config.data.leaderboard.showAcademicYear);
  }, [config.data]);

  const updateRule = useMutation({
    mutationFn: (vars: { eventKind: XpEventKind; xpAmount: number }) => saveRuleFn({ data: vars }),
    onSuccess: async () => {
      toast.success(tr("XP rule saved.", "تم حفظ قاعدة النقاط."));
      await qc.invalidateQueries({ queryKey: ["xp"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateSettings = useMutation({
    mutationFn: () => saveSettingsFn({ data: { enabled, showAcademicYear: showYear } }),
    onSuccess: async () => {
      toast.success(tr("Leaderboard settings saved.", "تم حفظ إعدادات لوحة الترتيب."));
      await qc.invalidateQueries({ queryKey: ["xp"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="mt-6 grid gap-6">
      <section className="card">
        <h2 className="card-title">
          {tr("XP Rules & Leaderboard Settings", "قواعد نقاط الخبرة وإعدادات الترتيب")}
        </h2>
        <p className="muted mt-1 text-sm">
          {tr(
            "Configure server-side XP rewards for your university (set a value to 0 to disable that reward). Students cannot modify XP from the browser.",
            "اضبط مكافآت نقاط الخبرة من الخادم لجامعتك (ضع القيمة 0 لتعطيل المكافأة). لا يمكن للطلاب تعديل النقاط من المتصفح.",
          )}
        </p>

        {config.isLoading ? (
          <p className="muted mt-4 text-sm">{tr("Loading settings…", "جارٍ تحميل الإعدادات…")}</p>
        ) : config.isError ? (
          <div className="info-banner mt-4" role="alert">
            {tr("Could not load university XP configuration.", "تعذّر تحميل إعدادات نقاط الخبرة.")}
          </div>
        ) : (
          <>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <label className="flex items-center justify-between gap-4 rounded-lg border border-border p-3 text-sm">
                <span>
                  <strong className="block">
                    {tr("Enable university leaderboard", "تفعيل لوحة الترتيب الجامعية")}
                  </strong>
                  <span className="muted text-xs">
                    {tr(
                      "When enabled, students see privacy-safe rankings for your university.",
                      "عند التفعيل، يرى الطلاب ترتيبًا يحمي الخصوصية ضمن جامعتك.",
                    )}
                  </span>
                </span>
                <Switch
                  checked={enabled}
                  onCheckedChange={setEnabled}
                  aria-label={tr("Enable university leaderboard", "تفعيل لوحة الترتيب الجامعية")}
                />
              </label>
              <label className="flex items-center justify-between gap-4 rounded-lg border border-border p-3 text-sm">
                <span>
                  <strong className="block">
                    {tr("Show academic year", "إظهار السنة الدراسية")}
                  </strong>
                  <span className="muted text-xs">
                    {tr(
                      "Display each student's academic year alongside their alias.",
                      "عرض السنة الدراسية بجانب الاسم المستعار للطالب.",
                    )}
                  </span>
                </span>
                <Switch
                  checked={showYear}
                  onCheckedChange={setShowYear}
                  aria-label={tr("Show academic year", "إظهار السنة الدراسية")}
                />
              </label>
            </div>
            <div className="mt-3">
              <button
                type="button"
                className="primary-button"
                disabled={updateSettings.isPending}
                onClick={() => updateSettings.mutate()}
              >
                <Save size={15} />
                {updateSettings.isPending
                  ? tr("Saving…", "جارٍ الحفظ…")
                  : tr("Save leaderboard settings", "حفظ إعدادات الترتيب")}
              </button>
            </div>

            <div className="mt-6 border-t border-border pt-5">
              <h3 className="text-sm font-semibold">
                {tr("Configurable XP reward values", "قيم مكافآت نقاط الخبرة القابلة للضبط")}
              </h3>
              <ul className="mt-3 grid gap-3">
                {XP_RULE_META.map((rule) => {
                  const val = draftRules[rule.kind] ?? 0;
                  const savedVal = config.data?.rules[rule.kind] ?? 0;
                  const invalid = !Number.isInteger(val) || val < 0 || val > 1000;
                  return (
                    <li
                      key={rule.kind}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <strong className="block">{lang === "ar" ? rule.ar : rule.en}</strong>
                        <span className="muted text-xs">
                          {lang === "ar" ? rule.hintAr : rule.hintEn}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          max={1000}
                          step={1}
                          dir="ltr"
                          aria-label={lang === "ar" ? rule.ar : rule.en}
                          value={val}
                          onChange={(e) =>
                            setDraftRules((prev) => ({
                              ...prev,
                              [rule.kind]: Number(e.target.value),
                            }))
                          }
                          className="w-24 rounded-md border border-border bg-background px-2.5 py-1.5 text-sm"
                        />
                        <button
                          type="button"
                          className="outlined-button"
                          disabled={updateRule.isPending || invalid || val === savedVal}
                          onClick={() => updateRule.mutate({ eventKind: rule.kind, xpAmount: val })}
                        >
                          {tr("Save", "حفظ")}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </>
        )}
      </section>

      <UniversityLeaderboardCard />
    </div>
  );
}
