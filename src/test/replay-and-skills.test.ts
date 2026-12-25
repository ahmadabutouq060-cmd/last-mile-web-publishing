import { describe, expect, it } from "vitest";
import type { ReportCategory } from "@/lib/clinical";
import { linkFeedbackToMessages } from "@/lib/replay";

describe("conversation replay feedback linking", () => {
  const messages = [
    {
      id: "m1",
      role: "user",
      content: "Hello, I am a dental student. Do you have any allergies to medications?",
      created_at: "2026-12-25T10:00:00.000Z",
    },
    {
      id: "m2",
      role: "assistant",
      content: "I am allergic to penicillin.",
      created_at: "2026-12-25T10:00:10.000Z",
    },
    {
      id: "m3",
      role: "user",
      content: "Is it okay if I explain what we will check next?",
      created_at: "2026-12-25T10:01:00.000Z",
    },
  ];

  const categories: ReportCategory[] = [
    {
      key: "communication",
      category: "Patient Communication",
      score: 4,
      maximum: 5,
      explanation: "Clear greeting and consent.",
      advice: "",
      evidence: [],
      expected: "",
      items: [
        {
          id: "comm-1",
          text: "Greeted patient and asked about allergies",
          verdict: "met",
          evidence: '"Do you have any allergies to medications?"',
        },
        {
          id: "comm-2",
          text: "Asked permission before explaining",
          verdict: "partial",
          evidence: "explain what we will check next",
        },
        {
          id: "comm-3",
          text: "Ignored patient allergy reply",
          verdict: "not_met",
          evidence: "allergic to penicillin",
        },
      ],
    },
  ];

  it("links met and partial rubric items only to matching student messages", () => {
    const { byMessageId, messageIdByItemId } = linkFeedbackToMessages(messages, categories);

    expect(byMessageId["m1"]).toHaveLength(1);
    expect(byMessageId["m1"]?.[0]?.itemId).toBe("comm-1");
    expect(byMessageId["m3"]).toHaveLength(1);
    expect(byMessageId["m3"]?.[0]?.verdict).toBe("partial");
    expect(byMessageId["m2"]).toBeUndefined();

    expect(messageIdByItemId["comm-1"]).toBe("m1");
    expect(messageIdByItemId["comm-2"]).toBe("m3");
    expect(messageIdByItemId["comm-3"]).toBeUndefined();
  });
});
