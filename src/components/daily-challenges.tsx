import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, Sparkles, XCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  getDailyChallenges,
  getMyChallengeAttempts,
  submitDailyChallenge,
} from "@/lib/dentbridge.functions";
import { useI18n } from "@/lib/i18n";

export function DailyChallengesPanel() {
  const { tr, lang } = useI18n();
  const qc = useQueryClient();
  const listFn = useServerFn(getDailyChallenges);
  const attemptsFn = useServerFn(getMyChallengeAttempts);
  const submitFn = useServerFn(submitDailyChallenge);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<
    Record<string, { isCorrect: boolean; xpAwarded: number; explanation: string }>
  >({});

  const challenges = useQuery({
    queryKey: ["daily-challenges", "public"],
    queryFn: () => listFn(),
  });
  const attempts = useQuery({
    queryKey: ["daily-challenges", "mine"],
    queryFn: () => attemptsFn(),
  });

  const submit = useMutation({
    mutationFn: (vars: { challengeId: string; answer: string }) => submitFn({ data: vars }),
    onSuccess: async (res, vars) => {
      setFeedback((prev) => ({
        ...prev,
        [vars.challengeId]: {
          isCorrect: res.isCorrect,
          xpAwarded: res.xpAwarded,
          explanation: res.explanation,
        },
      }));
      setAnswers((prev) => ({ ...prev, [vars.challengeId]: "" }));
      toast.success(
        res.isCorrect
          ? tr(
              `Correct! You earned ${res.xpAwarded} XP.`,
              `إجابة صحيحة! كسبت ${res.xpAwarded} نقطة خبرة.`,
            )
          : tr(
              "Answer submitted. Review the feedback below.",
              "تم إرسال إجابتك. راجع الملاحظات أدناه.",
            ),
      );
      await qc.invalidateQueries({ queryKey: ["daily-challenges"] });
      await qc.invalidateQueries({ queryKey: ["xp"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const attemptByChallenge = new Map(
    (attempts.data ?? []).map(
      (a: {
        challenge_id: string;
        is_correct: boolean;
        xp_awarded: number;
        answer: string;
        created_at: string;
      }) => [a.challenge_id, a],
    ),
  );

  return (
    <section className="card mb-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow flex items-center gap-1.5">
            <Sparkles size={13} className="text-primary" />
            {tr("DAILY CLINICAL CHALLENGES", "التحدّيات السريرية اليومية")}
          </p>
          <p className="muted mt-1 max-w-2xl text-xs">
            {tr(
              "Short faculty-approved questions graded server-side. Answer keys are never sent to the browser, and each challenge awards XP only once.",
              "أسئلة قصيرة معتمدة تُصحَّح على الخادم. مفاتيح الإجابة لا تُرسل إلى المتصفح أبدًا، وتُمنح النقاط مرة واحدة لكل تحدٍ.",
            )}
          </p>
        </div>
      </div>

      {challenges.isLoading ? (
        <p className="muted mt-4 text-sm">
          {tr("Loading daily challenges…", "جارٍ تحميل التحدّيات اليومية…")}
        </p>
      ) : challenges.isError ? (
        <div className="info-banner mt-4" role="alert">
          {tr("Could not load daily challenges.", "تعذّر تحميل التحدّيات اليومية.")}
        </div>
      ) : (challenges.data ?? []).length === 0 ? (
        <p className="muted mt-4 text-sm">
          {tr(
            "No active daily challenges published for your university yet.",
            "لا توجد تحدّيات يومية منشورة لجامعتك بعد.",
          )}
        </p>
      ) : (
        <ul className="mt-4 grid gap-4">
          {(challenges.data ?? []).map((ch) => {
            const existing = attemptByChallenge.get(ch.id);
            const liveFeedback = feedback[ch.id];
            const draft = answers[ch.id] ?? "";
            return (
              <li key={ch.id} className="rounded-lg border border-border p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="text-base">
                      {lang === "ar" && ch.title_ar ? ch.title_ar : ch.title}
                    </strong>
                    <span className="muted ms-2 text-xs">
                      {new Date(ch.scheduled_date).toLocaleDateString(
                        lang === "ar" ? "ar" : "en-GB",
                        { dateStyle: "medium" },
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="status-badge approved" dir="ltr">
                      +{ch.xp_reward} XP
                    </span>
                    {existing && (
                      <span
                        className={`status-badge ${existing.is_correct ? "approved" : "pending"}`}
                      >
                        {existing.is_correct
                          ? tr("Completed", "مكتمل")
                          : tr("Submitted", "تم الإرسال")}
                      </span>
                    )}
                  </div>
                </div>

                {ch.objective && (
                  <p className="muted mt-1.5 text-xs" dir="auto">
                    {tr("Objective:", "الهدف:")} {ch.objective}
                  </p>
                )}
                <p className="mt-2 whitespace-pre-wrap" dir="auto">
                  {ch.prompt}
                </p>

                {existing ? (
                  <div className="mt-3 rounded-md bg-accent p-3 text-xs">
                    <div className="flex items-center gap-1.5 font-semibold">
                      {existing.is_correct ? (
                        <CheckCircle2 size={14} className="text-primary" />
                      ) : (
                        <XCircle size={14} className="text-destructive" />
                      )}
                      {existing.is_correct
                        ? tr(
                            `Correct · Earned ${existing.xp_awarded} XP`,
                            `إجابة صحيحة · كسبت ${existing.xp_awarded} نقطة`,
                          )
                        : tr("Submitted · 0 XP earned", "تم الإرسال · 0 نقطة")}
                    </div>
                    <p className="muted mt-1" dir="auto">
                      {tr("Your answer:", "إجابتك:")} {existing.answer}
                    </p>
                    {liveFeedback?.explanation && (
                      <p className="mt-1.5 whitespace-pre-wrap" dir="auto">
                        {liveFeedback.explanation}
                      </p>
                    )}
                  </div>
                ) : (
                  <form
                    className="mt-3 flex flex-wrap gap-2"
                    onSubmit={(e: FormEvent) => {
                      e.preventDefault();
                      if (!draft.trim()) return;
                      submit.mutate({ challengeId: ch.id, answer: draft.trim() });
                    }}
                  >
                    <input
                      type="text"
                      dir="auto"
                      value={draft}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [ch.id]: e.target.value }))}
                      placeholder={tr("Type your answer…", "اكتب إجابتك…")}
                      className="min-w-[200px] flex-1 rounded-md border border-border bg-background px-3 py-1.5 text-sm"
                    />
                    <button
                      type="submit"
                      className="primary-button"
                      disabled={submit.isPending || !draft.trim()}
                    >
                      {submit.isPending
                        ? tr("Checking…", "جارٍ التصحيح…")
                        : tr("Submit answer", "إرسال الإجابة")}
                    </button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
