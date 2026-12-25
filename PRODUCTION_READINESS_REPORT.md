# Production readiness — 2026-12-25

**Status: NOT approved for production.** Verified code repairs are prepared for a review PR; no merge or publish was performed. The owner's latest instruction defers accounts and requests GitHub delivery.

## Evidence

- Main base `5f74a919e2a600db9739f50ae808cb78a4328fb9`; working branch `codex/master-engineering-audit`.
- Local TypeScript/lint/tests/build checks are recorded in `audit/verification.json`; the separate tenant policy probe is a known failing security diagnostic.
- Prior local browser test completed the Arabic scripted tour and checked public navigation/narrow layout. Forty unauthenticated route/resource shells responded; this is not authenticated workflow validation.
- Actual Cloud catalog reads verified 28 RLS-enabled tables, all thirteen required structures missing, private case/assistant buckets, and the deficient live relationship function definitions.
- Cloud Secrets UI lists `APP_URL`, `LOVABLE_API_KEY` and `LOVABLE_CRON_SECRET`; values were not read. Managed Supabase service credentials were not exposed in that list, so runtime availability/identity was not proven. Locally service-role key, AI key and APP_URL remain absent.
- Latest observed Lovable GitHub sync cards showed unsuccessful/out-of-date preview builds, with zero free build credits. This does not establish their failure cause or the separate app AI balance. No successful hosted rebuild or exact published revision was verified.

## Release gates

| Finding / severity              | Cause                                                  | Action completed                                                 | Required before publish                                                                                                               |
| ------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| TENANT-01 / High                | Stale-link RLS crosses current university boundaries.  | App mitigation/tests; live function read; isolated reproduction. | Lovable-managed repair, integrity review and two-university direct-access denial tests.                                               |
| SCHEMA-01 / High                | Thirteen required structures absent.                   | Catalog validation and precise feature/status report.            | Managed staging schema + dependent workflow implementation/tests, or an explicitly limited release scope.                             |
| OPS-01 / High readiness blocker | Hosted revision/configuration not end-to-end verified. | Public source aliases retained; local builds pass.               | Verify canonical backend, runtime credentials, Auth redirects/email and a successful exact-revision preview build.                    |
| QA-01 / Medium                  | Accounts/API/voice/email journeys deferred.            | Unit/integration coverage and fake data prepared.                | Student/doctor/admin/platform-admin journeys, recovery/invitation inbox checks, attachment/storage and real bilingual AI calibration. |
| DEP-01 / Low                    | Production KaTeX advisory.                             | Fresh registry audit recorded.                                   | Compatible upgrade/render verification or explicit release risk review.                                                               |

## Canonical references, not permission to repoint

Lovable project: `a1476705-7bf8-4dc6-9921-8408fece312c`. Repository: `ahmadabutouq060-cmd/last-mile-web-publishing`. Public project-ID alias: `odmpbxolfqmbtgqosrqd`; backend host: `c--6ac61c7a-2648-4741-a411-f77246393399-prod.lovable.cloud`. Their differing identifier formats alone do not prove misconfiguration. No automatic repointing occurred.

## Remaining operator actions

GitHub PR #6 currently exposes only a **skipped Supabase Preview** check; no successful hosted preview or GitHub-run code CI was observed. That check links to Supabase project `egiopibzdkjbbxhwqyxt`, a different reference from the repository alias. This integration reference alone does not identify the app's runtime backend. Verify the integration and canonical runtime together; do not repoint either automatically. The passing code checks in this report were run locally.

1. Review the PR and its blocked release gates. Do not merge automatically.
2. Use Lovable's approved staging workflow to repair relationships/RLS and apply reviewed schema. Never run a competing duplicate-table plan from older documents.
3. When accounts are resumed, use real owner-controlled addresses and isolated university data. Reserved `.test` addresses were rejected; no account was created.
4. Verify hosted server configuration, exact APP_URL, Auth callback/reset redirects, email delivery and private storage as real roles.
5. Execute the real AI/voice/bilingual benchmark and faculty grading comparison; verify timeouts/retries and one retained final report.
6. Confirm the exact preview revision works, obtain explicit approval, publish through Lovable, then test the published revision. GitHub push/PR is not publication.
7. For Replit, build from source on its OS, supply Secrets and Auth origins; records/secrets do not migrate with code. Local Node build success is not a live Replit deployment test.
