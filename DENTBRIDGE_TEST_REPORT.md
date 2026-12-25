# DENTBRIDGE test report

**Run date:** 2026-12-25

**Source:** `codex/dashboard-reliability`, latest changes on the open PR branch.

**Environment:** Windows local checkout; no hosted AI, database, Storage or email request was made.

| Command                                                | Result                                                                                                                                                                 |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`                                             | PASS — 25 test files, 150 tests after the independent review regressions were added.                                                                                   |
| `npx tsc --noEmit`                                     | PASS.                                                                                                                                                                  |
| Targeted ESLint on changed TypeScript files            | PASS.                                                                                                                                                                  |
| Targeted Prettier check on changed source and Markdown | PASS.                                                                                                                                                                  |
| `npm run lint -- --quiet`                              | PASS. ESLint's non-format rules remain enabled for generated integrations; the generated AI `.cts` contract is excluded because the TypeScript parser cannot parse it. |
| `npx prettier --check .`                               | PASS. Generated Supabase and AI gateway files are excluded from manual formatting.                                                                                     |
| `npm run typecheck`                                    | NOT DEFINED in `package.json`; direct `npx tsc --noEmit` passed.                                                                                                       |
| `npm run format:check`                                 | NOT DEFINED in `package.json`; direct full-repository `npx prettier --check .` passed.                                                                                 |
| `npm run build -- --logLevel error`                    | PASS — Nitro produced the Cloudflare build. Existing warning: `inlineDynamicImports` is ignored while code splitting is enabled.                                       |
| `npm audit --omit=dev`                                 | BLOCKED — npm requires `package-lock.json`; this repository uses `bun.lock`. No lockfile or dependencies were changed.                                                 |

The full Vitest suite includes invitation-origin validation for development and hosted modes, prompt-injection boundaries, Arabic guidance, provider failures, and answer-key-payload checks. Provider and database behavior in unit tests is mocked. No Playwright suite is configured. These results do not verify hosted authentication, invitation delivery, RLS, Storage policies, cross-university access, AI output quality, or clinical accuracy. Generated files remain unformatted by hand, as required by `AGENTS.md`.

## Known release blockers

- No authorized student, doctor and university-admin staging credentials or two-university staging tenant were available.
- Lovable-hosted secret status and Supabase Auth email delivery status are unknown. Local names-only inspection found `SUPABASE_SERVICE_ROLE_KEY`, `APP_URL` and `LOVABLE_API_KEY` missing.
- The course document ingestion pipeline, approved-resource retrieval for Dinti, durable image/source provenance and radiograph annotation assessment are not implemented in the app. Database and Storage work is only a Lovable proposal.
- No production database changes or deployments were performed.
