import { useState } from "react";
import type { Lang } from "@/lib/clinical";
import { useI18n } from "@/lib/i18n";

const upper = [
  "18",
  "17",
  "16",
  "15",
  "14",
  "13",
  "12",
  "11",
  "21",
  "22",
  "23",
  "24",
  "25",
  "26",
  "27",
  "28",
];
const lower = [
  "48",
  "47",
  "46",
  "45",
  "44",
  "43",
  "42",
  "41",
  "31",
  "32",
  "33",
  "34",
  "35",
  "36",
  "37",
  "38",
];
const ids = new Set([...upper, ...lower]);
const toothKind = (fdi: string) => {
  const n = Number(fdi.charAt(1));
  return n >= 6 ? "molar" : n >= 4 ? "premolar" : n === 3 ? "canine" : "incisor";
};
const EN: Record<string, string> = {
  molar: "molar",
  premolar: "premolar",
  canine: "canine",
  incisor: "incisor",
};
const AR: Record<string, string> = {
  molar: "ضرس",
  premolar: "ضاحك",
  canine: "ناب",
  incisor: "قاطع",
};
export function toothName(fdi: string, lang: Lang) {
  if (!ids.has(fdi)) return lang === "ar" ? "سن غير معروف" : "Unknown tooth";
  const quadrant = fdi.charAt(0);
  const side = ["1", "4"].includes(quadrant)
    ? lang === "ar"
      ? "يمين المريض"
      : "patient right"
    : lang === "ar"
      ? "يسار المريض"
      : "patient left";
  const kind = toothKind(fdi);
  return lang === "ar" ? `${AR[kind]} ${fdi}، ${side}` : `${side} ${EN[kind]} ${fdi}`;
}

export function detectMentionedTeeth(text: string): string[] {
  const found = text.match(/(?<!\d)(?:1[1-8]|2[1-8]|3[1-8]|4[1-8])(?!\d)/g) ?? [];
  return [...new Set(found.filter((id) => ids.has(id)))];
}

type Props = {
  mode: "encounter" | "demo";
  selectedTooth?: string | null;
  onSelectTooth?: (id: string) => void;
  highlightTeeth?: string[];
  findings?: Record<string, string[]>;
  onRunTest?: (tooth: string, test: string) => void;
};
export function Odontogram({
  mode,
  selectedTooth,
  onSelectTooth,
  highlightTeeth = [],
  findings = {},
  onRunTest,
}: Props) {
  const { lang, tr } = useI18n();
  const [internal, setInternal] = useState<string | null>(null);
  const selected = selectedTooth ?? internal;
  const renderTooth = (fdi: string, i: number, row: "upper" | "lower") => {
    const kind = toothKind(fdi);
    const x = 18 + i * 42;
    const y = row === "upper" ? 24 + Math.abs(7.5 - i) * 2.4 : 78 + Math.abs(7.5 - i) * 2.4;
    const w = kind === "molar" ? 34 : kind === "premolar" ? 30 : 25;
    const h = kind === "molar" ? 40 : kind === "premolar" ? 37 : kind === "canine" ? 39 : 35;
    return (
      <g key={fdi} transform={`translate(${x} ${y})`}>
        <g
          role="button"
          tabIndex={0}
          aria-label={toothName(fdi, lang)}
          aria-pressed={selected === fdi}
          onClick={() => {
            setInternal(fdi);
            onSelectTooth?.(fdi);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              setInternal(fdi);
              onSelectTooth?.(fdi);
            }
          }}
          className="cursor-pointer outline-none focus-visible:stroke-primary"
        >
          <path
            d={`M ${-w / 2} 0 Q 0 -5 ${w / 2} 0 L ${w / 2 - 2} ${h * 0.68} Q 0 ${h + (kind === "canine" ? 9 : 3)} ${-w / 2 + 2} ${h * 0.68} Z`}
            fill={
              selected === fdi
                ? "hsl(var(--primary) / .18)"
                : highlightTeeth.includes(fdi)
                  ? "hsl(var(--primary) / .10)"
                  : "hsl(var(--card))"
            }
            stroke={
              selected === fdi || highlightTeeth.includes(fdi)
                ? "hsl(var(--primary))"
                : "hsl(var(--border))"
            }
            strokeWidth={selected === fdi ? 2.5 : 1.5}
          />
          <text x="0" y={h * 0.52} textAnchor="middle" fontSize="10" fill="hsl(var(--foreground))">
            {fdi}
          </text>
          {(findings[fdi]?.length ?? 0) > 0 && (
            <circle cx={w / 2 - 1} cy="3" r="3" fill="hsl(var(--primary))" />
          )}
        </g>
      </g>
    );
  };
  const tests = [
    "visual",
    "cold",
    "heat",
    "ept",
    "percussion",
    "palpation",
    "probing",
    "mobility",
    "bite",
    "radiograph",
  ];
  return (
    <section className="card" aria-label={tr("Tooth chart", "مخطط الأسنان")}>
      <div className="flex justify-between gap-3">
        <h3 className="font-heading">
          {tr("Permanent dentition · FDI", "الأسنان الدائمة · ترقيم FDI")}
        </h3>
        <span className="muted text-xs">
          {tr("Right", "يمين")}&nbsp; ← &nbsp;{tr("Left", "يسار")}
        </span>
      </div>
      <div className="odontogram-scroll overflow-x-auto" dir="ltr">
        <svg
          viewBox="0 0 708 180"
          role="group"
          aria-label="FDI permanent dentition"
          className="mx-auto block min-w-[560px] max-w-full"
        >
          <text x="12" y="18" fontSize="11" fill="currentColor">
            Right / يمين
          </text>
          <text x="620" y="18" fontSize="11" fill="currentColor">
            Left / يسار
          </text>
          {upper.map((id, i) => renderTooth(id, i, "upper"))}
          {lower.map((id, i) => renderTooth(id, i, "lower"))}
          <path
            d="M15 70 Q354 142 693 70 M15 126 Q354 54 693 126"
            fill="none"
            stroke="hsl(var(--border))"
            strokeDasharray="3 5"
          />
        </svg>
      </div>
      {selected && (
        <div className="mt-3 rounded-lg border border-border p-3" aria-live="polite">
          <strong>{toothName(selected, lang)}</strong>
          {findings[selected]?.length ? (
            <p className="muted mt-1 text-sm">{findings[selected].join(" · ")}</p>
          ) : null}
          {mode === "demo" && onRunTest && (
            <div className="mt-3 flex flex-wrap gap-2">
              {tests.map((test) => (
                <button
                  key={test}
                  className="outlined-button"
                  onClick={() => onRunTest(selected, test)}
                >
                  {tr(
                    test[0]!.toUpperCase() + test.slice(1),
                    test === "cold"
                      ? "اختبار البرد"
                      : test === "bite"
                        ? "اختبار العض"
                        : test === "radiograph"
                          ? "صورة شعاعية"
                          : test,
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
