import { writeFileSync } from "node:fs";
import { clinicalJson, patientTurn } from "../src/lib/clinical-ai.server";
import { STARTER_CASES } from "../src/lib/starter-cases.server";
import { streamResponse } from "../src/lib/ai-provider.server";
import { DENTAL_TEACHING } from "../src/lib/dental-teaching.server";
import { z } from "zod";

process.loadEnvFile(".env.local");
if (process.env.AI_PROVIDER !== "gemini" || process.env.GEMINI_FREE_TIER_CONFIRMED !== "true")
  throw new Error("Only the owner-confirmed free-tier configuration is permitted.");
const originalFetch = globalThis.fetch;
globalThis.fetch = async (...args) => {
  const response = await originalFetch(...args);
  if (!response.ok) {
    const body = await response
      .clone()
      .json()
      .catch(() => null);
    const message = String(body?.error?.message || "Provider rejected the request").replace(
      /(?:AQ\.|AIza)[A-Za-z0-9_-]+/g,
      "[redacted]",
    );
    console.error("Gemini diagnostic", response.status, message);
  }
  return response;
};
const structured = await clinicalJson(
  "qa_check",
  "Return JSON for a fictional software test.",
  "Return ok as true.",
  z.object({ ok: z.boolean() }),
  {
    type: "object",
    properties: { ok: { type: "boolean" } },
    required: ["ok"],
    additionalProperties: false,
  },
);
console.log("Structured output", structured.ok);
const p = STARTER_CASES[0]!.payload;
const patient = await patientTurn({
  identity: p.identity,
  personality: p.personality,
  personalityType: p.personality_type,
  facts: p.facts,
  lang: "en",
  question: "Where does it hurt and how long does the pain last after cold drinks?",
  history: [],
});
console.log("Grounded patient", patient);
const stream = await streamResponse({
  model: "openai/gpt-6.1-sol",
  instructions: DENTAL_TEACHING,
  input:
    "For a BDS student, distinguish cold-test sensibility from vitality. Is a positive cold test proof of blood flow? Reply in Arabic.",
});
let answer = "";
for await (const event of stream)
  if (event.type === "response.output_text.delta") answer += event.delta;
writeFileSync(
  "data/live-ai-verification.json",
  JSON.stringify(
    {
      checkedAt: new Date().toISOString(),
      structured,
      patient,
      tutorAnswer: answer,
      syntheticOnly: true,
    },
    null,
    2,
  ) + "\n",
);
console.log("Dental teaching reply", answer);
