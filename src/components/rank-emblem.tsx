import { Crown, ShieldCheck, Sprout, Star } from "lucide-react";
import type { Difficulty } from "@/lib/clinical";
import { useI18n } from "@/lib/i18n";

const RANKS: Record<Difficulty, { icon: typeof Sprout; tone: string; en: string; ar: string }> = {
  Beginner: { icon: Sprout, tone: "text-emerald-700 bg-emerald-100", en: "Beginner", ar: "مبتدئ" },
  Intermediate: {
    icon: ShieldCheck,
    tone: "text-sky-700 bg-sky-100",
    en: "Intermediate",
    ar: "متوسط",
  },
  Advanced: { icon: Star, tone: "text-violet-700 bg-violet-100", en: "Advanced", ar: "متقدم" },
  Expert: { icon: Crown, tone: "text-amber-700 bg-amber-100", en: "Expert", ar: "خبير" },
};

export function RankEmblem({ level, compact = false }: { level: Difficulty; compact?: boolean }) {
  const { lang } = useI18n();
  const rank = RANKS[level];
  const Icon = rank.icon;
  const title = lang === "ar" ? rank.ar : rank.en;
  return (
    <span
      className={`inline-flex items-center gap-2 ${compact ? "text-xs" : "text-sm"}`}
      aria-label={`${lang === "ar" ? "رتبة التدريب" : "Practice rank"}: ${title}`}
    >
      <span
        className={`grid shrink-0 place-items-center rounded-full ${compact ? "size-8" : "size-12"} ${rank.tone}`}
      >
        <Icon size={compact ? 16 : 22} aria-hidden="true" />
      </span>
      <strong>{title}</strong>
    </span>
  );
}
