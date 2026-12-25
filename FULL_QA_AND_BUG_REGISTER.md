# DENTBRIDGE — Full Platform QA Audit & Bug Register

- **Repository**: `https://github.com/ahmadabutouq060-cmd/last-mile-web-publishing.git`
- **Base `origin/main` SHA**: `e53bea5` (includes PR #1, PR #2, PR #3, Lovable commit `d3887e6`, and PR #4)
- **Working branch**: `codex/full-qa-fixes`
- **Date**: 2026-12-25 (UTC+3)

## 1. Executive Summary

All existing application code, server functions (73/73 middleware-protected), isolated PostgreSQL RLS tests (8/8), unit/integration tests (32/32 files, 182/182 tests), TypeScript (`0` errors), ESLint (`0` errors), production build, and live SSR HTTP smoke tests across **23 routes and static assets** passed.

This QA pass uncovered and fixed **4 real, user-visible bugs** on `main` (`e53bea5`): a global `/favicon.png` 404, 19+ corrupted Unicode `?` punctuation characters across 4 live screens, an unguarded `Number(a.score ?? 0)` path in `computeStudentXp()`, and a stale branch reference in `README.md`.

**Live authenticated multi-tenant simulation (Admin/Doctor/Student) & Chrome visual E2E remain unexecuted** due to missing staging Supabase/Lovable Cloud credentials and Chrome DevTools remote debugging not being enabled on the host.

## 2. GitHub Code Audit

- Confirmed `origin/main` is at `e53bea5` (`Merge pull request #4 from ahmadabutouq060-cmd/codex/phase-4-full-audit`).
- Confirmed **73/73** server functions in `src/lib/dentbridge.functions.ts` enforce `.middleware([requireAccount])` or `.middleware([requireSupabaseAuth])`.
- Zero occurrences of `eval()`, `new Function`, `innerHTML`, `outerHTML`, `document.write`, `SUPABASE_SERVICE_ROLE_KEY`, or `LOVABLE_API_KEY` in `src/`.
- Confirmed `npm run preview` (`vite preview`) fails locally with `ERR_MODULE_NOT_FOUND: dist/server/server.js` because Nitro outputs to `.output/server/` (documented in Bug Register below).

## 3. Real User Testing Report (What Was & Was Not Executed)

| Role / Flow                                                                                                                                                                        | Tested?                        | Evidence / Blocker                                                                                                                                                                                                                       |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public & Unauthenticated Routes (`/`, `/demo`, `/login`, `/support`, `/privacy`, `/terms`, `/reset-password`)                                                                      | **Yes (HTTP SSR)**             | All returned **HTTP 200** on `vite dev` (`127.0.0.1:4174`).                                                                                                                                                                              |
| Protected Route Shells (`/dashboard`, `/cases`, `/progress`, `/achievements`, `/assessments`, `/assistant`, `/history`, `/profile`, `/doctor`, `/university`, `/admin`, `/review`) | **Yes (HTTP SSR)**             | All returned **HTTP 200**; no 500s or crash boundaries.                                                                                                                                                                                  |
| Static Assets (`/favicon.svg`, `/favicon.ico`, `/denti-mascot.svg`, `/cases/db-endo-001.svg`)                                                                                      | **Yes (HTTP)**                 | All returned **HTTP 200**.                                                                                                                                                                                                               |
| Interactive Chrome Browser E2E                                                                                                                                                     | **Blocked**                    | Chrome remote debugging (`DevToolsActivePort`) is not enabled on host.                                                                                                                                                                   |
| Authenticated University Admin / Doctor 1 & 2 / Student 1–3 Flows                                                                                                                  | **Blocked (no staging creds)** | `SUPABASE_SERVICE_ROLE_KEY`, `LOVABLE_API_KEY`, and isolated staging test accounts are not available in this workspace.                                                                                                                  |
| Live Virtual Patient & Denti AI Calls                                                                                                                                              | **Unit-tested only**           | `patient-grounding.test.ts` (12/12), `patient-turn.test.ts` (7/7), `clinical-integrity.test.ts` (16/16), `assistant-attachments.test.ts` (5/5), `assistant-trusted-replies.test.ts` (5/5). Live gateway calls require `LOVABLE_API_KEY`. |

## 4. Database & Security Report

- **28 existing tables** verified in `src/integrations/supabase/types.ts`; **0** duplicate tables introduced.
- **RLS unit verification**: `src/test/selected-security-policies.test.ts` (**8/8 passed**) in isolated WASM PostgreSQL (`@electric-sql/pglite@0.3.16`).
- **`.env` hygiene**: Contains only public/publishable client identifiers (`SUPABASE_PROJECT_ID`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `VITE_SUPABASE_PROJECT_ID`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_URL`).
- **13 additive tables/views still pending Lovable Cloud staging migration**: documented in `DENTBRIDGE_LOVABLE_SCHEMA_UPGRADES.md`.

## 5. Bug Register

| ID        | Description                                                                                                                                                                                                      | Severity          | Affected Role             | Steps to Reproduce                                                         | Root Cause                                                                                                                                                                                                                                           | Fix Applied                                                                                                      | Retest Result                                                                                      |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| **QA-01** | Every page requested nonexistent `/favicon.png` (404)                                                                                                                                                            | **Medium**        | All users                 | Load `/`, `/demo`, or `/login` and inspect `<link rel="icon">`             | `src/routes/__root.tsx:111` pointed to `/favicon.png`, while `public/` only contains `favicon.svg` and `favicon.ico`                                                                                                                                 | Switched to `/favicon.svg` (`image/svg+xml`) with `/favicon.ico` alternate                                       | **Fixed & Verified** (`ui-integrity.test.ts` + HTTP 200 SSR check: `badFav=False`, `goodFav=True`) |
| **QA-02** | Corrupted Unicode `?` punctuation in live UI (`2?3 seconds`, `2?3 mm`, `only ? no`, `visual ? not`, `case ? scripted`, `Listening? press`, `\n? `, `Writing the draft?`, `Excellence ? Cracking`, `208:503?514`) | **Medium**        | Students, Doctors, Public | Open `/demo`, `/cases/$id`, active encounter interview, or AI draft dialog | Earlier encoding conversion replaced `–`, `—`, `…`, `•`, `“`, `”` with literal `?`                                                                                                                                                                   | Restored proper Unicode typography in `demo.tsx`, `cases.$id.tsx`, `interview.tsx`, `review/index.tsx`           | **Fixed & Verified** (`ui-integrity.test.ts` + HTTP SSR check: `corruptDemo=False`)                |
| **QA-03** | `computeStudentXp()` used `Number(a.score ?? 0)` instead of `assessmentScore(a.score)`                                                                                                                           | **Low**           | Students / XP             | Pass malformed string score or `NaN`/`Infinity` into `computeStudentXp()`  | Missed guard when `assessmentScore()` was added in `d3887e6`                                                                                                                                                                                         | Filtered & parsed via `assessmentScore(a.score)` in `src/lib/xp.ts`                                              | **Fixed & Verified** (`xp-and-progress.test.ts` 6/6)                                               |
| **QA-04** | `README.md` listed obsolete working branch `codex/dashboard-reliability`                                                                                                                                         | **Low**           | Developers                | Read `README.md`                                                           | Stale documentation after PR #1–#4 merges                                                                                                                                                                                                            | Updated to `main` (and current branch note)                                                                      | **Fixed & Verified**                                                                               |
| **QA-05** | `npm run preview` (`vite preview`) returns HTTP 500 on all routes                                                                                                                                                | **Low (Tooling)** | Developers                | Run `npm run build` then `npx vite preview` and request `/`                | TanStack Start preview plugin looks for `dist/server/server.js`, whereas Nitro 3 (`cloudflare-module`) outputs to `.output/server/index.mjs`; `npx nitro preview` calls `spawn("npx", ...)` (fails on Windows with `ENOENT` and requires `wrangler`) | **Documented (Safe)** — use `vite dev` locally, or `npx wrangler --cwd .output dev` when `wrangler` is installed | **Verified root cause**                                                                            |

## 6. Feature Completion Matrix

| Feature                                             | Exists in UI         | Backend Exists      | Database Exists                                                                                           | Tested                             | Status                                        |
| --------------------------------------------------- | -------------------- | ------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------- | --------------------------------------------- |
| Auth, Verification, Password Reset, Invitations     | Yes                  | Yes                 | Yes                                                                                                       | Unit + HTTP SSR                    | Implemented (hosted SMTP unverified)          |
| University Admin Dashboard                          | Yes                  | Yes                 | Yes                                                                                                       | Unit + HTTP SSR                    | Implemented (live tenant test blocked)        |
| Doctor Dashboard & Case Approval Gate               | Yes                  | Yes                 | Yes                                                                                                       | Unit + HTTP SSR                    | Implemented                                   |
| Virtual Patient (`patientTurn`)                     | Yes                  | Yes                 | Yes                                                                                                       | Unit (12/12, 7/7)                  | Implemented (live AI needs `LOVABLE_API_KEY`) |
| Structured Clinical Examinations                    | Yes                  | Yes                 | Yes                                                                                                       | Unit                               | Implemented                                   |
| Post-Encounter Assessment & Safety Alerts           | Yes                  | Yes                 | Yes                                                                                                       | Unit                               | Implemented                                   |
| Conversation Replay & Linked Feedback               | Yes                  | Yes                 | Yes                                                                                                       | Unit (`replay-and-skills.test.ts`) | Implemented                                   |
| Voice STT/TTS in Composer                           | Yes                  | Yes (modular)       | N/A                                                                                                       | Code + Build                       | Requires `LOVABLE_API_KEY`                    |
| Denti AI Companion (5 modes, 4 levels, attachments) | Yes                  | Yes                 | Yes (`study_assistant_replies`)                                                                           | Unit (5/5, 5/5)                    | Requires `LOVABLE_API_KEY`                    |
| Student Progress & `My Clinical Cases`              | Yes                  | Yes                 | Reuses `encounters`/`assessment_results`                                                                  | Unit                               | Implemented                                   |
| XP, Levels (1–10), Badges & Ranking Formula         | Yes                  | Server-computed     | **Pending** (`xp_rules`, `level_thresholds`, `xp_transactions`, `university_leaderboard_*`)               | Unit (6/6)                         | Partially implemented (DB-pending)            |
| Supervisor Help Requests                            | No                   | No                  | **Pending** (`supervisor_help_*`)                                                                         | No                                 | Not implemented (spec ready)                  |
| Daily Challenges                                    | Existing `WorkBoard` | Existing challenges | **Pending** (`daily_challenges*`)                                                                         | No                                 | Partially implemented (spec ready)            |
| PDF/DOCX/PPTX Material-to-Case Pipeline             | No                   | No                  | **Pending** (`course_materials`, `material_extraction_jobs`, `source_passages`, `case_source_references`) | No                                 | Not implemented (spec ready)                  |

## 7. Test Evidence

- `npm run lint`: **PASS** (`0 errors`, `28 pre-existing warnings`, `LINT_EXIT=0`).
- `npx tsc --noEmit`: **PASS** (`0 errors`, `TSC_EXIT=0`).
- `npm test`: **PASS** (`32/32 test files`, `182/182 tests`, `TEST_EXIT=0`), including:
  - `src/test/selected-security-policies.test.ts` (**8/8 passed**)
  - `src/test/ui-integrity.test.ts` (**2/2 passed**)
  - `src/test/xp-and-progress.test.ts` (**6/6 passed**)
  - `src/test/case-image-upload.test.ts` (**3/3 passed**)
  - `src/test/submission-recovery.test.ts` (**5/5 passed**)
- `npm run build`: **PASS** (`✓ built in 6.26s`, `BUILD_EXIT=0`).
- Live SSR HTTP smoke test (`http://127.0.0.1:4174`): **23/23 routes & assets returned HTTP 200**.

## 8. Deployment Readiness

**Not yet cleared for blind production publishing.** Codebase quality is verified clean, but live publishing requires resolving:

1. Verify Lovable project `a1476705-7bf8-4dc6-9921-8408fece312c` and backend `odmpbxolfqmbtgqosrqd`.
2. Confirm server-only secrets (`SUPABASE_SERVICE_ROLE_KEY`, `LOVABLE_API_KEY`, `APP_URL`) and Supabase Auth email/redirect URLs (`/auth/callback`, `/reset-password`).
3. Apply the 13 additive tables/views/RLS policies in **staging first**, and run the 2-university live test matrix (`U1`/`U2`, `D1`/`D2`, `S1`/`S2`).
4. Run authenticated browser E2E checks against staging before publishing.

## 9. Remaining Work

- Apply the additive schema spec (`DENTBRIDGE_LOVABLE_SCHEMA_UPGRADES.md`) in Lovable Cloud staging.
- Implement server/UI flows for **Supervisor Help Requests**, **Daily Challenges**, and **Material-to-Case extraction** once staging tables exist.
- Optional: fix `npm run preview` (`QA-05`) to serve `.output/` via Nitro preview instead of `vite preview`.
