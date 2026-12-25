import type { ReportCategory } from "./clinical";

export type ReplayMessage = {
  id: string;
  role: string;
  content: string;
  created_at: string;
};

export type LinkedFeedback = {
  categoryKey: string;
  category: string;
  itemId: string;
  itemText: string;
  verdict: "met" | "partial" | "not_met";
  evidence: string;
};

function normalize(text: string): string {
  return text
    .trim()
    .replace(/^["'«»“”]+|["'«»“”]+$/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/**
 * Matches rubric item evidence quotes back to the student's actual messages in the transcript
 * so conversation replay can show inline assessment feedback per turn.
 */
export function linkFeedbackToMessages(
  messages: readonly ReplayMessage[],
  categories: readonly ReportCategory[],
): {
  byMessageId: Record<string, LinkedFeedback[]>;
  messageIdByItemId: Record<string, string>;
} {
  const byMessageId: Record<string, LinkedFeedback[]> = {};
  const messageIdByItemId: Record<string, string> = {};
  const studentMessages = messages
    .filter((m) => m.role === "user")
    .map((m) => ({ id: m.id, norm: normalize(m.content) }));

  for (const cat of categories) {
    for (const item of cat.items) {
      if (item.verdict === "not_met") continue;
      const needle = normalize(item.evidence);
      if (needle.length < 3 || needle === "not addressed") continue;
      const match = studentMessages.find((m) => m.norm.includes(needle));
      if (!match) continue;
      messageIdByItemId[item.id] = match.id;
      const list = byMessageId[match.id] ?? (byMessageId[match.id] = []);
      list.push({
        categoryKey: cat.key,
        category: cat.category,
        itemId: item.id,
        itemText: item.text,
        verdict: item.verdict,
        evidence: item.evidence,
      });
    }
  }

  return { byMessageId, messageIdByItemId };
}
