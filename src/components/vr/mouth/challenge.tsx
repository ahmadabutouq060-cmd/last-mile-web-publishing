import { useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { CopyEvent } from "@/lib/mouth/scene";
import type { Both } from "@/lib/vr/content";

const TURN = Math.PI / 2;

const STEPS: readonly Both[] = [
  [
    "Pick the tool: press “Inspect a copy” and choose a tooth.",
    "اختر الأداة: اضغط «افحص نسخة» ثم اختر سنًا.",
  ],
  ["Hold the tooth: press or pinch the copy.", "أمسك السن: اضغط على النسخة أو اضمم أصابعك عليها."],
  [
    "Inspect it: choose “Rotate” and turn it at least a quarter turn.",
    "افحصها: اختر «تدوير» وأدرها ربع دورة على الأقل.",
  ],
];

type Count = { holds: number; releases: number; lost: number };

/**
 * A short practice of the controls themselves. It counts interactions on this screen only; nothing
 * is saved or sent, and none of it says anything about clinical skill.
 */
export function useChallenge(hasCopy: boolean) {
  const [run, setRun] = useState<{ startedAt: number; doneMs: number | null } | null>(null);
  const [step, setStep] = useState(0);
  const [turned, setTurned] = useState(0);
  const [count, setCount] = useState<Count>({ holds: 0, releases: 0, lost: 0 });
  const total = useRef(0);
  const active = run !== null && run.doneMs === null;

  // A copy that already exists counts as the tool picked.
  if (active && step === 0 && hasCopy) setStep(1);

  return {
    run,
    step,
    turned,
    count,
    start() {
      total.current = 0;
      setRun({ startedAt: Date.now(), doneMs: null });
      setStep(0);
      setTurned(0);
      setCount({ holds: 0, releases: 0, lost: 0 });
    },
    reset() {
      setRun(null);
      setStep(0);
    },
    onCopy(event: CopyEvent) {
      if (!active) return;
      if (event.type === "grab") {
        setCount((now) => ({ ...now, holds: now.holds + 1 }));
        setStep((now) => Math.max(now, 2));
      } else if (event.type === "release") {
        setCount((now) => ({ ...now, releases: now.releases + 1 }));
      } else if (step === 2) {
        total.current += event.radians;
        setTurned(Math.min(100, Math.round((total.current / TURN) * 100)));
        if (total.current >= TURN) {
          setStep(3);
          setRun({ ...run, doneMs: Date.now() - run.startedAt });
        }
      }
    },
    onLost() {
      if (active) setCount((now) => ({ ...now, lost: now.lost + 1 }));
    },
  };
}

export function Challenge({ challenge }: { challenge: ReturnType<typeof useChallenge> }) {
  const { tr } = useI18n();
  const { run, step, turned, count } = challenge;
  return (
    <section className="card" aria-label={tr("Controls challenge", "تحدي أدوات التحكم")}>
      <h2 className="card-title">{tr("Controls challenge", "تحدي أدوات التحكم")}</h2>
      {!run ? (
        <p className="muted mt-2 text-sm">
          {tr(
            "Three steps: pick a tool, hold a tooth, inspect it. Works with mouse, touch or hand.",
            "ثلاث خطوات: اختر أداة، أمسك سنًا، افحصه. يعمل بالفأرة أو اللمس أو اليد.",
          )}
        </p>
      ) : (
        <ol className="mt-2 grid gap-2">
          {STEPS.map((text, i) => (
            <li
              key={text[0]}
              aria-current={i === step ? "step" : undefined}
              className={i === step ? "text-lg font-semibold text-primary" : "muted text-sm"}
            >
              {i + 1}. {tr(text[0], text[1])} {i < step && "✓"}
              {i === 2 && step === 2 && <span dir="ltr"> {turned}%</span>}
            </li>
          ))}
        </ol>
      )}
      {run && run.doneMs !== null && (
        <p role="status" className="mt-3 text-sm font-semibold">
          {tr(
            `Done in ${Math.round(run.doneMs / 1000)} s. Holds: ${count.holds}, releases: ${count.releases}, hand lost: ${count.lost}.`,
            `اكتمل في ${Math.round(run.doneMs / 1000)} ث. مرات الإمساك: ${count.holds}، الإفلات: ${count.releases}، فقدان اليد: ${count.lost}.`,
          )}
        </p>
      )}
      <p className="muted mt-2 text-xs">
        {tr(
          "Counts your use of the controls only, on this screen. It is not a measure of clinical skill.",
          "يعدّ استخدامك لأدوات التحكم فقط على هذه الشاشة، وليس مقياسًا للمهارة السريرية.",
        )}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="primary-button !mt-0" onClick={challenge.start}>
          {run ? tr("Restart", "ابدأ من جديد") : tr("Start challenge", "ابدأ التحدي")}
        </button>
        {run && (
          <button type="button" className="outlined-button !mt-0" onClick={challenge.reset}>
            {tr("Close", "إغلاق")}
          </button>
        )}
      </div>
    </section>
  );
}
