# DENTBRIDGE test report

**Run date:** 2026-12-24  
**Source under test:** `codex/dashboard-reliability`, based on private `main` revision `101fb1ff3a235859c1472ffd4f64372c39e52b7c`.

**Environment:** Windows local worktree; hosted AI, Storage and database services were not called.

| Command                                | Result                                                                                                    |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `npm test`                             | PASS — 23 files, 135 tests.                                                                               |
| `npx tsc --noEmit`                     | PASS.                                                                                                     |
| `npx eslint <changed files> --quiet`   | PASS.                                                                                                     |
| `npx prettier --check <changed files>` | PASS.                                                                                                     |
| `npm run lint -- --quiet`              | FAIL — 1,237 Prettier errors across legacy files in this source branch. Changed files pass targeted lint. |
| `npx prettier --check .`               | FAIL — 19 files need formatting, including unchanged generated and source files.                          |
| `npm run typecheck`                    | NOT AVAILABLE — no `typecheck` script is defined; direct TypeScript check passed.                         |
| `npm run format:check`                 | NOT AVAILABLE — no `format:check` script is defined; direct Prettier check on changed files passed.       |
| `npm run build -- --logLevel error`    | PASS — Nitro emitted its non-blocking `inlineDynamicImports` warning.                                     |

Publication readiness now requires a fictional patient portrait and at least one doctor-reviewed case image. The portrait generation endpoint and private Storage write are implemented, but could not be exercised without making a hosted AI call. Tests do not verify hosted authentication, RLS, Storage, invitation email, generated-image quality, clinical accuracy or production data.
