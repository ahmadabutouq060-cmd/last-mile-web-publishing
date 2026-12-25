# DENTBRIDGE — Production Release Checklist

**Do NOT publish to production until every item below is checked in Lovable Cloud staging.**

- [x] Reconcile `origin/main` (`de6f21b`) and all development branches on `codex/master-integration`.
- [x] `npm run lint` passes with **0 errors**.
- [x] `npx tsc --noEmit` passes with **0 errors**.
- [x] `npm test` passes (**40/40 files, 239 passed, 1 skipped**).
- [x] `npm run build` passes.
- [x] Prepare & offline-validate `docs/TENANT_01_RLS_REPAIR.sql`.
- [x] Prepare & offline-validate `docs/LOVABLE_CLOUD_ADDITIVE_SCHEMA.sql` (13 structures).
- [ ] **Owner review & merge** PR from `codex/master-integration` into `main` (do not merge PR #6 revert branch).
- [ ] **Resolve Supabase backend identity**: confirm canonical Lovable project `a1476705-7bf8-4dc6-9921-8408fece312c` & backend `odmpbxolfqmbtgqosrqd` vs GitHub Supabase Preview ref `egiopibzdkjbbxhwqyxt` (`PRODUCTION_READINESS_REPORT.md`).
- [ ] **Apply `docs/TENANT_01_RLS_REPAIR.sql`** in Lovable Cloud staging and verify direct RLS denial with two real test universities (`U1`/`U2`).
- [ ] **Apply `docs/LOVABLE_CLOUD_ADDITIVE_SCHEMA.sql`** in Lovable Cloud staging and wire persistent handlers/UI for Supervisor Help, Daily Challenges, and PDF/DOCX/PPTX extraction.
- [ ] **Verify Cloud Secrets**: `APP_URL`, `LOVABLE_API_KEY`, `LOVABLE_CRON_SECRET`, managed `SUPABASE_SERVICE_ROLE_KEY`, Auth SMTP/email provider, and `/auth/callback` + `/reset-password` redirects.
- [ ] **Run live authenticated smoke test** (Admin, Doctor, Student, AI patient, Denti, voice, attachments, case approval).
- [ ] **Explicit owner approval & publish** through Lovable Cloud, then smoke-test the live URL.
