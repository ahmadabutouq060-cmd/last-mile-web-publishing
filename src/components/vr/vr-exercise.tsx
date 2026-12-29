import { useI18n } from "@/lib/i18n";
import { INSTRUMENTS, type Both } from "@/lib/vr/content";
import type { Instrument } from "@/lib/vr/tooth-math";

export type Stage = "inspect" | "find" | "select" | "treat" | "done";

/** What actually happened during the current attempt, counted once per press. */
export type Tally = {
  wrongSpot: number;
  removing: number;
  healthy: number;
  enamel: number;
  looking: number;
};
export const emptyTally = (): Tally => ({
  wrongSpot: 0,
  removing: 0,
  healthy: 0,
  enamel: 0,
  looking: 0,
});

const STEPS: readonly [Stage, Both][] = [
  ["inspect", ["Inspect the tooth", "افحص السن"]],
  ["find", ["Identify the lesion", "حدّد الآفة"]],
  ["select", ["Select an instrument", "اختر أداة"]],
  ["treat", ["Remove the caries", "أزل التسوس"]],
  ["done", ["Review and retry", "راجع وأعد المحاولة"]],
];

export function VrExercise({
  stage,
  instrument,
  percent,
  feedback,
  tally,
  onInspected,
  onInstrument,
  onReview,
  onReset,
}: {
  stage: Stage;
  instrument: Instrument | null;
  percent: number;
  feedback: Both | null;
  tally: Tally;
  onInspected: () => void;
  onInstrument: (instrument: Instrument) => void;
  onReview: () => void;
  onReset: () => void;
}) {
  const { tr } = useI18n();
  const say = (text: Both) => tr(...(text as [string, string]));
  const current = STEPS.findIndex(([id]) => id === stage);
  const hint: Record<Stage, Both> = {
    inspect: [
      "Rotate the tooth and look at every side of the biting surface. When ready, continue.",
      "دوّر السن وانظر إلى كل جوانب السطح الإطباقي. ثم تابع عندما تكون جاهزًا.",
    ],
    find: [
      "Click the diseased spot on the biting surface.",
      "انقر على الموضع المصاب على السطح الإطباقي.",
    ],
    select: ["Choose the instrument to start with.", "اختر الأداة التي ستبدأ بها."],
    treat: [
      "Press and drag on the dark area to remove it.",
      "اضغط واسحب على المنطقة الداكنة لإزالتها.",
    ],
    done: ["Review the result below, then try again.", "راجع النتيجة أدناه ثم أعد المحاولة."],
  };
  const choosing = stage === "select" || stage === "treat";
  const results: [string, number | string][] = [
    [tr("Carious volume removed", "حجم التسوس المُزال"), `${percent}%`],
    [tr("Presses that removed caries", "ضغطات أزالت تسوسًا"), tally.removing],
    [tr("Wrong spots chosen as the lesion", "مواضع خاطئة حُدّدت كآفة"), tally.wrongSpot],
    [tr("Presses on healthy tissue", "ضغطات على نسيج سليم"), tally.healthy],
    [tr("Excavator tried on intact enamel", "محاولات بالمجرفة على مينا سليمة"), tally.enamel],
    [tr("Looking or checking instrument used to cut", "استخدام أداة فحص للقطع"), tally.looking],
  ];

  return (
    <section className="card" aria-label={tr("Caries exercise", "تمرين إزالة التسوس")}>
      <ol className="grid gap-1 text-sm">
        {STEPS.map(([id, label], i) => (
          <li
            key={id}
            aria-current={id === stage ? "step" : undefined}
            className={id === stage ? "font-semibold text-primary" : "muted"}
          >
            {i + 1}. {say(label)}
            {i < current && <span aria-label={tr("done", "تم")}> ✓</span>}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm">{say(hint[stage])}</p>
      {stage === "inspect" && (
        <button type="button" className="primary-button mt-3" onClick={onInspected}>
          {tr("I have inspected the tooth", "فحصت السن")}
        </button>
      )}
      {(choosing || stage === "done") && (
        <fieldset className="mt-3 grid gap-2" disabled={!choosing}>
          <legend className="text-sm font-semibold">{tr("Instrument", "الأداة")}</legend>
          {(Object.keys(INSTRUMENTS) as Instrument[]).map((id) => (
            <label key={id} className="flex items-start gap-2 text-sm">
              <input
                type="radio"
                name="instrument"
                className="mt-1"
                checked={instrument === id}
                onChange={() => onInstrument(id)}
              />
              <span>
                <strong>{say(INSTRUMENTS[id].name)}</strong>
                <span className="muted block text-xs">{say(INSTRUMENTS[id].about)}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {(stage === "treat" || stage === "done") && (
        <label className="mt-4 block text-sm">
          {tr(`Carious tissue removed: ${percent}%`, `النسيج المتسوس المُزال: ${percent}%`)}
          <progress className="mt-1 block w-full" max={100} value={percent} />
        </label>
      )}
      <p role="status" className="mt-3 text-sm font-medium">
        {feedback ? say(feedback) : ""}
      </p>
      {stage === "done" && (
        <div className="mt-3 border-t border-border pt-3 text-sm">
          <h3 className="font-semibold">
            {tr("Measured in this attempt", "ما قيس في هذه المحاولة")}
          </h3>
          <dl className="mt-2 grid gap-1">
            {results.map(([name, value]) => (
              <div key={name} className="flex justify-between gap-3">
                <dt className="muted">{name}</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="muted mt-2 text-xs">
            {tr(
              "Not measured: pressure, speed, angle, heat, damage to healthy tissue (this simulation cannot cut it) or risk to the pulp. This is not a score of clinical skill.",
              "لا يُقاس: الضغط والسرعة والزاوية والحرارة وأذى النسيج السليم (لا تستطيع هذه المحاكاة قطعه) أو الخطر على اللب. هذه ليست درجة للمهارة السريرية.",
            )}
          </p>
          <button type="button" className="outlined-button" onClick={onReview}>
            {tr("View the cavity in cutaway", "عرض الحفرة في المقطع")}
          </button>
        </div>
      )}
      <button type="button" className="outlined-button" onClick={onReset}>
        {tr("Reset and try again", "إعادة التمرين")}
      </button>
    </section>
  );
}
