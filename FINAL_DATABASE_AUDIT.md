# DENTBRIDGE — Final Database Audit

> Per `AGENTS.md`, schema and migration changes are applied **exclusively via Lovable Cloud**. No files in `supabase/migrations/` or `drizzle/` were modified.

## Verified Existing Live State (`audit/live-observations.json`, 2026-12-25)

- **28 existing public tables**, **28/28 RLS enabled**.
- **2 private Storage buckets**: `case-media`, `assistant-attachments`.
- **2 live helper functions inspected**: `my_group_ids`, `visible_student_ids` — confirmed missing current university equality (**TENANT-01**).
- **0 client policies** on `case_search_vectors` (server/service-role only).

## Confirmed Missing Structures (All 13)

`xp_rules`, `level_thresholds`, `xp_transactions`, `university_leaderboard_settings`, `university_leaderboard_v`, `supervisor_help_requests`, `supervisor_help_responses`, `daily_challenges`, `daily_challenge_attempts`, `course_materials`, `material_extraction_jobs`, `source_passages`, `case_source_references`.

## Ready-to-Apply Validated SQL Proposals (NOT Applied to Live DB)

1. **`docs/TENANT_01_RLS_REPAIR.sql`** — **Apply FIRST** in staging. Validated in isolated 2-university PGlite (`src/test/tenant-01-repair-proposal.test.ts`: **1/1 passed**, `1 leaked row → 0 leaked rows`).
2. **`docs/LOVABLE_CLOUD_ADDITIVE_SCHEMA.sql`** — Idempotent (`IF NOT EXISTS`), additive-only 13-structure schema preserving all 28 existing tables, IDs, and data. Validated in isolated 2-university PGlite (`src/test/additive-schema-proposal.test.ts`: **5/5 passed**).
