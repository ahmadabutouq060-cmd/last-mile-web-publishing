import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { diffAttemptReports } from "@/lib/attempt-diff";
import { compareEncounterAttempts } from "@/lib/dentbridge.functions";
import { useI18n } from "@/lib/i18n";

type AttemptChoice = { id: string; attempt: number };
export function AttemptDiff({ caseId, attempts }: { caseId: string; attempts: AttemptChoice[] }) {
  const { tr } = useI18n();
  const load = useServerFn(compareEncounterAttempts);
  const ordered = useMemo(() => [...attempts].sort((a, b) => a.attempt - b.attempt), [attempts]);
  const [leftId, setLeftId] = useState(ordered[0]?.id ?? "");
  const [rightId, setRightId] = useState(ordered.at(-1)?.id ?? "");
  const [value, setValue] = useState<Awaited<ReturnType<typeof load>> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!leftId || !rightId || leftId === rightId) return;
    let cancelled = false;
    setError("");
    setValue(null);
    void load({ data: { caseId, leftId, rightId } })
      .then((result) => {
        if (!cancelled) setValue(result);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not compare attempts.");
      });
    return () => {
      cancelled = true;
    };
  }, [caseId, leftId, rightId, load]);
  const diff = value?.length === 2 ? diffAttemptReports(value[0]!, value[1]!) : null;
  if (ordered.length < 2) return null;
  return (
    <section className="card mt-4">
      <h3 className="card-title">{tr("Compare my attempts", "مقارنة محاولاتي")}</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {[
          { id: leftId, set: setLeftId, label: tr("Attempt A", "المحاولة أ") },
          { id: rightId, set: setRightId, label: tr("Attempt B", "المحاولة ب") },
        ].map((select) => (
          <label key={select.label} className="field">
            <span>{select.label}</span>
            <select value={select.id} onChange={(event) => select.set(event.target.value)}>
              {ordered.map((attempt) => (
                <option key={attempt.id} value={attempt.id}>
                  {tr(`Attempt ${attempt.attempt}`, `المحاولة ${attempt.attempt}`)}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {!diff && !error && (
        <p className="muted mt-3 text-sm">
          {tr("Loading completed reports?", "جارٍ تحميل التقارير المكتملة?")}
        </p>
      )}
      {error && (
        <p className="muted mt-3 text-sm" role="status">
          {error}
        </p>
      )}
      {diff && (
        <>
          {diff.versionChanged && (
            <p className="info-banner mt-3">
              {tr(
                "The case version changed between attempts; rubric criteria may have changed.",
                "تغيّر إصدار الحالة بين المحاولتين؛ ربما تغيّرت معايير التقييم.",
              )}
            </p>
          )}
          <p
            className={`mt-4 font-heading text-lg ${diff.totalDelta > 0 ? "text-primary" : "muted"}`}
            dir="ltr"
          >
            {tr("Score change", "تغيّر الدرجة")}: {diff.totalDelta > 0 ? "+" : ""}
            {diff.totalDelta.toFixed(1)}
          </p>
          <div className="mt-3 grid gap-3">
            {diff.categories.map((category) => (
              <div key={category.key} className="rounded-lg border border-border p-3">
                <div className="flex justify-between gap-3 text-sm">
                  <strong>{category.category}</strong>
                  <span dir="ltr">
                    {category.leftScore} → {category.rightScore} / {category.maximum} (
                    {category.delta > 0 ? "+" : ""}
                    {category.delta})
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-primary"
                    style={{
                      width: `${category.maximum ? Math.min(100, (category.rightScore / category.maximum) * 100) : 0}%`,
                    }}
                  />
                </div>
                {category.items.improved.length > 0 && (
                  <p className="mt-2 text-sm text-primary">
                    {tr("Improved", "تحسّن")}: {category.items.improved.join(" · ")}
                  </p>
                )}
                {category.items.regressed.length > 0 && (
                  <p className="mt-1 text-sm">
                    {tr("Needs review", "يحتاج مراجعة")}: {category.items.regressed.join(" · ")}
                  </p>
                )}
              </div>
            ))}
          </div>
          <p className="muted mt-3 text-sm">
            {tr("Examinations added", "فحوص أضيفت")}:{" "}
            {diff.addedExams.join(", ") || tr("None", "لا شيء")} · {tr("Removed", "أزيلت")}:{" "}
            {diff.removedExams.join(", ") || tr("None", "لا شيء")}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {diff.coverage.map((item) => (
              <span key={item.category} className="status-badge neutral">
                {item.category}: {item.leftCovered}/{item.leftTotal} → {item.rightCovered}/
                {item.rightTotal}
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
