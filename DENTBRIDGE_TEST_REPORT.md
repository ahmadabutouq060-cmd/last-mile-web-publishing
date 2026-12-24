# DENTBRIDGE test report

**Run date:** 2026-12-24  
**Source under test:** private-repository worktree based on `101fb1ff3a235859c1472ffd4f64372c39e52b7c`, with local dashboard/Dinti changes.  
**Environment:** Windows local worktree; AI and database behavior in unit tests is mocked.

| Command | Result |
| --- | --- |
| `npm test` | PASS — 23 files, 134 tests. |
| `npx tsc --noEmit` | PASS. |
| `npx eslint <changed files> --quiet` | PASS. |
| `npx prettier --check <changed files>` | PASS. |
| `npm run lint -- --quiet` | FAIL — 1,237 existing Prettier style issues across unchanged files in this source branch. The changed files pass targeted lint. |
| `npm run build -- --logLevel error` | PASS — Nitro emitted its non-blocking `inlineDynamicImports` warning. |

These checks do not verify hosted authentication, RLS, Storage, email delivery, clinical correctness, or production data.

