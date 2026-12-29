import { useState } from "react";
import { useI18n } from "@/lib/i18n";
import type { Both } from "@/lib/mouth/teeth";

type Item = {
  id: string;
  name: Both;
  about: Both;
  use: "mirror" | "explorer" | "caries" | "future";
};

const ITEMS: readonly Item[] = [
  {
    id: "mirror",
    name: ["Mouth mirror", "مرآة الفم"],
    about: ["Indirect view by real reflection.", "رؤية غير مباشرة بانعكاس حقيقي."],
    use: "mirror",
  },
  {
    id: "explorer",
    name: ["Dental explorer", "المسبار السني"],
    about: ["Touch a surface, also through the mirror.", "المس سطحًا، ولو عبر المرآة."],
    use: "explorer",
  },
  {
    id: "bur",
    name: ["Round bur", "سنبلة كروية"],
    about: ["Works in the molar caries exercise.", "تعمل في تمرين تسوس الضرس."],
    use: "caries",
  },
  {
    id: "excavator",
    name: ["Spoon excavator", "المجرفة العاجية"],
    about: ["Works in the molar caries exercise.", "تعمل في تمرين تسوس الضرس."],
    use: "caries",
  },
  {
    id: "probe",
    name: ["Periodontal probe", "مسبار دواعم السن"],
    about: ["Future work.", "عمل مستقبلي."],
    use: "future",
  },
  {
    id: "tweezers",
    name: ["Cotton tweezers", "ملقط القطن"],
    about: ["Future work.", "عمل مستقبلي."],
    use: "future",
  },
  {
    id: "scaler",
    name: ["Scaler", "أداة التقليح"],
    about: ["Future work.", "عمل مستقبلي."],
    use: "future",
  },
  {
    id: "forceps",
    name: ["Extraction forceps", "كلابة القلع"],
    about: ["Future work.", "عمل مستقبلي."],
    use: "future",
  },
];

export function InstrumentTray({
  held,
  onToggle,
  onCaries,
}: {
  /** The mirror and the explorer can be held together, one in each hand. */
  held: Record<"mirror" | "explorer", boolean>;
  onToggle: (instrument: "mirror" | "explorer") => void;
  onCaries: () => void;
}) {
  const { tr } = useI18n();
  const [query, setQuery] = useState("");
  const wanted = query.trim().toLowerCase();
  const items = ITEMS.filter((item) =>
    item.name.some((name) => name.toLowerCase().includes(wanted)),
  );
  return (
    <section className="card" aria-label={tr("Instrument tray", "صينية الأدوات")}>
      <h2 className="card-title">{tr("Instrument tray", "صينية الأدوات")}</h2>
      <div className="field mt-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={tr("Search instruments", "ابحث عن أداة")}
          placeholder={tr("Search instruments", "ابحث عن أداة")}
        />
      </div>
      <ul className="mt-2 grid gap-2">
        {items.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0">
              <strong className="block">{tr(...(item.name as [string, string]))}</strong>
              <span className="muted text-xs">{tr(...(item.about as [string, string]))}</span>
            </span>
            {item.use === "future" ? (
              <span className="status-badge neutral shrink-0">{tr("Not yet", "غير متاحة")}</span>
            ) : item.use === "caries" ? (
              <button type="button" className="text-button shrink-0" onClick={onCaries}>
                {tr("Open exercise", "فتح التمرين")}
              </button>
            ) : (
              <button
                type="button"
                className="text-button shrink-0"
                aria-pressed={held[item.use]}
                onClick={() => onToggle(item.use as "mirror" | "explorer")}
              >
                {held[item.use] ? tr("Put down", "ضع الأداة") : tr("Pick up", "التقط")}
              </button>
            )}
          </li>
        ))}
        {!items.length && (
          <li className="muted text-sm">{tr("No instrument matches.", "لا توجد أداة مطابقة.")}</li>
        )}
      </ul>
    </section>
  );
}
