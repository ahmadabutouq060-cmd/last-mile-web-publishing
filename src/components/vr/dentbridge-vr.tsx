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
import type { Preset, createToothScene } from "@/lib/vr/tooth-scene";
import {
  EMPTY_SKILLS,
  clearSkills,
  loadSkills,
  recordAttempt,
  recordCompletion,
  saveSkills,
  type Skills,
} from "@/lib/mouth/progress";
import type { HandTarget } from "@/lib/interaction/input";
import { HandStage, type HudItem } from "./hand-stage";
import { MouthLab } from "./mouth/mouth-lab";
import { SkillMap } from "./mouth/skill-map";
import { VrAssessment } from "./vr-assessment";
import { VrExercise, emptyTally, type Stage, type Tally } from "./vr-exercise";

type Tab = "mouth" | "mirror" | "explore" | "exercise" | "assessment" | "skills";
type Scene = ReturnType<typeof createToothScene>;

const ALL: Record<Structure, boolean> = { enamel: true, dentin: true, pulp: true, root: true };
const NAMES = Object.keys(ALL) as Structure[];
const SWATCH: Record<Structure, string> = {
  enamel: "#f4f0e4",
  dentin: "#e3c27a",
  pulp: "#c9484f",
  root: "#d9b98a",
};

type Feedback =
  | "found"
  | "missed"
  | ToolResult
  | "useBur"
  | "burChosen"
  | "excavatorReady"
  | "chooseFirst"
  | "complete";

const FEEDBACK: Record<Feedback, Both> = {
  found: [
    "Correct: that dark area is the simulated lesion.",
    "صحيح: المنطقة الداكنة هي الآفة المحاكاة.",
  ],
  useBur: [
    "The enamel over the lesion is still intact, so the excavator cannot start. Choose the round bur.",
    "المينا فوق الآفة ما زالت سليمة، فلا يمكن للمجرفة أن تبدأ. اختر السنبلة الكروية.",
  ],
  burChosen: [
    "Good: the round bur cuts carious enamel and dentin. Keep it on the dark area.",
    "جيد: السنبلة الكروية تزيل المينا والعاج المتسوسين. أبقها على المنطقة الداكنة.",
  ],
  excavatorReady: [
    "Good: the enamel is open, so the excavator can lift softened dentin.",
    "جيد: المينا مفتوحة، فيمكن للمجرفة رفع العاج الطري.",
  ],
  chooseFirst: ["Choose an instrument first.", "اختر أداة أولًا."],
  missed: [
    "That spot is healthy. Look for the dark area on the biting surface.",
    "هذا الموضع سليم. ابحث عن المنطقة الداكنة على السطح الإطباقي.",
  ],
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
  const [tab, setTab] = useState<Tab>("mouth");
  const [skills, setSkills] = useState<Skills>(EMPTY_SKILLS);
  const [visible, setVisible] = useState(ALL);
  const [selected, setSelected] = useState<Structure | null>(null);
  const [stage, setStage] = useState<Stage>("inspect");
  const [instrument, setInstrument] = useState<Instrument | null>(null);
  const [cutaway, setCutaway] = useState(false);
  const [labels, setLabels] = useState(true);
  const tally = useRef<Tally>(emptyTally());
  const [cursor, setCursor] = useState({ x: -0.3, z: 0 });
  const [keyboard, setKeyboard] = useState(false);
  const [percent, setPercent] = useState(0);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [progress, setProgress] = useState<VrProgress>(EMPTY_PROGRESS);
  const [storageFailed, setStorageFailed] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const field = useRef<LesionField>(null);
  field.current ??= new LesionField();
  /** What a camera-hand pinch does on the molar: turn it, or work on it. */
  const [handMode, setHandMode] = useState<"inspect" | "use">("inspect");
  const box = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);

  useEffect(() => {
    setProgress(loadProgress(owner));
    setSkills(loadSkills(owner));
  }, [owner]);
  /** Applies a change to the tooth records as they are now, then stores them. */
  const keep = useCallback(
    (change: (now: Skills) => Skills) => {
      const next = change(loadSkills(owner));
      setSkills(next);
      setStorageFailed(!saveSkills(owner, next));
    },
    [owner],
  );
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

  /** `press` marks the start of a press, so that holding the bur down is counted once. */
  function applyInstrument(x: number, z: number, press: boolean) {
    if (stageNow.current !== "treat" || !instrument) return;
    const lesion = field.current!;
    const result = lesion.apply(x, z, instrument);
    // A spot already cleaned out is not counted as a press on healthy tissue.
    if (press && !(result === "healthy" && lesionDepth(x, z) > 0)) {
      const counted = {
        removed: "removing",
        healthy: "healthy",
        enamel: "enamel",
        "no-effect": "looking",
      } as const;
      tally.current[counted[result]] += 1;
    }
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
      stageNow.current = "select";
      setStage("select");
      setCursor({ x, z });
    } else tally.current.wrongSpot += 1;
  }

  function chooseInstrument(id: Instrument) {
    setInstrument(id);
    const opened = field.current!.enamelOpened();
    const cuts = id === "bur" || (id === "excavator" && opened);
    setFeedback(
      id === "bur"
        ? "burChosen"
        : id === "excavator"
          ? opened
            ? "excavatorReady"
            : "useBur"
          : "no-effect",
    );
    if (cuts && stage === "select") {
      stageNow.current = "treat";
      setStage("treat");
    }
  }

  /** A click or key press on the surface during the exercise. */
  function act(x: number, z: number) {
    if (stage === "find") identify(x, z);
    else if (stage === "select") setFeedback("chooseFirst");
    else applyInstrument(x, z, true);
  }

  const handlers = useRef<Parameters<typeof createToothScene>[1]>(null!);
  handlers.current = {
    onPick(structure, x, z, onTop) {
      if (tab === "explore") setSelected(structure);
      // A press on the lesion while treating was already handled when it started.
      else if (onTop && !(stage === "treat" && lesionDepth(x, z) > 0)) {
        setCursor({ x, z });
        act(x, z);
      }
    },
    onToolStart(x, z) {
      if (tab !== "exercise" || stage !== "treat") return false;
      // Pressing away from the lesion still rotates the view.
      if (lesionDepth(x, z) === 0) return false;
      setKeyboard(false);
      applyInstrument(x, z, true);
      return true;
    },
    onToolMove: (x, z) => applyInstrument(x, z, false),
    onContextLost: () => setStatus("failed"),
  };

  function redraw() {
    const exploring = tab === "explore";
    // The exercise always starts from the whole tooth; layers can be hidden again when reviewing.
    const shown = exploring || stageNow.current === "done" ? visible : ALL;
    scene.current?.update({
      visible: shown,
      selected: exploring ? selected : null,
      lesion: tab === "exercise" ? field.current : null,
      cursor: tab === "exercise" && keyboard && stageNow.current !== "done" ? cursor : null,
      cutaway,
      labels:
        labels && exploring
          ? {
              enamel: say(STRUCTURE_TEXT.enamel.name),
              dentin: say(STRUCTURE_TEXT.dentin.name),
              pulp: say(STRUCTURE_TEXT.pulp.name),
              root: say(STRUCTURE_TEXT.root.name),
            }
          : null,
    });
  }
  useEffect(redraw, [
    visible,
    selected,
    tab,
    stage,
    cursor,
    keyboard,
    status,
    cutaway,
    labels,
    say,
  ]);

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
      if (stage === "inspect" || stage === "done") return;
      act(cursor.x, cursor.z);
    } else return;
    event.preventDefault();
  }

  function resetExercise() {
    field.current!.reset();
    tally.current = emptyTally();
    stageNow.current = "inspect";
    setStage("inspect");
    setPercent(0);
    setFeedback(null);
    setInstrument(null);
    setCutaway(false);
    setCursor({ x: -0.3, z: 0 });
    setHandMode("inspect");
    redraw();
  }

  function inspected() {
    stageNow.current = "find";
    setStage("find");
    setCutaway(false);
  }

  useEffect(() => {
    scene.current?.setHandMode(handMode);
  }, [handMode, status]);

  const hand: HandTarget = {
    aim: (at) => scene.current?.hand.aim(at) ?? null,
    grab: (at) => scene.current?.hand.grab(at),
    move: (at, twist) => scene.current?.hand.move(at, twist),
    release: () => scene.current?.hand.release(),
    cancel: () => scene.current?.hand.cancel(),
  };
  const choosing = stage === "select" || stage === "treat";
  const hud: HudItem[] = [
    {
      id: "inspect",
      label: tr("Inspect", "فحص"),
      active: handMode === "inspect",
      run: () => setHandMode("inspect"),
    },
    {
      id: "use",
      label: tr("Use tool", "استخدم الأداة"),
      active: handMode === "use",
      run: () => setHandMode("use"),
    },
    ...(stage === "inspect"
      ? [{ id: "inspected", label: tr("I have inspected", "فحصت السن"), run: inspected }]
      : []),
    ...(choosing
      ? (["bur", "excavator"] as const).map((id) => ({
          id,
          label: say(INSTRUMENTS[id].name),
          active: instrument === id,
          run: () => chooseInstrument(id),
        }))
      : []),
    { id: "reset", label: tr("Reset", "إعادة ضبط"), run: resetExercise },
  ];

  const presets: [Preset, string][] = [
    ["angled", tr("Angled", "مائل")],
    ["cheek", tr("Cheek side", "الجهة الخدية")],
    ["side", tr("Front end", "الجهة الأمامية")],
    ["top", tr("Biting surface", "السطح الإطباقي")],
  ];

  const tabs: [Tab, string][] = [
    ["mouth", tr("Full mouth", "الفم كاملًا")],
    ["mirror", tr("Mirror practice", "تدريب المرآة")],
    ["explore", tr("Explore the molar", "استكشاف الضرس")],
    ["exercise", tr("Caries exercise", "تمرين إزالة التسوس")],
    ["assessment", tr("Short assessment", "تقييم قصير")],
    ["skills", tr("Skill map", "خريطة المهارات")],
  ];
  const molar = tab === "explore" || tab === "exercise";
  const info = selected ? STRUCTURE_TEXT[selected] : null;

  return (
    <div className="grid gap-5">
      <p className="info-banner !my-0">
        {tr(
          "An interactive 3D simulation for learning, on screen, with optional camera-hand control and, for the full mouth, a VR headset. It is not clinical guidance. Progress is saved in this browser only; it does not sync with your DENTBRIDGE account.",
          "محاكاة تفاعلية ثلاثية الأبعاد للتعلّم على الشاشة، مع تحكم اختياري باليد عبر الكاميرا، ونظارة واقع افتراضي للفم الكامل. ليست توجيهًا سريريًا. يُحفظ التقدّم في هذا المتصفح فقط ولا يتزامن مع حسابك في DENTBRIDGE.",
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

      {(tab === "mouth" || tab === "mirror") && (
        <MouthLab
          key={tab}
          practising={tab === "mirror"}
          onCaries={() => setTab("exercise")}
          onAttempt={(fdi) => keep((now) => recordAttempt(now, fdi))}
          onComplete={(fdi, ms) => keep((now) => recordCompletion(now, fdi, ms))}
        />
      )}

      {tab === "skills" && <SkillMap skills={skills} />}

      {tab === "assessment" && (
        <VrAssessment
          saved={progress.assessment}
          onFinish={(score, total) =>
            store({ ...progress, assessment: { score, total, at: new Date().toISOString() } })
          }
        />
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" hidden={!molar}>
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
          <HandStage
            target={hand}
            hud={hud}
            disabled={tab !== "exercise" || status === "failed"}
            offered={tab === "exercise"}
            hidden={status === "failed"}
          >
            <div
              ref={box}
              tabIndex={0}
              role="application"
              aria-label={tr("3D molar model", "نموذج الضرس ثلاثي الأبعاد")}
              aria-describedby="vr-help"
              onKeyDown={onKey}
              dir="ltr"
              className="relative h-[26rem] w-full overflow-hidden rounded-lg bg-muted focus-visible:outline-2 focus-visible:outline-primary"
            />
          </HandStage>
          <div className="mt-3 grid gap-2" hidden={status !== "ready"}>
            <div className="flex flex-wrap items-center gap-2">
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
            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label={tr("Camera views", "زوايا العرض")}
            >
              <span className="muted text-xs">{tr("View:", "العرض:")}</span>
              {presets.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className="outlined-button !mt-0"
                  onClick={() => scene.current?.preset(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={cutaway}
                  onChange={(e) => setCutaway(e.target.checked)}
                />
                {tr("Cutaway (show inside)", "مقطع (إظهار الداخل)")}
              </label>
              {tab === "explore" && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={labels}
                    onChange={(e) => setLabels(e.target.checked)}
                  />
                  {tr("Names on the model", "الأسماء على النموذج")}
                </label>
              )}
            </div>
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
            <VrExercise
              stage={stage}
              instrument={instrument}
              percent={percent}
              feedback={feedback && FEEDBACK[feedback]}
              tally={tally.current}
              onInspected={inspected}
              onInstrument={chooseInstrument}
              onReview={() => setCutaway(true)}
              onReset={resetExercise}
            />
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
                    <span
                      aria-hidden="true"
                      className="size-3 shrink-0 rounded-full border border-border"
                      style={{ background: SWATCH[name] }}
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
            <button
              type="button"
              className="outlined-button"
              onClick={() => {
                setVisible(ALL);
                setSelected(null);
              }}
            >
              {tr("Show all parts", "إظهار كل الأجزاء")}
            </button>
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

      <section className="card" hidden={!molar}>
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
          disabled={!progress.exercise && !progress.assessment && !Object.keys(skills.teeth).length}
          onClick={() => {
            clearProgress(owner);
            clearSkills(owner);
            setSkills(EMPTY_SKILLS);
            setProgress(EMPTY_PROGRESS);
          }}
        >
          {tr("Clear saved progress", "مسح التقدّم المحفوظ")}
        </button>
      </section>
    </div>
  );
}
