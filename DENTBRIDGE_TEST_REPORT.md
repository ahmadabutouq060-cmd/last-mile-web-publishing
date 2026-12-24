# DENTBRIDGE test report

**Run date:** 2026-12-24

**Source:** `codex/dashboard-reliability`, starting at `01ee8fe86867022bc11ec46116f4e46c58ed8076`.

**Environment:** Windows local checkout; no hosted AI, database, Storage or email request was made.

| Command                                                | Result                                                                                                                           |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`                                             | PASS — 25 test files, 150 tests after the independent review regressions were added.                                             |
| `npx tsc --noEmit`                                     | PASS.                                                                                                                            |
| Targeted ESLint on changed TypeScript files            | PASS.                                                                                                                            |
| Targeted Prettier check on changed source and Markdown | PASS.                                                                                                                            |
| `npm run lint -- --quiet`                              | FAIL — 1,237 existing Prettier errors across legacy/generated files. The changed TypeScript files pass targeted ESLint.          |
| `npx prettier --check .`                               | FAIL — 12 files need formatting, including generated Supabase/AI files and unchanged repository files.                           |
| `npm run typecheck`                                    | NOT DEFINED in `package.json`; direct `npx tsc --noEmit` passed.                                                                 |
| `npm run format:check`                                 | NOT DEFINED in `package.json`; direct full-repository `npx prettier --check .` ran and reported 12 files.                        |
| `npm run build -- --logLevel error`                    | PASS — Nitro produced the Cloudflare build. Existing warning: `inlineDynamicImports` is ignored while code splitting is enabled. |

The full Vitest suite includes invitation-origin validation for development and hosted modes, prompt-injection boundaries, Arabic guidance, provider failures, and answer-key-payload checks. Provider and database behavior in unit tests is mocked. No Playwright suite is configured. These results do not verify hosted authentication, invitation delivery, RLS, Storage policies, cross-university access, AI output quality, or clinical accuracy.

## Known release blockers

- No authorized student, doctor and university-admin staging credentials or two-university staging tenant were available.
- Lovable-hosted secret status and Supabase Auth email delivery status are unknown. Local names-only inspection found `SUPABASE_SERVICE_ROLE_KEY`, `APP_URL` and `LOVABLE_API_KEY` missing.
- The course document ingestion pipeline, approved-resource retrieval for Dinti, durable image/source provenance and radiograph annotation assessment are not implemented in the app. Database and Storage work is only a Lovable proposal.
- No production database changes or deployments were performed.
