/** The 32 permanent teeth in FDI notation, always from the patient's own right and left. */
export type Both = readonly [en: string, ar: string];
export type ToothClass = "incisor" | "canine" | "premolar" | "molar";
export type Arch = "upper" | "lower";
export type Quadrant = 1 | 2 | 3 | 4;
export type Surface = "occlusal" | "facial" | "lingual" | "mesial" | "distal";
export const SURFACES: readonly Surface[] = ["occlusal", "facial", "lingual", "mesial", "distal"];

export type Tooth = {
  fdi: number;
  quadrant: Quadrant;
  /** 1 (central incisor) to 8 (third molar), counted from the midline. */
  position: number;
  arch: Arch;
  side: "right" | "left";
  kind: ToothClass;
  name: Both;
};

const POSITIONS: readonly [ToothClass, Both][] = [
  ["incisor", ["central incisor", "القاطعة المركزية"]],
  ["incisor", ["lateral incisor", "القاطعة الجانبية"]],
  ["canine", ["canine", "الناب"]],
  ["premolar", ["first premolar", "الضاحك الأول"]],
  ["premolar", ["second premolar", "الضاحك الثاني"]],
  ["molar", ["first molar", "الرحى الأولى"]],
  ["molar", ["second molar", "الرحى الثانية"]],
  ["molar", ["third molar", "الرحى الثالثة"]],
];

export const QUADRANTS: Record<Quadrant, Both> = {
  1: ["Upper right", "العلوي الأيمن"],
  2: ["Upper left", "العلوي الأيسر"],
  3: ["Lower left", "السفلي الأيسر"],
  4: ["Lower right", "السفلي الأيمن"],
};

export const TEETH: readonly Tooth[] = ([1, 2, 3, 4] as const).flatMap((quadrant) =>
  POSITIONS.map(([kind, [en, ar]], index): Tooth => {
    const arch: Arch = quadrant <= 2 ? "upper" : "lower";
    const side = quadrant === 1 || quadrant === 4 ? "right" : "left";
    const [quadrantEn, quadrantAr] = QUADRANTS[quadrant];
    return {
      fdi: quadrant * 10 + index + 1,
      quadrant,
      position: index + 1,
      arch,
      side,
      kind,
      name: [`${quadrantEn} ${en}`, `${ar} ${quadrantAr}`],
    };
  }),
);

/** The mirror exercise: one upper and one lower first molar. */
export const PRACTICE_TEETH = [16, 46] as const;
export type PracticeTooth = (typeof PRACTICE_TEETH)[number];

export const toothByFdi = (fdi: number) => TEETH.find((tooth) => tooth.fdi === fdi)!;

/** The surface's usual name on this tooth (palatal on upper teeth, incisal edge on front teeth…). */
export function surfaceName(tooth: Tooth, surface: Surface): Both {
  const front = tooth.kind === "incisor" || tooth.kind === "canine";
  if (surface === "occlusal")
    return front ? ["Incisal edge", "الحافة القاطعة"] : ["Occlusal", "الإطباقي"];
  if (surface === "facial") return front ? ["Labial", "الشفوي"] : ["Buccal", "الخدي"];
  if (surface === "lingual")
    return tooth.arch === "upper" ? ["Palatal", "الحنكي"] : ["Lingual", "اللساني"];
  return surface === "mesial" ? ["Mesial", "الإنسي"] : ["Distal", "الوحشي"];
}

const normalise = (text: string) =>
  text
    .trim()
    .toLowerCase()
    // Arabic-Indic digits and common letter variants, so that either spelling is found.
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه");

/** Teeth whose FDI number starts with the query, or whose name holds every word of it. */
export function searchTeeth(query: string): readonly Tooth[] {
  const q = normalise(query);
  if (!q) return [];
  if (/^\d+$/.test(q)) return TEETH.filter((tooth) => String(tooth.fdi).startsWith(q));
  const words = q.split(/\s+/);
  return TEETH.filter((tooth) =>
    tooth.name.map(normalise).some((name) => {
      const held = name.split(" ");
      // Words match from their start, so that "molar" does not also find premolars.
      return words.every((word) => held.some((part) => part.startsWith(word)));
    }),
  );
}
