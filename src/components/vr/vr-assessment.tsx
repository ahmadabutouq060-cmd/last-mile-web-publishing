import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import { QUESTIONS, type Both } from "@/lib/vr/content";
import type { VrProgress } from "@/lib/vr/progress";

export function VrAssessment({
  saved,
  onFinish,
}: {
  saved: VrProgress["assessment"];
  onFinish: (score: number, total: number) => void;
}) {
  const { tr } = useI18n();
  const say = (text: Both) => tr(text[0], text[1]);
  const [answers, setAnswers] = useState<(number | null)[]>(() => QUESTIONS.map(() => null));
  const score = answers.filter((a, i) => a === QUESTIONS[i]!.correct).length;
  const finished = answers.every((a) => a !== null);

  return (
    <section className="card" aria-label={tr("Short assessment", "تقييم قصير")}>
      {QUESTIONS.map((question, i) => {
        const answer = answers[i] ?? null;
        return (
          <fieldset key={question.ask[0]} className="mb-5 grid gap-2" disabled={answer !== null}>
            <legend className="font-semibold">{say(question.ask)}</legend>
            {question.options.map((option, j) => (
              <label key={option[0]} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name={`vr-question-${i}`}
                  checked={answer === j}
                  onChange={() => {
                    const next = answers.map((a, k) => (k === i ? j : a));
                    setAnswers(next);
                    if (next.every((a) => a !== null))
                      onFinish(
                        next.filter((a, k) => a === QUESTIONS[k]!.correct).length,
                        QUESTIONS.length,
                      );
                  }}
                />
                {say(option)}
              </label>
            ))}
            {answer !== null && (
              <p role="status" className="text-sm">
                <strong>
                  {answer === question.correct
                    ? tr("Correct. ", "إجابة صحيحة. ")
                    : tr("Incorrect. ", "إجابة غير صحيحة. ")}
                </strong>
                {say(question.why)}
              </p>
            )}
          </fieldset>
        );
      })}
      {finished && (
        <p className="font-semibold">
          {tr(`Score: ${score} of ${QUESTIONS.length}`, `النتيجة: ${score} من ${QUESTIONS.length}`)}
        </p>
      )}
      {!finished && saved && (
        <p className="muted text-sm">
          {tr(
            `Last time: ${saved.score} of ${saved.total}.`,
            `المرة السابقة: ${saved.score} من ${saved.total}.`,
          )}
        </p>
      )}
      <button
        type="button"
        className="outlined-button"
        onClick={() => setAnswers(QUESTIONS.map(() => null))}
      >
        {tr("Retake", "إعادة التقييم")}
      </button>
    </section>
  );
}
