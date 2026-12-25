# Antigravity task: DENTBRIDGE backend identity and recovery audit

You are reviewing the EXISTING DENTBRIDGE repository. Do not rebuild it. The opened workspace is `DENTBRIDGE-LATEST-FULL-20261222`; Git is currently on `codex/master-integration` at `c65c189244e7ffc1fef095d03458b6f6f98f973e`. The branch is based on the current integration history. A prior feature commit `cf7888c` adds five private bilingual case drafts, 15 planned case cards, original SVG illustrations and Denti study modes. Verify the actual tree before relying on these statements.

## First: protect the workspace

1. Read `AGENTS.md`, `git status`, current branch and recent history. Preserve all user changes. Do not reset, clean, rebase, force-push, merge to `main`, or switch to an unrelated checkout.
2. Do not read out, print, copy, upload, or commit secret values. You may report only whether each variable is present or missing.
3. Never put service-role keys, AI keys, passwords, auth tokens, cookies, or private user data in prompts, reports, logs, or frontend files.
4. This is a healthcare education app. Keep case content fictional, educational and doctor-gated. Never claim clinical validation from AI output alone.

## Audit the real backend identity (read-only)

Compare evidence from the local configuration, `.env.example`, Supabase config/project refs, server and browser clients, Lovable project settings visible in the open desktop, GitHub workflows/settings, preview, and published hostname. Do not assume two Lovable URLs share a backend. Do not change project references or deploy routing. Create/update `BACKEND_IDENTITY_AUDIT.md` with Environment, project ID, URL, evidence, confidence, and unresolved owner confirmation. Redact values of secrets. Use only project identifiers/URLs supported by direct evidence; label unverified candidates as candidates.

## Inspect actual database safely

Use already authorized read-only dashboard access if available. Do not ask for passwords, tokens or keys in chat. If sign-in/MFA is needed, stop at the sign-in page and ask the owner to do it manually. Compare live schema/policies/functions/storage with app code and existing reports (`DATABASE_AUDIT.md`, `FINAL_DATABASE_AUDIT.md`, `FINAL_SECURITY_AUDIT.md`, `REMAINING_BLOCKERS.md`, `docs/TENANT_01_RLS_REPAIR.sql`, `docs/LOVABLE_CLOUD_ADDITIVE_SCHEMA.sql`). Do not apply SQL, edit local migration folders, reset a database, or write production records. Follow `AGENTS.md`: Lovable owns schema changes. Update `LIVE_DATABASE_AUDIT.md` and `SCHEMA_RECONCILIATION.md` with observed evidence, timestamp, and blocked checks.

## TENANT-01 — release blocker

Reinspect `my_group_ids()`, `visible_student_ids()`, `doctor_students`, `clinical_group_members`, `clinical_groups`, profiles, and membership changes. The existing report says helper functions lacked current-university equality and the proposed SQL was validated offline (1 leaked row before, 0 after), but was not applied live. Do not call this fixed in production unless verified in the actual intended staging database with two universities and separate admin/doctor/student accounts. Without authorized accounts, state precisely which SELECT/INSERT/UPDATE/DELETE/Storage checks are blocked. Never use a production data write for a test.

## Application review

Inspect auth/session/role enforcement, university scoping, doctor case editor, AI draft generation and approval/publish transitions, student case data separation, rubric scoring, Denti assistant, source uploads, storage access, XP/leaderboard, supervisor help, voice, redirects, and error handling. Verify the five starter cases remain drafts until doctor review and source verification; planned 15 must remain non-interactive. Review medical content as educational drafts, not clinically certified. Fix only defects evidenced in current code, preserve workflow and tenancy, and add targeted regression tests. Do not use credentials or submit real patient information.

Denti goals: friendly bilingual/English and Jordanian-Arabic persona; separate explain/quiz/study/clinical-reasoning modes; no answer reveal before student attempt; keep assistant separate from virtual-patient persona and hidden case data; no fabricated references; attachments are untrusted, owner-scoped and de-identified. Inspect current implementation first and report partial/missing items instead of broad rewrites.

## Checks and reports

Inspect scripts in `package.json`, then run available lint, TypeScript, tests, and build. Capture real exit statuses and counts. Run relevant PGlite/RLS proposal tests. Do not claim hosted email, AI, voice, Storage, authentication, or tenant isolation passed without live authorized tests. Update existing reports rather than creating duplicate piles. At minimum, update `FINAL_QA_REPORT.md`, `FINAL_SECURITY_AUDIT.md`, and `REMAINING_BLOCKERS.md`; add the backend identity/schema report if evidence is available.

## External side effects

Do not change live databases, secrets, auth settings, project IDs, deployment, or production. Do not push, create PRs, merge, or publish from this task. Return findings and locally verified repairs only. Leave the current branch and existing user changes intact.

## Deliverable

Return a concise evidence-based report: actual current branch/commit; local vs GitHub/Lovable/preview/production backend identity; what was inspected; tests with counts; confirmed defects and exact changes; TENANT-01 status; and exact manual owner actions required. Clearly separate local results from staging and production verification.
