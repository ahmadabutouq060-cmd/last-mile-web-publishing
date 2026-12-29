import { useEffect, useRef, useState, type ReactNode } from "react";
import { Camera, CameraOff } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { createGestures, type GestureEvent, type Landmark } from "@/lib/hand/gestures";
import type { CameraProblem } from "@/lib/hand/tracker";
import type { HandTarget, Point } from "@/lib/interaction/input";
import type { Both } from "@/lib/vr/content";

export type HudItem = {
  id: string;
  label: string;
  active?: boolean;
  disabled?: boolean;
  run: () => void;
};

/** "loading" is the step in progress; "model" is the problem of it having failed. */
type Status = "off" | "starting" | "loading" | "on" | CameraProblem;

const PROBLEMS: Record<CameraProblem, Both> = {
  insecure: [
    "The camera needs a secure (https) page. Mouse and touch still work.",
    "تحتاج الكاميرا إلى صفحة آمنة (https). الفأرة واللمس يعملان.",
  ],
  unsupported: [
    "This browser cannot use a camera here. Mouse and touch still work.",
    "لا يستطيع هذا المتصفح استخدام الكاميرا هنا. الفأرة واللمس يعملان.",
  ],
  denied: [
    "Camera permission was refused. Allow it in the browser's site settings, or keep using mouse and touch.",
    "رُفض إذن الكاميرا. اسمح به من إعدادات الموقع في المتصفح، أو تابع بالفأرة واللمس.",
  ],
  "no-camera": [
    "No camera was found. Mouse and touch still work.",
    "لم يُعثر على كاميرا. الفأرة واللمس يعملان.",
  ],
  busy: [
    "The camera is in use by something else. Close it and try again.",
    "الكاميرا مستخدمة في تطبيق آخر. أغلقه ثم حاول مجددًا.",
  ],
  model: [
    "Hand tracking could not load on this device. Mouse and touch still work.",
    "تعذّر تحميل تتبّع اليد على هذا الجهاز. الفأرة واللمس يعملان.",
  ],
  ended: ["The camera stopped. You can start it again.", "توقفت الكاميرا. يمكنك تشغيلها مجددًا."],
  failed: [
    "The camera could not start. Mouse and touch still work.",
    "تعذّر تشغيل الكاميرا. الفأرة واللمس يعملان.",
  ],
};

/** The bones between the 21 landmarks. */
const BONES = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [5, 9, 10, 11, 12],
  [9, 13, 14, 15, 16],
  [13, 17, 18, 19, 20],
  [0, 17],
];

function drawHand(canvas: HTMLCanvasElement, hand: Landmark[] | null, pinched: boolean) {
  const pen = canvas.getContext("2d");
  if (!pen) return;
  const { width, height } = canvas;
  pen.clearRect(0, 0, width, height);
  if (!hand) return;
  pen.strokeStyle = pinched ? "#f59e0b" : "#2dd4bf";
  pen.fillStyle = "#ffffff";
  pen.lineWidth = 2;
  for (const chain of BONES) {
    pen.beginPath();
    chain.forEach((i, n) => pen[n ? "lineTo" : "moveTo"](hand[i]!.x * width, hand[i]!.y * height));
    pen.stroke();
  }
  for (const point of hand) pen.fillRect(point.x * width - 2, point.y * height - 2, 4, 4);
}

/**
 * Wraps a 3D view with the optional camera-hand input: the start button, the live picture with the
 * tracked hand, a cursor, and a tool bar inside the view that a hand can use. Leaving the activity
 * unmounts this, which turns the camera off. Positions are written straight to the page, not to
 * React state, so tracking does not re-render the screen.
 */
export function HandStage({
  target,
  hud,
  hidden,
  disabled,
  offered = true,
  onLost,
  children,
}: {
  target: HandTarget;
  hud: HudItem[];
  hidden?: boolean;
  /** Camera off and not startable, for instance while a headset session runs. */
  disabled?: boolean;
  /** False where the view is shown without camera control. */
  offered?: boolean;
  onLost?: () => void;
  children: ReactNode;
}) {
  const { tr } = useI18n();
  const [status, setStatus] = useState<Status>("off");
  const [wanted, setWanted] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const skeleton = useRef<HTMLCanvasElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLSpanElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const latest = useRef({ target, hud, onLost });
  latest.current = { target, hud, onLost };
  const on = status === "on";

  useEffect(() => {
    if (disabled) setWanted(false);
  }, [disabled]);

  useEffect(() => {
    if (!wanted) return;
    const abort = new AbortController();
    const gestures = createGestures();
    let holding = false;
    /** This pinch pressed a tool button, so the scene is not to hear about it. */
    let onTool = false;
    let seen = 0;

    const itemAt = (at: Point) => {
      const box = view.current!.getBoundingClientRect();
      const x = box.left + at.x * box.width;
      const y = box.top + at.y * box.height;
      let found: HudItem | null = null;
      for (const item of latest.current.hud) {
        const rect = buttons.current.get(item.id)?.getBoundingClientRect();
        const over =
          !!rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
        buttons.current.get(item.id)?.toggleAttribute("data-hover", over);
        if (over) found = item;
      }
      return found;
    };
    const show = (at: Point, pinched: boolean) => {
      const mark = cursor.current;
      if (!mark) return;
      mark.hidden = false;
      mark.style.left = `${at.x * 100}%`;
      mark.style.top = `${at.y * 100}%`;
      mark.dataset["pinched"] = String(pinched);
    };
    const handle = (event: GestureEvent) => {
      const { target: scene } = latest.current;
      if (event.type === "lost") {
        holding = onTool = false;
        scene.cancel();
        latest.current.onLost?.();
        if (cursor.current) cursor.current.hidden = true;
        return;
      }
      if (event.type === "aim") {
        show(event.at, false);
        const item = itemAt(event.at);
        const under = item ? item.label : scene.aim(event.at);
        if (name.current) name.current.textContent = under ?? "";
      } else if (event.type === "grab") {
        holding = true;
        show(event.at, true);
        const item = itemAt(event.at);
        onTool = item !== null;
        if (item) {
          if (!item.disabled) item.run();
        } else scene.grab(event.at);
      } else if (event.type === "move") {
        show(event.at, true);
        if (!onTool) scene.move(event.at, event.twist);
      } else {
        show(event.at, false);
        if (!onTool) scene.release();
        holding = onTool = false;
      }
    };
    const drop = () => gestures.reset().forEach(handle);
    // If frames stop arriving for any reason, nothing stays held and nothing keeps cutting.
    const watchdog = window.setInterval(() => {
      if (holding && performance.now() - seen > 600) drop();
    }, 200);
    document.addEventListener("visibilitychange", drop);

    function fail(problem: CameraProblem) {
      // A run that was already stopped has nothing to report.
      if (abort.signal.aborted) return;
      drop();
      abort.abort();
      setStatus(problem);
      setWanted(false);
    }
    setStatus("starting");
    import("@/lib/hand/tracker")
      .then(({ startHandCamera }) =>
        startHandCamera(
          video.current!,
          (hand, time, aspect) => {
            seen = performance.now();
            gestures.frame(hand, time, aspect).forEach(handle);
            if (skeleton.current) drawHand(skeleton.current, hand, holding);
          },
          fail,
          abort.signal,
          (stage) => !abort.signal.aborted && setStatus(stage === "loading" ? "loading" : "on"),
        ),
      )
      .catch((error: unknown) => {
        if (!abort.signal.aborted) fail((error as { problem?: CameraProblem }).problem ?? "failed");
      });

    const mark = cursor.current;
    const picture = skeleton.current;
    return () => {
      drop();
      abort.abort();
      window.clearInterval(watchdog);
      document.removeEventListener("visibilitychange", drop);
      latest.current.target.cancel();
      if (mark) mark.hidden = true;
      if (picture) drawHand(picture, null, false);
      setStatus((now) => (now === "on" || now === "starting" || now === "loading" ? "off" : now));
    };
  }, [wanted]);

  const problem = status in PROBLEMS ? PROBLEMS[status as CameraProblem] : null;

  return (
    <div className="grid gap-2" hidden={hidden}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="grid min-w-52 flex-1 gap-2">
          <div
            role="group"
            aria-label={tr("Input mode", "طريقة التحكم")}
            hidden={!offered}
            className="flex flex-wrap items-center gap-2"
          >
            <span className="status-badge neutral">
              {tr("Mouse, touch and keys: always on", "الفأرة واللمس والمفاتيح: تعمل دائمًا")}
            </span>
            <button
              type="button"
              className={wanted ? "primary-button !mt-0" : "outlined-button !mt-0"}
              aria-pressed={wanted}
              disabled={disabled}
              onClick={() => setWanted((now) => !now)}
            >
              {wanted ? <CameraOff size={15} /> : <Camera size={15} />}{" "}
              {wanted
                ? tr("Stop camera", "أوقف الكاميرا")
                : tr("Start camera (hand control)", "شغّل الكاميرا (تحكم باليد)")}
            </button>
          </div>
          <p role="status" className="muted text-xs" hidden={!offered}>
            {status === "starting" && tr("Waiting for the camera…", "بانتظار الكاميرا…")}
            {status === "loading" && tr("Loading hand tracking…", "جارٍ تحميل تتبّع اليد…")}
            {on &&
              tr(
                "Point with your index finger. Pinch thumb and index to press or hold; open your hand to let go. Movement is approximate and on the screen plane only.",
                "أشِر بإصبع السبابة. اضمم الإبهام والسبابة للضغط أو الإمساك، وافتح يدك للإفلات. الحركة تقريبية وعلى مستوى الشاشة فقط.",
              )}
            {status === "off" &&
              tr(
                "The camera picture stays on this device: nothing is recorded or sent.",
                "تبقى صورة الكاميرا على هذا الجهاز: لا تُسجَّل ولا تُرسَل.",
              )}
          </p>
          {problem && (
            <p role="alert" className="error-message">
              {tr(problem[0], problem[1])}
            </p>
          )}
        </div>
        {/* Both are flipped, so the picture behaves like a mirror, as the cursor does. */}
        <div
          className="relative w-40 max-w-full shrink-0 overflow-hidden rounded-lg"
          hidden={!wanted}
        >
          <video
            ref={video}
            muted
            playsInline
            aria-label={tr("Your camera", "الكاميرا")}
            className="block w-full -scale-x-100 bg-black"
          />
          <canvas
            ref={skeleton}
            width={320}
            height={240}
            aria-hidden="true"
            className="absolute inset-0 h-full w-full -scale-x-100"
          />
        </div>
      </div>
      <div ref={view} className="relative">
        {children}
        {on && (
          <>
            <div
              role="toolbar"
              aria-label={tr("Hand tools", "أدوات اليد")}
              className="absolute inset-x-0 top-0 flex flex-wrap justify-center gap-1.5 p-1.5"
            >
              {hud.map((item) => (
                <button
                  key={item.id}
                  ref={(element) => {
                    if (element) buttons.current.set(item.id, element);
                    else buttons.current.delete(item.id);
                  }}
                  type="button"
                  aria-pressed={item.active}
                  disabled={item.disabled}
                  onClick={item.run}
                  className={`min-h-11 rounded-lg border-2 px-3 text-sm font-semibold shadow-sm disabled:opacity-50 data-[hover]:ring-4 data-[hover]:ring-amber-400 ${
                    item.active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-primary bg-card text-foreground"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </>
        )}
        <div
          ref={cursor}
          hidden
          aria-hidden="true"
          className="pointer-events-none absolute z-10 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-primary bg-card/40 data-[pinched=true]:size-4 data-[pinched=true]:border-amber-500 data-[pinched=true]:bg-amber-400"
        >
          <span
            ref={name}
            className="absolute start-7 top-0 whitespace-nowrap rounded bg-card px-1 text-xs font-semibold text-foreground empty:hidden"
          />
        </div>
      </div>
    </div>
  );
}
