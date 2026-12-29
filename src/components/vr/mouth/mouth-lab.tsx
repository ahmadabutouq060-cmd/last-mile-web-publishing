import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import type { Sight, MirrorPose } from "@/lib/mouth/mirror";
import type { MouthPick, MouthPreset, MouthScene, Nudge } from "@/lib/mouth/scene";
import {
  PRACTICE_TEETH,
  QUADRANTS,
  SURFACES,
  searchTeeth,
  surfaceName,
  toothByFdi,
  type Both,
  type PracticeTooth,
  type Surface,
} from "@/lib/mouth/teeth";
import type { HandTarget } from "@/lib/interaction/input";
import { HandStage, type HudItem } from "../hand-stage";
import { Challenge, useChallenge } from "./challenge";
import { Headset } from "./headset";
import { InstrumentTray } from "./instrument-tray";
import { ToothChart } from "./tooth-chart";

type Practice = ReturnType<MouthScene["practice"]>;
type Run = {
  fdi: PracticeTooth;
  place: number;
  startedAt: number;
  setup: Practice;
  tries: number;
  doneMs: number | null;
};

const SIGHT: Record<Exclude<Sight, "seen">, Both> = {
  "behind-mirror": [
    "The back of the mirror is towards you or the tooth. Turn the mirror.",
    "ظهر المرآة نحوك أو نحو السن. أدر المرآة.",
  ],
  "outside-mirror": [
    "The mirror does not show that part yet. Turn, tilt or move it and look again.",
    "المرآة لا تُظهر ذلك الجزء بعد. أدرها أو أملها أو حرّكها وانظر مجددًا.",
  ],
  "faces-away": [
    "From this mirror position that surface faces away. Move the mirror to the tongue side.",
    "من هذا الموضع يكون السطح متجهًا بعيدًا. حرّك المرآة إلى جهة اللسان.",
  ],
  blocked: [
    "Something is in the way of the view. Move the mirror.",
    "هناك ما يحجب الرؤية. حرّك المرآة.",
  ],
};

/** The full mouth, and (with `practising`) the mirror exercise inside it. */
export function MouthLab({
  practising,
  onCaries,
  onAttempt,
  onComplete,
}: {
  practising: boolean;
  onCaries: () => void;
  onAttempt: (fdi: number) => void;
  onComplete: (fdi: number, ms: number) => void;
}) {
  const { tr } = useI18n();
  const say = (text: Both) => tr(text[0], text[1]);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [surface, setSurface] = useState<Surface | null>(null);
  const [arches, setArches] = useState<"both" | "upper" | "lower">("both");
  const [soft, setSoft] = useState({ gums: true, palate: true, tongue: true });
  const [explorer, setExplorer] = useState(false);
  const [mirror, setMirror] = useState<MirrorPose | null>(null);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [run, setRun] = useState<Run | null>(null);
  const [copy, setCopy] = useState<number | null>(null);
  const [copyDrag, setCopyDrag] = useState<"move" | "rotate">("move");
  /** "Inspect a copy" was pressed with no tooth chosen: the next tooth touched is copied. */
  const [copying, setCopying] = useState(false);
  const [inHeadset, setInHeadset] = useState(false);
  const challenge = useChallenge(copy !== null);
  const box = useRef<HTMLDivElement>(null);
  const scene = useRef<MouthScene | null>(null);

  const tooth = selected ? toothByFdi(selected) : null;
  /** The tooth the mirror is being used on. */
  const reference = run?.fdi ?? selected ?? 46;
  const results = query ? searchTeeth(query) : [];

  function select(fdi: number) {
    setSelected(fdi);
    setSurface(null);
    // The other jaw is put away, so that nothing stands in front of the chosen tooth.
    setArches(toothByFdi(fdi).arch);
    scene.current?.focus(fdi);
  }

  function toggle(instrument: "mirror" | "explorer") {
    if (instrument === "explorer") return setExplorer((held) => !held);
    if (mirror) return setMirror(null);
    if (scene.current) setMirror(run ? run.setup.start : scene.current.mirrorBeside(reference));
  }

  function inspectCopy() {
    if (selected) setCopy(selected);
    else {
      setCopying(true);
      setMessage(tr("Now choose the tooth to copy.", "اختر الآن السن المراد نسخه."));
    }
  }

  function resetAll() {
    setCopy(null);
    setCopying(false);
    setCopyDrag("move");
    setMirror(null);
    setExplorer(false);
    setSoft({ gums: true, palate: true, tongue: true });
    setMessage("");
    fullMouth();
  }

  function fullMouth() {
    setSelected(null);
    setSurface(null);
    setArches("both");
    scene.current?.preset("front");
  }

  function start(fdi: PracticeTooth) {
    const view = scene.current;
    if (!view) return;
    const place = run ? run.place + 1 : 0;
    const setup = view.practice(fdi, place);
    setRun({ fdi, place, setup, startedAt: Date.now(), tries: 0, doneMs: null });
    setSelected(fdi);
    setSurface(null);
    setArches(toothByFdi(fdi).arch);
    // As with a retracted tongue and a wide-open mouth.
    setSoft({ gums: true, palate: false, tongue: false });
    setExplorer(false);
    setMirror(null);
    setMessage("");
    view.look(setup.eye, setup.target);
  }

  /** Counts a try; returns the run, or null when there is nothing to try. */
  function tried() {
    if (!run || run.doneMs !== null) return null;
    if (run.tries === 0) onAttempt(run.fdi);
    const next = { ...run, tries: run.tries + 1 };
    setRun(next);
    return next;
  }

  function finish(current: Run) {
    const ms = Date.now() - current.startedAt;
    setRun({ ...current, doneMs: ms });
    onComplete(current.fdi, ms);
    setMessage(
      tr(
        "Correct. You found the simulated mark with an indirect view.",
        "صحيح. وجدت العلامة المحاكاة برؤية غير مباشرة.",
      ),
    );
  }

  function judge(current: Run, sight: Sight) {
    if (!surface)
      return setMessage(
        tr("First choose the surface you are examining.", "اختر أولًا السطح الذي تفحصه."),
      );
    if (surface !== current.setup.finding.surface)
      return setMessage(
        tr(
          "No mark is recorded on that surface. Examine another surface.",
          "لا توجد علامة على ذلك السطح. افحص سطحًا آخر.",
        ),
      );
    if (!mirror) return setMessage(tr("Pick up the mouth mirror first.", "التقط مرآة الفم أولًا."));
    if (sight !== "seen") return setMessage(say(SIGHT[sight]));
    finish(current);
  }

  function report() {
    const current = tried();
    if (!current || !scene.current) return;
    judge(current, mirror ? scene.current.sight(mirror, current.setup.finding) : "outside-mirror");
  }

  function onPick(pick: MouthPick) {
    if (practising) {
      const current = tried();
      if (!current) return;
      if (pick.fdi !== current.fdi)
        return setMessage(
          tr(
            `That is tooth ${pick.fdi}, not ${current.fdi}.`,
            `هذا السن ${pick.fdi} وليس ${current.fdi}.`,
          ),
        );
      if (!pick.onFinding)
        return setMessage(
          tr("That spot looks healthy. No mark there.", "هذا الموضع يبدو سليمًا. لا علامة هنا."),
        );
      if (!pick.viaMirror)
        return setMessage(
          tr(
            "You touched it directly. The exercise asks for an indirect view: use the mirror.",
            "لمسته مباشرة. التمرين يطلب رؤية غير مباشرة: استخدم المرآة.",
          ),
        );
      judge(current, "seen");
      return;
    }
    setSelected(pick.fdi);
    setSurface(pick.surface);
    if (copying) {
      setCopying(false);
      setCopy(pick.fdi);
    }
    const found = toothByFdi(pick.fdi);
    const [en, ar] = surfaceName(found, pick.surface);
    const through = pick.viaMirror ? tr(" through the mirror", " عبر المرآة") : "";
    setMessage(
      explorer
        ? tr(
            `Explorer tip on ${pick.fdi}, ${en} surface${through}.`,
            `طرف المسبار على ${pick.fdi}، السطح ${ar}${through}.`,
          )
        : tr(
            `Selected ${pick.fdi}, ${en} surface${through}.`,
            `تم تحديد ${pick.fdi}، السطح ${ar}${through}.`,
          ),
    );
  }

  // The scene calls these; a ref keeps them current without rebuilding the 3D view.
  const handlers = useRef({ onPick, setMirror, onCopy: challenge.onCopy });
  handlers.current = { onPick, setMirror, onCopy: challenge.onCopy };

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    import("@/lib/mouth/scene")
      .then(({ createMouthScene }) => {
        if (cancelled || !box.current) return;
        scene.current = createMouthScene(box.current, {
          onPick: (pick) => handlers.current.onPick(pick),
          onMirrorMove: (position) =>
            handlers.current.setMirror((pose) => pose && { ...pose, position }),
          onContextLost: () => setStatus("failed"),
          onMirrorTurn: (radians) =>
            handlers.current.setMirror((pose) => pose && { ...pose, yaw: pose.yaw + radians }),
          onCopy: (event) => handlers.current.onCopy(event),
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
  }, [reload]);

  useEffect(() => {
    scene.current?.setCaption(tr("Mirror close-up", "تكبير المرآة"));
    scene.current?.update({
      // During the exercise nothing is tinted, so that the mark is judged on the plain tooth.
      selected: practising ? null : selected,
      surface: practising ? null : surface,
      arches,
      soft,
      mirror,
      explorer,
      finding: practising && run ? run.setup.finding : null,
    });
  }, [status, selected, surface, arches, soft, mirror, explorer, run, practising, tr]);

  useEffect(() => {
    scene.current?.inspect(practising ? null : copy);
    scene.current?.setCopyDrag(copyDrag);
  }, [status, copy, copyDrag, practising]);

  const hand: HandTarget = {
    aim: (at) => scene.current?.hand.aim(at) ?? null,
    grab: (at) => scene.current?.hand.grab(at),
    move: (at, twist) => scene.current?.hand.move(at, twist),
    release: () => scene.current?.hand.release(),
    cancel: () => scene.current?.hand.cancel(),
  };

  function onKey(event: KeyboardEvent) {
    const view = scene.current;
    if (!view) return;
    if (event.key === "ArrowLeft") view.rotate(-0.15, 0);
    else if (event.key === "ArrowRight") view.rotate(0.15, 0);
    else if (event.key === "ArrowUp") view.rotate(0, -0.12);
    else if (event.key === "ArrowDown") view.rotate(0, 0.12);
    else if (event.key === "+" || event.key === "=") view.zoom(0.85);
    else if (event.key === "-") view.zoom(1.18);
    else if (event.key === "0") {
      if (run) view.look(run.setup.eye, run.setup.target);
      else view.preset("front");
    } else return;
    event.preventDefault();
  }

  const degrees = (radians: number) => Math.round((radians * 180) / Math.PI);
  const turn = (change: Partial<MirrorPose>) => setMirror((pose) => pose && { ...pose, ...change });
  const presets: [MouthPreset, string][] = [
    ["front", tr("Front", "أمامي")],
    ["right", tr("Patient's right", "يمين المريض")],
    ["left", tr("Patient's left", "يسار المريض")],
    ["upper", tr("Upper teeth", "الأسنان العلوية")],
    ["lower", tr("Lower teeth", "الأسنان السفلية")],
  ];
  const nudges: [Nudge, string][] = [
    ["mesial", tr("Move forward", "حرّك للأمام")],
    ["distal", tr("Move back", "حرّك للخلف")],
    ["facial", tr("Toward cheek", "نحو الخد")],
    ["lingual", tr("Toward tongue", "نحو اللسان")],
    ["up", tr("Move up", "حرّك للأعلى")],
    ["down", tr("Move down", "حرّك للأسفل")],
  ];
  const small = "outlined-button !mt-0";
  const turnMirror = (by: number) => turn({ yaw: (mirror?.yaw ?? 0) + by });
  const mirrorTools: HudItem[] = [
    {
      id: "mirror",
      label: tr("Mirror", "المرآة"),
      active: mirror !== null,
      run: () => toggle("mirror"),
    },
    ...(mirror
      ? [
          { id: "turn-a", label: "⟲", run: () => turnMirror(-0.1) },
          { id: "turn-b", label: "⟳", run: () => turnMirror(0.1) },
        ]
      : []),
  ];
  const hud: HudItem[] = practising
    ? [
        ...PRACTICE_TEETH.map((fdi) => ({
          id: `tooth-${fdi}`,
          label: tr(`Tooth ${fdi}`, `السن ${fdi}`),
          active: run?.fdi === fdi,
          run: () => start(fdi),
        })),
        {
          id: "surface",
          label:
            run && surface
              ? say(surfaceName(toothByFdi(run.fdi), surface))
              : tr("Surface", "السطح"),
          disabled: !run || run.doneMs !== null,
          run: () =>
            setSurface(SURFACES[(surface ? SURFACES.indexOf(surface) + 1 : 0) % SURFACES.length]!),
        },
        ...mirrorTools,
        {
          id: "report",
          label: tr("I see it", "أراها"),
          disabled: !run || run.doneMs !== null,
          run: report,
        },
      ]
    : [
        ...mirrorTools,
        {
          id: "explorer",
          label: tr("Explorer", "المسبار"),
          active: explorer,
          run: () => toggle("explorer"),
        },
        {
          id: "copy",
          label: tr("Inspect a copy", "افحص نسخة"),
          active: copying || copy !== null,
          run: inspectCopy,
        },
        ...(copy !== null
          ? [
              {
                id: "drag",
                label: copyDrag === "move" ? tr("Move", "نقل") : tr("Rotate", "تدوير"),
                run: () => setCopyDrag(copyDrag === "move" ? "rotate" : "move"),
              },
            ]
          : []),
        { id: "reset", label: tr("Reset", "إعادة ضبط"), run: resetAll },
      ];
  const turns: [string, string, number, number, number][] = [
    ["←", tr("Turn copy left", "أدر النسخة يسارًا"), 0, -0.3, 0],
    ["→", tr("Turn copy right", "أدر النسخة يمينًا"), 0, 0.3, 0],
    ["↑", tr("Tip copy up", "أمل النسخة للأعلى"), -0.3, 0, 0],
    ["↓", tr("Tip copy down", "أمل النسخة للأسفل"), 0.3, 0, 0],
    ["⟳", tr("Roll copy", "لفّ النسخة"), 0, 0, -0.3],
  ];

  return (
    <div className="grid gap-5">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="card min-w-0">
          {status === "loading" && (
            <p role="status" className="muted">
              {tr("Loading the 3D mouth…", "جارٍ تحميل الفم ثلاثي الأبعاد…")}
            </p>
          )}
          {status === "failed" && (
            <div role="alert" className="error-message">
              <p>
                {tr(
                  "The 3D mouth could not start. Your browser or device may have 3D graphics (WebGL) turned off. The tooth chart and search still work; the mirror exercise needs 3D.",
                  "تعذّر تشغيل الفم ثلاثي الأبعاد. قد تكون رسوميات ثلاثية الأبعاد (WebGL) معطّلة في المتصفح أو الجهاز. ما زال مخطط الأسنان والبحث يعملان؛ وتمرين المرآة يحتاج العرض ثلاثي الأبعاد.",
                )}
              </p>
              <button
                type="button"
                className="outlined-button"
                onClick={() => setReload((n) => n + 1)}
              >
                {tr("Try again", "حاول مجددًا")}
              </button>
            </div>
          )}
          <HandStage
            target={hand}
            hud={hud}
            hidden={status === "failed"}
            disabled={inHeadset || status === "failed"}
            onLost={challenge.onLost}
          >
            <div
              ref={box}
              tabIndex={0}
              role="application"
              aria-label={tr("3D mouth model", "نموذج الفم ثلاثي الأبعاد")}
              aria-describedby="mouth-help"
              onKeyDown={onKey}
              dir="ltr"
              className="relative h-[22rem] w-full overflow-hidden rounded-lg bg-muted focus-visible:outline-2 focus-visible:outline-primary sm:h-[30rem]"
              hidden={status === "failed"}
            />
          </HandStage>
          {copy !== null && (
            <div
              role="group"
              aria-label={tr("Inspection copy", "نسخة الفحص")}
              className="mt-3 grid gap-2 rounded-lg border-2 border-primary p-3"
            >
              <p className="text-sm font-semibold">
                {tr(
                  `Inspection copy of ${copy}. The original stays in its arch; this is not an extraction.`,
                  `نسخة فحص من السن ${copy}. السن الأصلي باقٍ في قوسه؛ وهذا ليس خلعًا.`,
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                {(["move", "rotate"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={copyDrag === mode}
                    className={copyDrag === mode ? "primary-button !mt-0" : small}
                    onClick={() => setCopyDrag(mode)}
                  >
                    {mode === "move"
                      ? tr("Drag moves it", "السحب ينقلها")
                      : tr("Drag rotates it", "السحب يدوّرها")}
                  </button>
                ))}
                {turns.map(([icon, label, x, y, z]) => (
                  <button
                    key={icon}
                    type="button"
                    className={small}
                    aria-label={label}
                    onClick={() => scene.current?.turnCopy(x, y, z)}
                  >
                    {icon}
                  </button>
                ))}
                <button type="button" className={small} onClick={() => setCopy(null)}>
                  {tr("Remove copy", "أزل النسخة")}
                </button>
              </div>
            </div>
          )}
          <div className="mt-3 grid gap-2" hidden={status !== "ready"}>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={small} onClick={() => scene.current?.zoom(0.85)}>
                <ZoomIn size={15} /> {tr("Zoom in", "تكبير")}
              </button>
              <button type="button" className={small} onClick={() => scene.current?.zoom(1.18)}>
                <ZoomOut size={15} /> {tr("Zoom out", "تصغير")}
              </button>
              {!practising && (
                <button type="button" className={small} onClick={inspectCopy}>
                  {tr("Inspect a copy", "افحص نسخة")}
                </button>
              )}
              {run && practising ? (
                <button
                  type="button"
                  className={small}
                  onClick={() => scene.current?.look(run.setup.eye, run.setup.target)}
                >
                  {tr("Return to the chair view", "العودة إلى منظور الطبيب")}
                </button>
              ) : (
                <button type="button" className={small} onClick={fullMouth}>
                  {tr("Return to full mouth", "العودة إلى الفم كاملًا")}
                </button>
              )}
            </div>
            {!practising && (
              <>
                <div
                  role="group"
                  aria-label={tr("Camera views", "زوايا العرض")}
                  className="flex flex-wrap gap-2"
                >
                  {presets.map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={small}
                      onClick={() => {
                        setArches(id === "upper" || id === "lower" ? id : "both");
                        scene.current?.preset(id);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-4 text-sm">
                  {(
                    [
                      ["gums", tr("Gums (hide to see roots)", "اللثة (أخفها لرؤية الجذور)")],
                      ["palate", tr("Palate", "الحنك")],
                      ["tongue", tr("Tongue", "اللسان")],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={soft[key]}
                        onChange={(e) => setSoft({ ...soft, [key]: e.target.checked })}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </>
            )}
          </div>
          {!practising && (
            <Headset
              scene={() => scene.current}
              ready={status === "ready"}
              onSession={setInHeadset}
            />
          )}
          <p role="status" className="mt-3 text-sm font-medium" data-testid="mouth-message">
            {message}
          </p>
          <p id="mouth-help" className="muted mt-2 text-xs">
            {tr(
              "Mouse or touch: drag to rotate, wheel or pinch to zoom, tap a tooth surface to select it. Drag the mirror by its rim or handle; tap inside the mirror or its close-up to touch what you see there. Keyboard: select the model, arrows rotate, + and − zoom, 0 resets; use the chart and mirror buttons for everything else.",
              "الفأرة أو اللمس: اسحب للتدوير، استخدم العجلة أو القرص للتكبير، واضغط سطح سن لتحديده. اسحب المرآة من إطارها أو مقبضها؛ واضغط داخلها أو في تكبيرها للمس ما تراه. لوحة المفاتيح: حدّد النموذج ثم الأسهم للتدوير و+ و− للتكبير و0 لإعادة الضبط؛ واستخدم المخطط وأزرار المرآة لبقية الأمور.",
            )}
          </p>
        </section>

        <div className="grid min-w-0 content-start gap-5">
          {practising && (
            <section className="card" aria-label={tr("Mirror exercise", "تمرين المرآة")}>
              <h2 className="card-title">{tr("Mirror examination", "الفحص بالمرآة")}</h2>
              <p className="mt-2 text-sm">
                {tr(
                  "A simulated dark mark is hidden on one surface of the tooth. 1. Choose the tooth. 2. Choose the surface you will examine. 3. Pick up the mirror and get an indirect view. 4. Tap the mark in the mirror, or report it.",
                  "علامة داكنة محاكاة مخفية على أحد أسطح السن. 1. اختر السن. 2. اختر السطح الذي ستفحصه. 3. التقط المرآة واحصل على رؤية غير مباشرة. 4. اضغط العلامة داخل المرآة أو أبلغ عنها.",
                )}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {PRACTICE_TEETH.map((fdi) => (
                  <button
                    key={fdi}
                    type="button"
                    className={run?.fdi === fdi ? "primary-button !mt-0" : small}
                    aria-pressed={run?.fdi === fdi}
                    disabled={status !== "ready"}
                    onClick={() => start(fdi)}
                  >
                    {tr(`Tooth ${fdi}`, `السن ${fdi}`)} · {say(toothByFdi(fdi).name)}
                  </button>
                ))}
              </div>
              {run && (
                <>
                  <fieldset className="mt-3 grid gap-1" disabled={run.doneMs !== null}>
                    <legend className="text-sm font-semibold">
                      {tr("Surface you are examining", "السطح الذي تفحصه")}
                    </legend>
                    {SURFACES.map((id) => (
                      <label key={id} className="flex items-center gap-2 text-sm">
                        <input
                          type="radio"
                          name="examined-surface"
                          checked={surface === id}
                          onChange={() => setSurface(id)}
                        />
                        {say(surfaceName(toothByFdi(run.fdi), id))}
                      </label>
                    ))}
                  </fieldset>
                  {run.doneMs === null ? (
                    <button type="button" className="primary-button" onClick={report}>
                      {tr("I see the mark in the mirror", "أرى العلامة في المرآة")}
                    </button>
                  ) : (
                    <>
                      <p className="mt-3 text-sm font-semibold">
                        {tr(
                          `Completed in ${Math.round(run.doneMs / 1000)} s with ${run.tries} check(s).`,
                          `اكتمل في ${Math.round(run.doneMs / 1000)} ث بعد ${run.tries} تحقّق.`,
                        )}
                      </p>
                      <button
                        type="button"
                        className="outlined-button"
                        onClick={() => start(run.fdi)}
                      >
                        {tr("Try again with the mark moved", "أعد المحاولة بعلامة في موضع آخر")}
                      </button>
                    </>
                  )}
                </>
              )}
            </section>
          )}

          {!practising && (
            <section className="card" aria-label={tr("Find a tooth", "ابحث عن سن")}>
              <div className="field">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && results[0]) select(results[0].fdi);
                  }}
                  aria-label={tr("Search by FDI number or name", "ابحث برقم FDI أو الاسم")}
                  placeholder={tr("Search: 46 or canine", "ابحث: 46 أو الناب")}
                />
              </div>
              {query && (
                <ul className="mt-2 grid max-h-40 gap-1 overflow-y-auto" aria-live="polite">
                  {results.map((found) => (
                    <li key={found.fdi}>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => select(found.fdi)}
                      >
                        {found.fdi} · {say(found.name)}
                      </button>
                    </li>
                  ))}
                  {!results.length && (
                    <li className="muted text-sm">
                      {tr("No tooth matches.", "لا يوجد سن مطابق.")}
                    </li>
                  )}
                </ul>
              )}
              <div className="mt-3 border-t border-border pt-3" aria-live="polite">
                {tooth ? (
                  <>
                    <h2 className="card-title">
                      {tooth.fdi} · {say(tooth.name)}
                    </h2>
                    <p className="muted text-sm">
                      {tr(
                        `${tooth.arch === "upper" ? "Upper" : "Lower"} arch, quadrant ${tooth.quadrant} (${QUADRANTS[tooth.quadrant][0].toLowerCase()})`,
                        `القوس ${tooth.arch === "upper" ? "العلوي" : "السفلي"}، الربع ${tooth.quadrant} (${QUADRANTS[tooth.quadrant][1]})`,
                      )}
                    </p>
                    <div
                      role="group"
                      aria-label={tr("Surfaces", "الأسطح")}
                      className="mt-2 flex flex-wrap gap-2"
                    >
                      {SURFACES.map((id) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={surface === id}
                          className={surface === id ? "primary-button !mt-0" : small}
                          onClick={() => setSurface(surface === id ? null : id)}
                        >
                          {say(surfaceName(tooth, id))}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="outlined-button"
                      onClick={() => select(tooth.fdi)}
                    >
                      {tr("Focus on this tooth", "ركّز على هذا السن")}
                    </button>
                  </>
                ) : (
                  <p className="muted text-sm">
                    {tr("Select a tooth on the model or chart.", "اختر سنًا من النموذج أو المخطط.")}
                  </p>
                )}
              </div>
            </section>
          )}

          {!practising && <Challenge challenge={challenge} />}

          <InstrumentTray
            held={{ mirror: mirror !== null, explorer }}
            onToggle={toggle}
            onCaries={onCaries}
          />

          {mirror && (
            <section
              className="card"
              aria-label={tr("Mirror position and angle", "موضع المرآة وزاويتها")}
            >
              <h2 className="card-title">
                {tr("Mirror position and angle", "موضع المرآة وزاويتها")}
              </h2>
              <label className="mt-2 block text-sm">
                {tr("Turn", "الدوران")} <span dir="ltr">{degrees(mirror.yaw)}°</span>
                <input
                  type="range"
                  dir="ltr"
                  className="block w-full"
                  min={-180}
                  max={180}
                  step={3}
                  value={degrees(mirror.yaw)}
                  onChange={(e) => turn({ yaw: (Number(e.target.value) * Math.PI) / 180 })}
                />
              </label>
              <label className="mt-2 block text-sm">
                {tr("Tilt", "الميل")} <span dir="ltr">{degrees(mirror.pitch)}°</span>
                <input
                  type="range"
                  dir="ltr"
                  className="block w-full"
                  min={-90}
                  max={90}
                  step={3}
                  value={degrees(mirror.pitch)}
                  onChange={(e) => turn({ pitch: (Number(e.target.value) * Math.PI) / 180 })}
                />
              </label>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {nudges.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={small}
                    onClick={() =>
                      setMirror((pose) => pose && scene.current!.nudged(pose, reference, id))
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {!practising && (
        <section className="card">
          <h2 className="card-title mb-2">{tr("Tooth chart (FDI)", "مخطط الأسنان (FDI)")}</h2>
          <ToothChart selected={selected} onSelect={select} />
        </section>
      )}

      <p className="muted text-xs">
        {tr(
          "Simplified, computer-made teeth and soft tissues with approximate shapes and sizes; not a scan and not clinically validated. No force feedback. The mirror is a true flat reflection of this model. Caries removal is available only in the separate molar exercise. Awaiting review by a qualified dental educator.",
          "أسنان وأنسجة رخوة مبسّطة مولّدة بالحاسوب بأشكال وأحجام تقريبية؛ ليست مسحًا ولم تُعتمد سريريًا. لا توجد استجابة لمسية. المرآة انعكاس مستوٍ حقيقي لهذا النموذج. إزالة التسوس متاحة فقط في تمرين الضرس المنفصل. بانتظار مراجعة مدرّس أسنان مؤهل.",
        )}
      </p>
    </div>
  );
}
