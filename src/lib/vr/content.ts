import type { Instrument } from "./tooth-math";
import type { Structure } from "./tooth-meshes";

/** English and Arabic. All of it needs review by a dental educator before teaching use. */
export type Both = readonly [en: string, ar: string];

export const STRUCTURE_TEXT: Record<Structure, { name: Both; kind: Both; about: Both }> = {
  enamel: {
    name: ["Enamel", "المينا"],
    kind: ["Tissue layer", "طبقة نسيجية"],
    about: [
      "The hard, highly mineralised outer covering of the crown. It has no living cells and cannot regrow.",
      "الغلاف الخارجي الصلب عالي التمعدن لتاج السن. لا يحتوي خلايا حية ولا يتجدد.",
    ],
  },
  dentin: {
    name: ["Dentin", "العاج"],
    kind: ["Tissue layer", "طبقة نسيجية"],
    about: [
      "The tissue under the enamel that forms most of the tooth. It is softer than enamel and has tubules, so caries spreads in it faster and it can feel sensitive.",
      "النسيج الواقع تحت المينا ويشكّل معظم السن. أقل صلابة من المينا ويحتوي أنابيب دقيقة، لذلك ينتشر فيه التسوس أسرع وقد يسبب حساسية.",
    ],
  },
  pulp: {
    name: ["Pulp", "اللب"],
    kind: ["Tissue (inner)", "نسيج داخلي"],
    about: [
      "Soft tissue with blood vessels and nerves, in the pulp chamber and root canals. Its horns reach up under the cusps.",
      "نسيج رخو يحوي الأوعية الدموية والأعصاب في حجرة اللب وأقنية الجذور. وتمتد قرونه تحت الحدبات.",
    ],
  },
  root: {
    name: ["Root", "الجذر"],
    kind: ["Anatomical structure, not a tissue layer", "بنية تشريحية وليست طبقة نسيجية"],
    about: [
      "The part of the tooth held in the bone. It is mainly dentin, covered by a thin layer of cementum (not drawn here), with canals that carry pulp.",
      "الجزء المثبّت في العظم. يتكوّن أساسًا من العاج وتغطيه طبقة رقيقة من الملاط (غير مرسومة هنا)، وتمر فيه أقنية تحمل اللب.",
    ],
  },
};

export const SIMPLIFICATIONS: readonly Both[] = [
  [
    "A computer-made, simplified lower molar, not a scan of a real tooth. Sizes and thicknesses are not to scale.",
    "ضرس سفلي مبسّط مولّد بالحاسوب وليس مسحًا لسن حقيقية. الأبعاد والسماكات ليست بمقياس حقيقي.",
  ],
  [
    "Five cusps and two roots with one canal each are shown. Real lower molars often have three or more canals, and anatomy varies.",
    "تظهر خمس حدبات وجذران بقناة واحدة لكل منهما. الأضراس السفلية الحقيقية غالبًا لها ثلاث أقنية أو أكثر، والتشريح يتفاوت.",
  ],
  [
    "The cutaway is one fixed slice through the middle from front to back of the tooth; it cannot be moved.",
    "المقطع شريحة ثابتة واحدة عبر منتصف السن من الأمام إلى الخلف ولا يمكن تحريكها.",
  ],
  [
    "Not represented: cementum, periodontal ligament, gum, bone, apical openings and accessory canals.",
    "غير ممثّلة: الملاط والرباط حول السني واللثة والعظم والفتحات الذروية والأقنية الإضافية.",
  ],
];

export const INSTRUMENTS: Record<Instrument, { name: Both; about: Both }> = {
  mirror: {
    name: ["Mouth mirror", "مرآة الفم"],
    about: ["For looking. It removes nothing.", "للرؤية فقط ولا تزيل شيئًا."],
  },
  explorer: {
    name: ["Dental explorer", "المسبار السني"],
    about: ["For gentle checking. It removes nothing.", "للفحص اللطيف ولا يزيل شيئًا."],
  },
  bur: {
    name: ["Round bur", "سنبلة كروية"],
    about: ["Cuts carious enamel and dentin.", "تزيل المينا والعاج المتسوسين."],
  },
  excavator: {
    name: ["Spoon excavator", "المجرفة العاجية"],
    about: [
      "Lifts softened carious dentin. It does not cut intact enamel.",
      "ترفع العاج المتسوس الطري ولا تقطع المينا السليمة.",
    ],
  },
};

export const QUESTIONS: readonly {
  ask: Both;
  options: readonly Both[];
  correct: number;
  why: Both;
}[] = [
  {
    ask: ["Which tissue is the hardest?", "ما أصلب أنسجة السن؟"],
    options: [
      ["Dentin", "العاج"],
      ["Enamel", "المينا"],
      ["Pulp", "اللب"],
    ],
    correct: 1,
    why: ["Enamel is the most highly mineralised tissue.", "المينا هي النسيج الأعلى تمعدنًا."],
  },
  {
    ask: ["Where are the nerves and blood vessels?", "أين توجد الأعصاب والأوعية الدموية؟"],
    options: [
      ["In the pulp", "في اللب"],
      ["In the enamel", "في المينا"],
      ["On the biting surface", "على السطح الإطباقي"],
    ],
    correct: 0,
    why: [
      "The pulp chamber and canals hold the vessels and nerves.",
      "حجرة اللب وأقنية الجذور تحوي الأوعية والأعصاب.",
    ],
  },
  {
    ask: ["The root of a tooth is…", "جذر السن هو…"],
    options: [
      ["A tissue layer above the enamel", "طبقة نسيجية فوق المينا"],
      ["An anatomical part containing several tissues", "جزء تشريحي يضم عدة أنسجة"],
      ["The same thing as the pulp", "هو نفسه اللب"],
    ],
    correct: 1,
    why: [
      "The root is a part of the tooth made of dentin, cementum and canals with pulp.",
      "الجذر جزء من السن يتكوّن من العاج والملاط وأقنية تحوي اللب.",
    ],
  },
  {
    ask: [
      "When removing caries, what should you protect?",
      "ما الذي يجب الحفاظ عليه عند إزالة التسوس؟",
    ],
    options: [
      ["Only the stain", "التصبغ فقط"],
      ["Nothing; wider is safer", "لا شيء؛ التوسيع أكثر أمانًا"],
      ["Healthy tooth tissue and the pulp", "النسيج السني السليم واللب"],
    ],
    correct: 2,
    why: [
      "Removal aims at diseased tissue while keeping healthy tissue and the pulp safe.",
      "تستهدف الإزالة النسيج المريض مع الحفاظ على السليم وحماية اللب.",
    ],
  },
];
