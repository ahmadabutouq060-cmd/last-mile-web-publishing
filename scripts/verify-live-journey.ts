import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin as admin } from "../src/integrations/supabase/client.server";
import { loadAccount } from "../src/lib/account.server";
import * as encounter from "../src/lib/encounter.server";
import { studyAssistant } from "../src/lib/doctor.server";
import type { Database } from "../src/integrations/supabase/types";

process.loadEnvFile(".env.local");
if (process.env.AI_PROVIDER !== "gemini" || process.env.GEMINI_FREE_TIER_CONFIRMED !== "true")
  throw new Error("Use only the confirmed free-tier test configuration.");
// Reuse the active DEMO encounter opened through the actual signed-in browser.
const { data: attempt, error } = await admin
  .from("encounters")
  .select("*")
  .like("title", "[DEMO]%")
  .eq("status", "Active")
  .order("created_at", { ascending: false })
  .limit(1)
  .single();
if (error || !attempt)
  throw new Error("Open a synthetic DEMO encounter from the student UI first.");
const { data: profile } = await admin
  .from("profiles")
  .select("email")
  .eq("id", attempt.user_id)
  .single();
if (!profile?.email) throw new Error("The existing student account must have an email.");
// Generate a normal temporary test session without sending an email or changing a password.
const { data: link, error: linkError } = await admin.auth.admin.generateLink({
  type: "magiclink",
  email: profile.email,
});
if (linkError || !link.properties?.hashed_token)
  throw new Error("Could not prepare the owner's authorized student test session.");
const client = createClient<Database>(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_PUBLISHABLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const { data: signedIn, error: signInError } = await client.auth.verifyOtp({
  token_hash: link.properties.hashed_token,
  type: "magiclink",
});
if (signInError || signedIn.user?.id !== attempt.user_id)
  throw new Error("Student authentication failed.");
const ctx = { supabase: client, userId: attempt.user_id };
try {
  const account = await loadAccount(ctx);
  if (!account.university) throw new Error("Student university was not resolved.");
  console.log("Verified authenticated student and university");
  const patient = await encounter.sendMessage(ctx, {
    id: attempt.id,
    question:
      "Where is the tooth pain, when did it start, and how long does it last after cold drinks?",
  });
  console.log("Patient interview completed");
  for (const examination of ["visual", "cold", "percussion", "palpation", "radiograph"]) {
    await encounter.requestExamination(ctx, { id: attempt.id, examination });
    console.log("Saved examination", examination);
  }
  await encounter.saveNotes(ctx, {
    id: attempt.id,
    notes:
      "SYNTHETIC QA ATTEMPT. Scripted educational case only. Not a student competence judgement or clinical approval.",
  });
  await encounter.endInterview(ctx, attempt.id);
  const submission = {
    diagnosis:
      "Educational working diagnosis: symptomatic irreversible pulpitis with normal apical tissues; confirm under clinical supervision.",
    differentials:
      "Reversible pulpitis, cracked tooth and dentin hypersensitivity; weigh the complete evidence rather than one test.",
    evidence:
      "The simulated patient reports lower-right posterior pain lingering after cold drinks. Examine controls and the affected tooth. Findings must be checked against the requested examinations.",
    interpretation:
      "Cold testing measures neural sensibility, not direct vascular vitality or histology. Negative percussion/palpation support normal apical tissues; record the pulpal and apical diagnoses separately.",
    radiograph:
      "Interpret only the supplied case image/findings. Deep caries approaching the pulp without a definite apical radiolucency does not directly establish pulp vitality.",
    treatment:
      "Assess restorability, consent, medical history, medication and allergies, then discuss supervised evidence-based vital-pulp/endodontic and restorative options. This fictional QA case does not authorize a real patient's treatment.",
    follow_up:
      "Arrange supervisor-led review, reassessment of symptoms and safety-netting for worsening swelling, fever or breathing/swallowing difficulty.",
    education:
      "Explain uncertainty, test limitations, preventive oral hygiene and when to seek urgent professional assessment. Ask the patient's preferences and confirm understanding.",
  };
  await encounter.saveDraft(ctx, { id: attempt.id, data: submission });
  const assessed = await encounter.submitEncounter(ctx, { id: attempt.id, data: submission });
  const view = await encounter.encounterView(ctx, attempt.id);
  if (view.encounter.status !== "Completed" || !view.assessment)
    throw new Error("The completed report was not persisted.");
  const again = await encounter.submitEncounter(ctx, { id: attempt.id, data: submission });
  if (again.total !== assessed.total)
    throw new Error("Assessment retry changed the stored result.");
  console.log("Saved assessment and verified retry", assessed.total);
  const tutor = await studyAssistant(ctx, {
    messages: [
      {
        role: "user",
        content:
          "Explain in Arabic why cold testing measures sensibility rather than vascular vitality, using a fictional dental teaching example.",
      },
    ],
    mode: "explain",
    level: "bds",
  });
  writeFileSync(
    "data/live-journey-verification.json",
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        syntheticOnly: true,
        encounterId: attempt.id,
        patient,
        examinations: view.actions,
        assessment: view.assessment,
        completed: true,
        retryStable: true,
        tutor,
      },
      null,
      2,
    ) + "\n",
  );
  console.log("Full server journey completed, report persisted, tutor reply saved");
} finally {
  await client.auth.signOut({ scope: "local" });
}
