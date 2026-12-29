import { useEffect, useState } from "react";
import { Glasses } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { toothByFdi } from "@/lib/mouth/teeth";
import type { MouthScene } from "@/lib/mouth/scene";

/** Offers a headset session only where the browser says it can really run one. */
export function Headset({
  scene,
  ready,
  onSession,
}: {
  scene: () => MouthScene | null;
  ready: boolean;
  onSession: (running: boolean) => void;
}) {
  const { tr } = useI18n();
  const [supported, setSupported] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const found = (value: boolean) => !cancelled && setSupported(value);
    const xr = typeof navigator === "undefined" ? undefined : navigator.xr;
    if (!xr) found(false);
    else xr.isSessionSupported("immersive-vr").then(found, () => found(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const show = (value: boolean) => {
    setRunning(value);
    onSession(value);
  };

  async function enter() {
    setFailed(false);
    try {
      const session = await navigator.xr!.requestSession("immersive-vr", {
        requiredFeatures: ["local-floor"],
        optionalFeatures: ["hand-tracking"],
      });
      const view = scene();
      if (!view) return void session.end();
      show(true);
      await view.enterXr(
        session,
        {
          copy: tr("Inspection copy", "نسخة للفحص"),
          remove: tr("Remove copy", "أزل النسخة"),
          exit: tr("Exit VR", "الخروج"),
          hint: tr("Point at a tooth and press", "أشِر إلى سن ثم اضغط"),
        },
        (fdi) => `${fdi} · ${tr(...toothByFdi(fdi).name)}`,
        () => show(false),
      );
    } catch {
      show(false);
      setFailed(true);
    }
  }

  return (
    <div className="mt-3 grid gap-1 border-t border-border pt-3">
      {supported ? (
        <button
          type="button"
          className="outlined-button !mt-0 justify-self-start"
          disabled={!ready || running}
          onClick={enter}
        >
          <Glasses size={15} />{" "}
          {running
            ? tr("In the headset…", "داخل النظارة…")
            : tr("Enter VR headset", "ادخل بالنظارة")}
        </button>
      ) : (
        supported === false && (
          <p className="muted text-xs">
            {tr(
              "No VR headset is available to this browser. Mouse, touch and camera modes work without one.",
              "لا تتوفر نظارة واقع افتراضي لهذا المتصفح. تعمل الفأرة واللمس والكاميرا من دونها.",
            )}
          </p>
        )
      )}
      {supported && (
        <p className="muted text-xs">
          {tr(
            "In the headset: select teeth and hold an inspection copy, shown enlarged. The mirror, explorer and exercises stay on the screen. No force feedback.",
            "داخل النظارة: اختر الأسنان وأمسك نسخة للفحص بحجم مكبّر. المرآة والمسبار والتمارين تبقى على الشاشة. لا توجد استجابة لمسية.",
          )}
        </p>
      )}
      {failed && (
        <p role="alert" className="error-message">
          {tr("The headset session could not start.", "تعذّر بدء جلسة النظارة.")}
        </p>
      )}
    </div>
  );
}
