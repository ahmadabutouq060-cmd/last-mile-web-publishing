import { useI18n } from "@/lib/i18n";
import { toothByFdi } from "@/lib/mouth/teeth";

// Read like a dental chart: the patient's right is on the viewer's left.
const ROWS = [
  [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28],
  [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38],
];

export function ToothChart({
  selected,
  onSelect,
  tone,
  note,
}: {
  selected: number | null;
  onSelect: (fdi: number) => void;
  /** Extra colouring for a tooth, used by the skill map. */
  tone?: (fdi: number) => string;
  note?: (fdi: number) => string;
}) {
  const { tr } = useI18n();
  return (
    <div className="overflow-x-auto" dir="ltr">
      <div className="min-w-[34rem]">
        <div className="muted flex justify-between text-xs">
          <span>{tr("Patient's right", "يمين المريض")}</span>
          <span>{tr("Patient's left", "يسار المريض")}</span>
        </div>
        {ROWS.map((row, i) => (
          <div
            key={i}
            role="group"
            aria-label={
              i === 0 ? tr("Upper arch", "القوس العلوي") : tr("Lower arch", "القوس السفلي")
            }
            className="mt-1 grid grid-cols-[repeat(16,minmax(0,1fr))] gap-1"
          >
            {row.map((fdi, n) => (
              <button
                key={fdi}
                type="button"
                aria-pressed={selected === fdi}
                aria-label={`${fdi} ${tr(...(toothByFdi(fdi).name as [string, string]))}${note ? `, ${note(fdi)}` : ""}`}
                onClick={() => onSelect(fdi)}
                className={`min-h-9 rounded border text-xs font-semibold focus-visible:outline-2 focus-visible:outline-primary ${
                  selected === fdi
                    ? "border-primary bg-primary text-primary-foreground"
                    : (tone?.(fdi) ?? "border-border bg-card")
                } ${n === 7 ? "me-2" : ""}`}
              >
                {fdi}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
