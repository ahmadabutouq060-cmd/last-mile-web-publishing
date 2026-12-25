import type { PatientFact, PatientIdentity, Submission, Verdict } from "./clinical";

/** Canonical patient context is available for conversation, without adding hidden clinical answers. */
export function conversationFacts(identity: PatientIdentity, facts: PatientFact[]): PatientFact[] {
  const context: PatientFact[] = [
    {
      id: "__identity",
      category: "chief_complaint",
      topic: "Name and age / الاسم والعمر",
      answer: `My name is ${identity.name}. I am ${identity.age} years old.`,
      answer_ar: `اسمي ${identity.name_ar || identity.name} وعمري ${identity.age} سنة.`,
      critical: false,
      visibility: "asked",
    },
    {
      id: "__complaint",
      category: "chief_complaint",
      topic: "Chief complaint and location / الشكوى الرئيسية ومكان الألم",
      answer: identity.chiefComplaint,
      answer_ar: identity.chiefComplaint_ar,
      critical: false,
      visibility: "asked",
    },
  ];
  return [...facts.filter((f) => !context.some((c) => c.id === f.id)), ...context];
}

/** Clear context questions must not become 'unknown' just because the author omitted a duplicate fact. */
export function contextFactIds(question: string): string[] {
  const q = question.toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "");
  const ids: string[] = [];
  if (/\b(your name|your age|how old|old are you|name and age)\b|اسمك|عمرك|كم العمر/.test(q))
    ids.push("__identity");
  if (
    /\b(?:where|location|located)\b.{0,55}\b(?:pain|tooth|hurt|soreness)\b|\b(?:pain|tooth|hurt)\b.{0,35}\b(?:location|located|which side)\b|^(?:which side\b|upper or lower\b)|(?:وين|أين|اين|مكان).{0,25}(?:وجع|ألم|الم|ضرس|سن)|^(?:أي جهة|اي جهة)/.test(
      q,
    )
  )
    ids.push("__complaint");
  return ids;
}

export type EvidenceItem = {
  id: string;
  verdict: Verdict;
  evidence: string;
  evidence_source: "submission" | "student_message" | "none";
  evidence_quote: string;
};
export type EvidenceCategory = {
  key: string;
  category?: string;
  criteria?: string;
  items: { id: string; text?: string }[];
};
const normalized = (s: string) => s.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
const questions =
  /[?؟]|^(what|why|how|when|where|which|do you|does|did|is|are|can you|هل|كيف|متى|ماذا|ما|وين|شو|كم|أين)(?=\s|[؟?]|$)/i;
const refusal =
  /\b(i (do not|don't|cannot|can't) (know|explain|interpret)|not (sure|known))\b|لا أعرف|لا اعرف|لا أستطيع تفسير|لا استطيع تفسير|لا أستطيع تحديد|لا استطيع تحديد/;
const FIELDS: Record<string, (keyof Submission)[]> = {
  reasoning: ["evidence", "interpretation", "differentials", "diagnosis"],
  diagnosis: ["diagnosis", "differentials"],
  radiograph: ["radiograph", "interpretation"],
  treatment: ["treatment", "follow_up", "education"],
};

function containingStatements(source: string, quote: string) {
  const statements = source.split(/(?<=[.!?؟])\s+|\n+/u);
  return statements.map(normalized).filter((statement) => statement.includes(quote));
}

export function withoutCredit(item: EvidenceItem, evidence: string): EvidenceItem {
  return { ...item, verdict: "not_met", evidence, evidence_source: "none", evidence_quote: "" };
}

/** Award credit only for a verbatim, independently traceable piece of the student's own evidence.
 * This checks provenance, not medical correctness; the doctor still calibrates the checklist.
 */
export function bindEvidence(
  key: string,
  item: EvidenceItem,
  submission: Submission,
  studentMessages: string[],
): EvidenceItem {
  if (item.verdict === "not_met") return withoutCredit(item, item.evidence);
  const quote = normalized(item.evidence_quote);
  const sources =
    item.evidence_source === "student_message"
      ? studentMessages
      : item.evidence_source === "submission"
        ? (FIELDS[key] ?? (Object.keys(submission) as (keyof Submission)[])).map(
            (k) => submission[k],
          )
        : [];
  const contexts =
    quote.length >= 5 ? sources.filter((source) => normalized(source).includes(quote)) : [];
  const wrongSource = key === "communication" && item.evidence_source !== "student_message";
  const declarative =
    key === "communication" ||
    (!questions.test(quote) &&
      !refusal.test(quote) &&
      contexts.some((source) => {
        const full = normalized(source);
        if (quote === full) return !questions.test(full) && !refusal.test(full);
        return containingStatements(source, quote).some(
          (statement) => !questions.test(statement) && !refusal.test(statement),
        );
      }));
  if (!contexts.length || wrongSource || !declarative) {
    return withoutCredit(
      item,
      "No verified statement or action satisfying this item / لا يوجد قول أو فعل موثّق يحقق هذا البند.",
    );
  }
  return { ...item, evidence: `“${item.evidence_quote}” — ${item.evidence}` };
}

/** Missing, duplicate or invented checklist items must cause a retry, never a silently fabricated grade. */
export function completeJudgement(
  expected: EvidenceCategory[],
  actual: EvidenceCategory[],
): boolean {
  if (actual.length !== expected.length || new Set(actual.map((c) => c.key)).size !== actual.length)
    return false;
  return expected.every((c) => {
    const got = actual.find((a) => a.key === c.key)?.items;
    return (
      !!got &&
      got.length === c.items.length &&
      new Set(got.map((i) => i.id)).size === got.length &&
      c.items.every((i) => got.some((g) => g.id === i.id))
    );
  });
}
