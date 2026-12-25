import { useMemo, useState } from "react";
import type { getEncounter } from "@/lib/dentbridge.functions";
import { linkFeedbackToMessages } from "@/lib/replay";
import { useI18n } from "@/lib/i18n";

export type EncounterView = Awaited<ReturnType<typeof getEncounter>>;

export function timeOf(iso: string, lang: string) {
  return new Date(iso).toLocaleTimeString(lang === "ar" ? "ar" : "en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function Transcript({ view }: { view: EncounterView }) {
  const { tr, lang } = useI18n();
  if (!view.messages.length)
    return <p className="muted text-sm">{tr("No questions were asked.", "لم تُطرح أي أسئلة.")}</p>;
  return (
    <div className="flex flex-col gap-3" dir={view.encounter.language === "ar" ? "rtl" : "ltr"}>
      {view.messages.map((m) => (
        <div key={m.id} className={`message ${m.role === "user" ? "user" : ""}`}>
          <div className="message-label">
            {m.role === "user" ? tr("Student", "الطالب") : view.patient.name} ·{" "}
            {timeOf(m.created_at, lang)}
          </div>
          {m.content}
        </div>
      ))}
    </div>
  );
}

export function ExamResults({ view }: { view: EncounterView }) {
  const { tr } = useI18n();
  const ar = view.encounter.language === "ar";
  const done = view.actions.filter((a) => a.available);
  if (!done.length)
    return (
      <p className="muted text-sm">{tr("No examinations were requested.", "لم يُطلب أي فحص.")}</p>
    );
  return (
    <div className="grid gap-3">
      {done.map((a) => {
        const name = view.examCatalog.find((e) => e.id === a.examination);
        return (
          <div key={a.id} className="exam-result !mt-0 !text-sm">
            <strong className="!text-sm">{name ? (ar ? name.ar : name.en) : a.description}</strong>
            {(ar && a.result_ar) || a.result}
            {a.examination === "radiograph" && (
              <p className="muted mt-2 text-xs">
                {a.image
                  ? tr(
                      "Educational image supplied by the doctor; not for real patient diagnosis.",
                      "صورة تعليمية قدّمها الطبيب؛ ليست لتشخيص مرضى حقيقيين.",
                    )
                  : tr(
                      "Written report only: no radiographic image was supplied. Image-reading skill is not assessed here.",
                      "تقرير نصي فقط: لم تُرفق صورة شعاعية. لا يقيس هذا الجزء مهارة قراءة الصور.",
                    )}
              </p>
            )}
            {a.image && (
              <figure className="mt-3">
                <img
                  src={a.image}
                  alt={a.description}
                  loading="lazy"
                  className="max-h-72 rounded-md border border-border"
                />
                <figcaption className="muted mt-1 text-xs">
                  {tr(
                    "Doctor-provided image for this approved examination.",
                    "صورة قدّمها الطبيب لهذا الفحص المعتمد.",
                  )}
                </figcaption>
              </figure>
            )}
            {a.note && (
              <p className="muted mt-2 text-xs">
                {tr("Your note:", "ملاحظتك:")} {a.note}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function ConversationReplay({
  view,
  highlightMessageId,
}: {
  view: EncounterView;
  highlightMessageId?: string | null;
}) {
  const { tr, lang } = useI18n();
  const [tab, setTab] = useState<"all" | "asked" | "missed" | "exams">("all");
  const report = view.assessment?.report;
  const { byMessageId } = useMemo(
    () => linkFeedbackToMessages(view.messages, report?.categories ?? []),
    [view.messages, report?.categories],
  );
  const studentQuestions = useMemo(
    () => view.messages.filter((m) => m.role === "user"),
    [view.messages],
  );
  const missedQuestions = useMemo(() => {
    const items = [...(report?.missed ?? []), ...(report?.teaching?.missed_history ?? [])].filter(
      Boolean,
    );
    return [...new Set(items)];
  }, [report?.missed, report?.teaching?.missed_history]);
  const examCount = view.actions.filter((a) => a.available).length;
  const shownMessages = tab === "asked" ? studentQuestions : view.messages;

  return (
    <div className="grid gap-4">
      <div
        className="segmented-control !mt-0 flex-wrap"
        role="tablist"
        aria-label={tr("Conversation replay filters", "تصفية إعادة عرض المحادثة")}
      >
        {(
          [
            [
              "all",
              tr(
                `Full transcript (${view.messages.length})`,
                `المحادثة الكاملة (${view.messages.length})`,
              ),
            ],
            [
              "asked",
              tr(
                `Questions asked (${studentQuestions.length})`,
                `الأسئلة المطروحة (${studentQuestions.length})`,
              ),
            ],
            [
              "missed",
              tr(`Missed (${missedQuestions.length})`, `أسئلة فاتتك (${missedQuestions.length})`),
            ],
            ["exams", tr(`Examinations (${examCount})`, `الفحوص (${examCount})`)],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            className={tab === k ? "selected" : ""}
            onClick={() => setTab(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "exams" ? (
        <ExamResults view={view} />
      ) : tab === "missed" ? (
        missedQuestions.length ? (
          <ul className="grid list-disc gap-2 ps-5 text-sm" dir="auto">
            {missedQuestions.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        ) : (
          <p className="muted text-sm">
            {tr(
              "No missed questions or examinations recorded.",
              "لا توجد أسئلة أو فحوص فائتة مسجّلة.",
            )}
          </p>
        )
      ) : !shownMessages.length ? (
        <p className="muted text-sm">{tr("No questions were asked.", "لم تُطرح أي أسئلة.")}</p>
      ) : (
        <div
          className="flex max-h-[520px] flex-col gap-3 overflow-auto pe-1"
          dir={view.encounter.language === "ar" ? "rtl" : "ltr"}
        >
          {shownMessages.map((m) => {
            const feedback = byMessageId[m.id] ?? [];
            const highlighted = highlightMessageId === m.id;
            return (
              <div
                key={m.id}
                id={`replay-turn-${m.id}`}
                className={`message ${m.role === "user" ? "user" : ""} ${
                  highlighted ? "ring-2 ring-primary ring-offset-2" : ""
                }`}
              >
                <div className="message-label">
                  {m.role === "user" ? tr("Student", "الطالب") : view.patient.name} ·{" "}
                  {timeOf(m.created_at, lang)}
                </div>
                <div dir="auto">{m.content}</div>
                {feedback.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5" dir="auto">
                    {feedback.map((fb) => (
                      <span
                        key={`${fb.categoryKey}-${fb.itemId}`}
                        className={`status-badge text-[11px] ${
                          fb.verdict === "met" ? "approved" : "pending"
                        }`}
                        title={fb.itemText}
                      >
                        {fb.category}:{" "}
                        {fb.verdict === "met" ? tr("Met", "تحقّق") : tr("Partly met", "جزئي")} ·{" "}
                        {fb.itemText}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
