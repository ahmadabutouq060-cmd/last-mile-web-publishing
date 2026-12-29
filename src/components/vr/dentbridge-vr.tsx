import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { INSTRUMENTS, SIMPLIFICATIONS, STRUCTURE_TEXT, type Both } from "@/lib/vr/content";
import {
  EMPTY_PROGRESS,
  clearProgress,
  loadProgress,
  saveProgress,
  type VrProgress,
} from "@/lib/vr/progress";
import { LesionField, lesionDepth, type Instrument, type ToolResult } from "@/lib/vr/tooth-math";
import type { Structure } from "@/lib/vr/tooth-meshes";
import type { createToothScene } from "@/lib/vr/tooth-scene";
import { VrAssessment } from "./vr-assessment";

type Tab = "explore" | "exercise" | "assessment";
type Stage = "find" | "treat" | "done";
type Scene = ReturnType<typeof createToothScene>;

const ALL: Record<Structure, boolean> = { enamel: true, dentin: true, pulp: true, root: true };
const NAMES = Object.keys(ALL) as Structure[];

const FEEDBACK: Record<"found" | "missed" | ToolResult | "needFind" | "complete", Both> = {
  found: [
    "Correct: that dark area is the simulated lesion. Now choose an instrument and work on it.",
    "صحيح: المنطقة الداكنة هي الآفة المحاكاة. اختر الآن أداة واعمل عليها.",
  ],
  missed: [
    "That spot is healthy. Look for the dark area on the biting surface.",
    "هذا الموضع سليم. ابحث عن المنطقة الداكنة على السطح الإطباقي.",
  ],
  needFind: ["First identify the lesion.", "حدّد الآفة أولًا."],
  removed: ["Removing carious tissue…", "جارٍ إزالة النسيج المتسوس…"],
  healthy: [
    "Healthy tissue: keep the instrument on the carious area.",
    "نسيج سليم: أبقِ الأداة على المنطقة المتسوسة.",
  ],
  enamel: [
    "The excavator cannot cut enamel here. Open the enamel with the round bur first.",
    "المجرفة لا تقطع المينا هنا. افتح المينا بالسنبلة الكروية أولًا.",
  ],
  "no-effect": [
    "This instrument is for looking and checking; it removes nothing.",
    "هذه الأداة للرؤية والفحص ولا تزيل شيئًا.",
  ],
  complete: [
    "Well done. All the simulated caries has been removed. This result is saved in this browser.",
    "أحسنت. أُزيل كل التسوس المحاكى، وحُفظت النتيجة في هذا المتصفح.",
  ],
};

export function DentbridgeVr({ owner }: { owner: string }) {
  const { tr } = useI18n();
  const say = useCallback((text: Both) => tr(text[0], text[1]), [tr]);
  const [tab, setTab] = useState<Tab>("explore");
  const [visible, setVisible] = useState(ALL);
  const [selected, setSelected] = useState<Structure | null>(null);
  const [stage, setStage] = useState<Stage>("find");
  const [instrument, setInstrument] = useState<Instrument>("explorer");
  const [cursor, setCursor] = useState({ x: -0.3, z: 0 });
  const [keyboard, setKeyboard] = useState(false);
  const [percent, setPercent] = useState(0);
  const [feedback, setFeedback] = useState<keyof typeof FEEDBACK | null>(null);
  const [progress, setProgress] = useState<VrProgress>(EMPTY_PROGRESS);
  const [storageFailed, setStorageFailed] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const field = useRef<LesionField>(null);
  field.current ??= new LesionField();
  const box = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);

  useEffect(() => setProgress(loadProgress(owner)), [owner]);
  const store = useCallback(
    (next: VrProgress) => {
      setProgress(next);
      setStorageFailed(!saveProgress(owner, next));
    },
    [owner],
  );

  // The scene calls these; a ref keeps them current without rebuilding the 3D view.
  const stageNow = useRef(stage);
  stageNow.current = stage;

  function applyInstrument(x: number, z: number) {
    if (stageNow.current !== "treat") return;
    const lesion = field.current!;
    const result = lesion.apply(x, z, instrument);
    const share = lesion.progress();
    setPercent(Math.floor(share * 100));
    if (result === "removed" && share >= 1) {
      stageNow.current = "done";
      setStage("done");
      setFeedback("complete");
      store({
        ...progress,
        exercise: {
          completedAt: new Date().toISOString(),
          times: (progress.exercise?.times ?? 0) + 1,
        },
      });
    } else setFeedback(result);
    redraw();
  }

  function identify(x: number, z: number) {
    const found = lesionDepth(x, z) > 0;
    setFeedback(found ? "found" : "missed");
    if (found) {
      setStage("treat");
      setCursor({ x, z });
    }
  }

  const handlers = useRef<Parameters<typeof createToothScene>[1]>(null!);
  handlers.current = {
    onPick(structure, x, z, onTop) {
      if (tab === "explore") setSelected(structure);
      else if (stage === "find" && onTop) {
        setCursor({ x, z });
        identify(x, z);
      }
    },
    onToolStart(x, z) {
      if (tab !== "exercise" || stage !== "treat") return false;
      // Pressing away from the lesion still rotates the view.
      if (lesionDepth(x, z) === 0) return false;
      setKeyboard(false);
      applyInstrument(x, z);
      return true;
    },
    onToolMove: applyInstrument,
    onContextLost: () => setStatus("failed"),
  };

  function redraw() {
    scene.current?.update({
      visible,
      selected: tab === "explore" ? selected : null,
      lesion: tab === "exercise" ? field.current : null,
      cursor: tab === "exercise" && keyboard && stage !== "done" ? cursor : null,
    });
  }
  useEffect(redraw, [visible, selected, tab, stage, cursor, keyboard, status]);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    // The 3D library is large, so it is only fetched when this page is opened.
    import("@/lib/vr/tooth-scene")
      .then(({ createToothScene }) => {
        if (cancelled || !box.current) return;
        scene.current = createToothScene(box.current, {
          onPick: (...a) => handlers.current.onPick(...a),
          onToolStart: (...a) => handlers.current.onToolStart(...a),
          onToolMove: (...a) => handlers.current.onToolMove(...a),
          onContextLost: () => handlers.current.onContextLost(),
        });
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("failed");
      });
    return () => {
      cancelled = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [attempt]);

  function onKey(event: KeyboardEvent) {
    const view = scene.current;
    if (!view) return;
    const moving = tab === "exercise" && !event.shiftKey;
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const arrow = arrows[event.key];
    if (arrow && moving) {
      setKeyboard(true);
      const limit = (value: number) => Math.min(1, Math.max(-1, value));
      setCursor((c) => ({
        x: limit(c.x + arrow[0] * 0.08),
        z: limit(c.z + arrow[1] * 0.08),
      }));
    } else if (arrow) view.rotate(-arrow[0] * 0.2, arrow[1] * 0.15);
    else if (event.key === "+" || event.key === "=") view.zoom(0.85);
    else if (event.key === "-") view.zoom(1.18);
    else if (event.key === "0") view.resetView();
    else if (tab === "exercise" && (event.key === "Enter" || event.key === " ")) {
      setKeyboard(true);
      if (stage === "find") identify(cursor.x, cursor.z);
      else applyInstrument(cursor.x, cursor.z);
    } else return;
    event.preventDefault();
  }

  function resetExercise() {
    field.current!.reset();
    stageNow.current = "find";
    setStage("find");
    setPercent(0);
    setFeedback(null);
    setInstrument("explorer");
    setCursor({ x: -0.3, z: 0 });
    redraw();
  }

  const tabs: [Tab, string][] = [
    ["explore", tr("Explore the molar", "استكشاف الضرس")],
    ["exercise", tr("Caries exercise", "تمرين إزالة التسوس")],
    ["assessment", tr("Short assessment", "تقييم قصير")],
  ];
  const info = selected ? STRUCTURE_TEXT[selected] : null;

  return (
    <div className="grid gap-5">
      <p className="info-banner !my-0">
        {tr(
          "An interactive 3D simulation on your screen for learning. It is not headset virtual reality and not clinical guidance. Progress is saved in this browser only; it does not sync with your DENTBRIDGE account.",
          "محاكاة تفاعلية ثلاثية الأبعاد على الشاشة للتعلّم. ليست واقعًا افتراضيًا بنظارة وليست توجيهًا سريريًا. يُحفظ التقدّم في هذا المتصفح فقط ولا يتزامن مع حسابك في DENTBRIDGE.",
        )}
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={tr("Activity", "النشاط")}>
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            className={tab === id ? "primary-button !mt-0" : "outlined-button !mt-0"}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "assessment" && (
        <VrAssessment
          saved={progress.assessment}
          onFinish={(score, total) =>
            store({ ...progress, assessment: { score, total, at: new Date().toISOString() } })
          }
        />
      )}

      <div
        className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"
        hidden={tab === "assessment"}
      >
        <section className="card min-w-0">
          {status === "failed" ? (
            <div role="alert" className="error-message">
              <p>
                {tr(
                  "The 3D view could not start. Your browser or device may have 3D graphics (WebGL) turned off. The descriptions and the assessment still work.",
                  "تعذّر تشغيل العرض ثلاثي الأبعاد. قد تكون رسوميات ثلاثية الأبعاد (WebGL) معطّلة في المتصفح أو الجهاز. ما زالت الأوصاف والتقييم تعمل.",
                )}
              </p>
              <button
                type="button"
                className="outlined-button"
                onClick={() => setAttempt((n) => n + 1)}
              >
                {tr("Try again", "حاول مجددًا")}
              </button>
            </div>
          ) : (
            status === "loading" && (
              <p role="status" className="muted">
                {tr("Loading the 3D model…", "جارٍ تحميل النموذج ثلاثي الأبعاد…")}
              </p>
            )
          )}
          <div
            ref={box}
            tabIndex={0}
            role="application"
            aria-label={tr("3D molar model", "نموذج الضرس ثلاثي الأبعاد")}
            aria-describedby="vr-help"
            onKeyDown={onKey}
            className="h-[26rem] w-full rounded-lg bg-muted focus-visible:outline-2 focus-visible:outline-primary"
            hidden={status === "failed"}
          />
          <div className="mt-3 flex flex-wrap gap-2" hidden={status !== "ready"}>
            <button
              type="button"
              className="outlined-button !mt-0"
              onClick={() => scene.current?.zoom(0.85)}
            >
              <ZoomIn size={15} /> {tr("Zoom in", "تكبير")}
            </button>
            <button
              type="button"
              className="outlined-button !mt-0"
              onClick={() => scene.current?.zoom(1.18)}
            >
              <ZoomOut size={15} /> {tr("Zoom out", "تصغير")}
            </button>
            <button
              type="button"
              className="outlined-button !mt-0"
              onClick={() => scene.current?.resetView()}
            >
              <RotateCcw size={15} /> {tr("Reset view", "إعادة ضبط العرض")}
            </button>
          </div>
          <p id="vr-help" className="muted mt-3 text-xs">
            {tab === "exercise"
              ? tr(
                  "Mouse: drag to rotate, wheel to zoom; click the lesion, then press and drag on it to work. Keyboard: select the model, move the ring with the arrows, press Enter or Space to act, Shift + arrows to rotate, + and − to zoom, 0 to reset.",
                  "الفأرة: اسحب للتدوير واستخدم العجلة للتكبير؛ انقر على الآفة ثم اضغط واسحب عليها للعمل. لوحة المفاتيح: حدّد النموذج، حرّك الحلقة بالأسهم، اضغط Enter أو المسافة للتنفيذ، Shift مع الأسهم للتدوير، + و− للتكبير، 0 لإعادة الضبط.",
                )
              : tr(
                  "Mouse: drag to rotate, wheel to zoom, click a part to select it. Keyboard: select the model, then arrows to rotate, + and − to zoom, 0 to reset.",
                  "الفأرة: اسحب للتدوير واستخدم العجلة للتكبير وانقر على جزء لتحديده. لوحة المفاتيح: حدّد النموذج ثم الأسهم للتدوير و+ و− للتكبير و0 لإعادة الضبط.",
                )}
          </p>
        </section>

        <div className="grid min-w-0 content-start gap-5">
          {tab === "exercise" && (
            <section className="card" aria-label={tr("Caries exercise", "تمرين إزالة التسوس")}>
              <p className="eyebrow">
                {stage === "find"
                  ? tr("STEP 1: FIND THE LESION", "الخطوة 1: حدّد الآفة")
                  : stage === "treat"
                    ? tr("STEP 2: REMOVE THE CARIES", "الخطوة 2: أزل التسوس")
                    : tr("COMPLETED", "اكتمل")}
              </p>
              <fieldset className="mt-3 grid gap-2" disabled={stage === "done"}>
                <legend className="text-sm font-semibold">{tr("Instrument", "الأداة")}</legend>
                {(Object.keys(INSTRUMENTS) as Instrument[]).map((id) => (
                  <label key={id} className="flex items-start gap-2 text-sm">
                    <input
                      type="radio"
                      name="instrument"
                      className="mt-1"
                      checked={instrument === id}
                      onChange={() => setInstrument(id)}
                    />
                    <span>
                      <strong>{say(INSTRUMENTS[id].name)}</strong>
                      <span className="muted block text-xs">{say(INSTRUMENTS[id].about)}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              <label className="mt-4 block text-sm">
                {tr(`Carious tissue removed: ${percent}%`, `النسيج المتسوس المُزال: ${percent}%`)}
                <progress className="mt-1 block w-full" max={100} value={percent} />
              </label>
              <p role="status" className="mt-3 text-sm">
                {feedback
                  ? say(FEEDBACK[feedback])
                  : tr(
                      "Click the diseased spot on the biting surface.",
                      "انقر على الموضع المصاب على السطح الإطباقي.",
                    )}
              </p>
              <button type="button" className="outlined-button" onClick={resetExercise}>
                {tr("Reset and try again", "إعادة التمرين")}
              </button>
            </section>
          )}

          <section className="card" hidden={tab === "exercise" && stage !== "done"}>
            <h2 className="card-title">{tr("Structures and layers", "البنى والطبقات")}</h2>
            <ul className="mt-3 grid gap-2">
              {NAMES.map((name) => (
                <li key={name} className="flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={visible[name]}
                      onChange={(e) => {
                        setVisible({ ...visible, [name]: e.target.checked });
                        if (!e.target.checked && selected === name) setSelected(null);
                      }}
                    />
                    {tr(
                      `Show ${STRUCTURE_TEXT[name].name[0].toLowerCase()}`,
                      `إظهار ${STRUCTURE_TEXT[name].name[1]}`,
                    )}
                  </label>
                  {tab === "explore" && (
                    <button
                      type="button"
                      className="text-button"
                      aria-pressed={selected === name}
                      onClick={() => {
                        setSelected(selected === name ? null : name);
                        setVisible({ ...visible, [name]: true });
                      }}
                    >
                      {selected === name
                        ? tr("Deselect", "إلغاء التحديد")
                        : tr(
                            `Select ${STRUCTURE_TEXT[name].name[0].toLowerCase()}`,
                            `تحديد ${STRUCTURE_TEXT[name].name[1]}`,
                          )}
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {tab === "explore" && (
              <div className="mt-4 border-t border-border pt-4" aria-live="polite">
                {info ? (
                  <>
                    <h3 className="font-semibold">{say(info.name)}</h3>
                    <p className="eyebrow">{say(info.kind)}</p>
                    <p className="mt-1 text-sm">{say(info.about)}</p>
                  </>
                ) : (
                  <p className="muted text-sm">
                    {tr(
                      "Select a part to highlight it and read about it.",
                      "حدّد جزءًا لإبرازه وقراءة وصفه.",
                    )}
                  </p>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      <section className="card">
        <h2 className="card-title">
          {tr("Simplifications in this model", "التبسيطات في هذا النموذج")}
        </h2>
        <ul className="muted mt-2 list-disc ps-5 text-sm">
          {SIMPLIFICATIONS.map((line) => (
            <li key={line[0]}>{say(line)}</li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2 className="card-title">
          {tr("Your progress on this device", "تقدّمك على هذا الجهاز")}
        </h2>
        <ul className="mt-2 text-sm">
          <li>
            {progress.exercise
              ? tr(
                  `Caries exercise completed ${progress.exercise.times} time(s).`,
                  `اكتمل تمرين التسوس ${progress.exercise.times} مرة.`,
                )
              : tr("Caries exercise not completed yet.", "لم يكتمل تمرين التسوس بعد.")}
          </li>
          <li>
            {progress.assessment
              ? tr(
                  `Last assessment: ${progress.assessment.score} of ${progress.assessment.total}.`,
                  `آخر تقييم: ${progress.assessment.score} من ${progress.assessment.total}.`,
                )
              : tr("Assessment not taken yet.", "لم يُجرَ التقييم بعد.")}
          </li>
        </ul>
        {storageFailed && (
          <p role="alert" className="error-message">
            {tr(
              "This browser did not allow saving, so progress will be lost when you leave.",
              "لم يسمح المتصفح بالحفظ، لذا سيضيع التقدّم عند المغادرة.",
            )}
          </p>
        )}
        <button
          type="button"
          className="outlined-button"
          disabled={!progress.exercise && !progress.assessment}
          onClick={() => {
            clearProgress(owner);
            setProgress(EMPTY_PROGRESS);
          }}
        >
          {tr("Clear saved progress", "مسح التقدّم المحفوظ")}
        </button>
      </section>
    </div>
  );
}
