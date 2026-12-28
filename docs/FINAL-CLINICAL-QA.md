# DENTBRIDGE verification, 2026-12-28

GitHub `ahmadabutouq060-cmd/last-mile-web-publishing`, branch `main`, is the canonical
source. This work started from `a182eed`, preserving the team's existing changes.

## Dental teaching customization

The server tutor now includes a curated BDS teaching context, two example exchanges,
Arabic/English terminology, uncertainty, separate pulpal/apical diagnoses and explicit
sensibility-versus-vascular-vitality rules. Sources checked for these concepts were the
AAE Vital Pulp Therapy Position Statement (2021) and ADA Caries Risk Assessment and
Management. This is instruction and example customization. Model weights were not
fine-tuned. Clinical faculty must still review the material and AI-generated replies.

## Synthetic database data

`data/demo-cases.json` contains two bilingual fictional cases reused from the existing
server-only starter cases: lingering toothache and an intact enamel caries lesion.
`data/demo-cases.sql` loads their patient facts, examinations, clinical keys and rubrics
through the existing case-writing RPC. No schema migration or RLS change was needed.
The seed is transactional, serializes concurrent seed runs, and skips existing ASU
demo titles. Running it twice left exactly two demo cases. Existing cases are preserved.

The seed requires exactly one existing super-admin and the ASU university. It associates
that administrator with ASU only if their university was empty, and refuses a different
existing affiliation. It grants no roles and creates no authentication accounts.
The two cases have a `DEMO` title, explicit synthetic-data summaries, administrative QA
publication, null clinical approval fields and audit records. No faculty approval was
fabricated. This release is for software testing, pending clinical faculty validation.
References marked verified mean the reference source was checked, not faculty approval.

## Live workflow evidence

The real signed-in student UI showed both cases and opened an encounter. Its cold test
returned the scripted result. An initial patient request on the older Netlify deployment
failed transiently. The current local server functions subsequently completed the
patient interview against the same Supabase database and the same free-tier Gemini
project. Testing used an authorized temporary session for the existing student account,
without emailing a link or changing a password. Temporary test sessions were signed out.

The current code verified the student's account/university, returned only authored
patient facts, saved five distinct examinations and notes, ended the interview, saved
the final submission, generated the two-pass assessment, persisted one report and marked
the encounter Completed. The synthetic attempt scored 58.7/100 and remained Pending
Doctor Review. A repeated submission returned the same stored score without another
report. The score reflects this scripted test's evidence, not a claim of student competence.
The existing browser UI displayed the persisted full report after reload.

The current tutor returned and saved an Arabic explanation explicitly distinguishing
neural sensibility from vascular vitality. Evidence is in `data/live-ai-verification.json`
and `data/live-journey-verification.json`, containing only fictional test material.
`data/live-access-verification.json` records that the real student session could not
directly read hidden patient facts or clinical keys, and could read its own saved report.
All public database tables retained RLS.

## Checks and reproducibility

- 241 tests across 43 files passed, including new tutor-rule regression tests.
- TypeScript and lint of changed source passed.
- The Replit/Node production build succeeded with the existing Supabase connection.
- `npm start` serves the generated `.output/server/index.mjs` entry.
- `node --experimental-strip-types scripts/prepare-demo-data.mjs` regenerates the seed.
- Owner-authorized live checks use `.env.local` and `npx --yes tsx scripts/verify-live-ai.ts`,
  `npx --yes tsx scripts/verify-live-journey.ts` and `node scripts/verify-live-access.mjs`.
  The journey script needs a newly opened active DEMO encounter. It writes a real synthetic
  attempt and report. Keep this operation limited to an owner-authorized QA session.
- `.env.local`, private keys and authentication session tokens are excluded from Git.
- The Replit development server returned 200 for the homepage and 403 for the demo
  answer-key JSON/SQL, live verification files and `.env.local`. Vite's explicit deny
  list prevents these repository fixtures from becoming public development endpoints.

## Hosting and remaining limits

The latest production publish was refused by Netlify with HTTP 403. Its dashboard states
that free production deployment credits are exhausted and only operational credits remain.
No upgrade, paid AI service or Netlify agent was used. Netlify therefore still serves the
older application code, although it displays the newly added database cases and report.
The new tutor instructions and DEMO wording must be published on Replit or after Netlify
production publishing becomes available. The new code was tested locally against live
Supabase/Gemini; it is not claimed to have been published on Netlify.

Gemini's project displayed Free tier during verification. Keep Google billing disabled.
Free quotas can return errors. The application does not switch to paid providers. No
model-weight training or paid grounding was used. Generated replies and academic scores
remain provisional. Speech, generated images and semantic-search embeddings retain their
existing Lovable credential requirement and were not activated by this text integration.

See `REPLIT-AND-GEMINI.md` for hosting secrets, Node build/run commands and Supabase
redirect configuration. GitHub holds source and reproducible synthetic data; Supabase
holds live records, and hosting secrets must be configured separately at each deployment.
