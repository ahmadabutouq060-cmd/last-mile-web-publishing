# DENTBRIDGE — Security Audit (Phase 4)

## Summary

Code-level and isolated PostgreSQL RLS security controls are strong. **Zero** server secrets or service-role keys are exposed in `src/` or `.env`. All 73 server functions enforce authentication middleware. Live 2-university staging verification remains pending Lovable Cloud access.

## Controls Verified

1. **Server Function Authorization**: **73 / 73** `createServerFn` handlers in `src/lib/dentbridge.functions.ts` use `.middleware([requireAccount])` or `.middleware([requireSupabaseAuth])`.
2. **Role & University Enforcement (`src/lib/account.server.ts`)**:
   - `loadAccount` verifies `auth.getUser()`, matching `userId`, and `email_confirmed_at` before provisioning or loading roles.
   - `assertActive` / `requireUniversity` fail closed for suspended accounts or accounts without a university.
   - `requireClinician`, `requireAdmin`, and `requireSuperAdmin` execute RPC role checks (`is_clinician`, `has_role`, `is_super_admin`) as the caller before privileged operations.
3. **Secret Hygiene & `.env`**:
   - Tracked `.env` contains **only public/publishable client identifiers**: `SUPABASE_PROJECT_ID`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `VITE_SUPABASE_PROJECT_ID`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_URL` (intentionally added in `8186805` for Lovable builds).
   - Zero occurrences of `SUPABASE_SERVICE_ROLE_KEY`, `LOVABLE_API_KEY`, `VITE_*SECRET*`, or `VITE_*SERVICE_ROLE*` in `src/`.
4. **Private Storage & Attachments (`src/lib/assistant-attachments.server.ts`, `src/lib/case-readiness.ts`)**:
   - `studyInput` uses caller-scoped `ctx.supabase.storage.download()` only (no admin client, external URLs, or public links), checks MIME/magic bytes (`attachmentBytesMatch`), enforces de-identification confirmation, and verifies assistant reply ownership against `study_assistant_replies`.
   - `uploadCaseImage` (`d3887e6`) rejects SVG/empty/oversized files (`> 8 MB`) and stores immutable images without issuing transferable signed links.
5. **Isolated PostgreSQL RLS Test (`src/test/selected-security-policies.test.ts`)**:
   - **8/8 tests passed** in WASM PostgreSQL (`@electric-sql/pglite@0.3.16`) verifying migration `0003_fix_selected_access_and_assistant_findings.sql`.
6. **AI Answer-Key Protection & Prompt-Injection Defense**:
   - `patientTurn` selects approved doctor fact IDs only; AI cannot invent clinical sentences or reveal hidden diagnoses/rubrics.
   - `studyAssistant` (Denti) has no access to cases, answer keys, rubrics, or scores, and treats all user/attachment content as untrusted data.

## Findings & Remaining Limitations

| Severity              | Finding                                                                                                                        | Status                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| **High (External)**   | Live 2-university staging RLS testing (`U1`/`U2`, `D1`/`D2`, `S1`/`S2`) has not been executed against hosted Supabase.         | Blocked on Lovable Cloud staging credentials |
| **Medium (External)** | `SUPABASE_SERVICE_ROLE_KEY`, `LOVABLE_API_KEY`, and `APP_URL` must be verified in Lovable Cloud Secrets (not present locally). | Owner action required                        |
| **Low**               | Transitive `npm audit --omit=dev` notices in `@streamdown/mermaid` -> `mermaid` -> `katex` (previously documented).            | Review before major bump                     |
