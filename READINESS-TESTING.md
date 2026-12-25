> Current master-audit status: see PRODUCTION_READINESS_REPORT.md. Code checks pass; the standalone tenant-policy probe fails and blocks release. Account creation is deferred.

# Readiness verification — 2026-12-25

Base: team `main` at `5f74a91`. Repairs are on `codex/master-engineering-audit`, separate from the old readiness checkout. Existing XP, Denti, starter cases, replay, access fixes, migrations, generated contracts and public connection settings are retained.

## Verified locally

- TypeScript: pass.
- ESLint `--quiet`: pass (this checks errors; it does not claim zero warnings).
- Prettier: pass.
- Vitest: 38 files, 233 passed, 1 skipped live AI benchmark.
- Default Lovable/Cloudflare build: pass.
- Explicit Node/Replit build: pass. Actual Replit hosting has not been exercised.
- Forty unauthenticated route/resource shells responded successfully on the local Node build. This does not test signed-in workflows.
- Browser: English landing, Arabic switch, Arabic scripted demo through debrief, translated examination controls, narrow viewport. The visitor demo has no model call or saved grade.
- Mock export: five existing bilingual private teaching drafts, two account definitions, twelve scenarios. No real records or passwords.
- QA account seeder: dry-run pass. Live provisioning has not run.

## Repairs

- Review proposed patient fact IDs for relevance to the actual question, retaining approved wording.
- Independently judge checklist evidence twice, bind credit to real student statements, take the lower supported verdict and flag differences for doctor review. This adds latency/cost; it is not two independent clinical experts.
- Add a 120-second timeout per structured AI request and keep recoverable failures visible.
- Preserve unavailable examination status on repeat; report storage/query errors instead of presenting them as clinical findings.
- Recheck interview language and live case state after long AI work; retain final answers on report failures.
- Validate image headers and generated PNG output; preserve the team's private object-URL upload previews.
- Prevent asynchronous portrait/exam uploads from overwriting newer editor fields.
- Correct demo labels/typography, the team’s SVG/ICO favicon repair, and formatting errors. Existing team styling and feature scope are retained.

## Live blockers and remaining checks

The local environment lacks `SUPABASE_SERVICE_ROLE_KEY`, `LOVABLE_API_KEY`, and `APP_URL`. The authenticated Lovable editor is accessible, but its latest GitHub sync cards show **Build unsuccessful / Preview is out of date**. Build credits show zero. These observations do not establish the cause of the build failure or the app's separate AI credit balance.

No new student/doctor accounts have been created. The Cloud Users dialog supports creating confirmed users, but entering a new password must be completed by the user in the browser. Test-only roles and university assignments must then be configured, followed by sign-in and workflow testing.

Still unverified: current hosted revision, account provisioning, same-university student/doctor journey, two-university live isolation, real AI accuracy/latency/cost, Denti attachment handling against live storage, transcription/playback, email/reset/invitation delivery, persistent records after refresh, and actual Replit deployment. Read-only live catalog queries subsequently confirmed that all thirteen proposed structures are missing. No schema was applied. See DATABASE_AUDIT.md and SECURITY_AUDIT.md for the unresolved stale-university RLS blocker.

No publication, production schema change, live grade creation, role mutation, or GitHub main merge was performed by this readiness work. Local passing tests are not a claim of a defect-free or clinically validated production system.

## Repeat local checks

Use Node 24 and the existing `bun.lock`:

```sh
bun install --frozen-lockfile
npm run typecheck
npm run lint -- --quiet
npm run format:check
npm test
npm run build
npm run build:replit
npm run check:config
```

Configuration checks show presence only. Do not paste keys into chat or commit them. `VITE_*` values are public. Keep private values in server Secrets or an ignored `.env.local`. Do not replace the team's public `.env` with the blank template.

## Fictional mock data and QA accounts

```sh
node scripts/export-test-data.mjs
node scripts/seed-test-workspace.mjs
```

The first command writes private faculty fixtures to `test-data/mock-data.json`; keep this directory outside `public/`. The second is a dry run and creates nothing.

Accounts were deferred by the owner. When resumed, supply distinct real owner-controlled addresses through `TEST_STUDENT_EMAIL` and `TEST_DOCTOR_EMAIL`; Cloud rejected the earlier reserved `.test` suggestions. No account was created. The existing five starter cases remain drafts with unverified sources. Use the doctor's existing starter-case creation action, then faculty review. No completion records or purported real AI grades are seeded.

If provisioning through the server utility, privately configure:

- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for the intended backend.
- `TEST_UNIVERSITY_ID` for an existing clearly named testing university.
- `TEST_STUDENT_EMAIL` and `TEST_DOCTOR_EMAIL` for real owner-controlled addresses.
- Distinct `TEST_STUDENT_PASSWORD` and `TEST_DOCTOR_PASSWORD`, each at least 16 characters.

Then run `node scripts/seed-test-workspace.mjs --apply`. It preflights both identities, refuses to change an unmarked existing account, does not reset an existing QA password, creates confirmed QA accounts and profiles, assigns the doctor role/settings, links the student, and records an audit entry. The database operations are not one transaction: a failure may leave partial test setup; inspect the reported step and rerun after fixing the cause. Its apply path is supplied for the authorized test setup but has not been live-tested here. Do not run it against an unrelated backend.

## Replit

`.replit` runs the dev server on `0.0.0.0:3000`. Production commands are `npm run build:replit` and `npm run start:replit`, using Nitro's Node target without changing the default Lovable target. Keep Node current (validated locally with Node 24).

Import the reviewed source through GitHub. Configure private variables in Replit Secrets, verify the same intended backend, and update permitted Auth callback/reset URLs for the Replit origin. A code import does not transfer Supabase records or secrets. Verify that Lovable Gateway credentials may be used by the imported runtime before expecting live AI.

Official reference: [Replit provider imports](https://docs.replit.com/build/import-from-providers). The configuration and build were checked locally; a live import and hosted smoke test are still required.
