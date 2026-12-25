# DENTBRIDGE — Database & Data Integrity Audit (Phase 4)

> **Governance (`AGENTS.md`)**: Schema changes and migrations are managed exclusively by **Lovable Cloud**. No manual edits were made to `supabase/migrations/` or `drizzle/`.

## Live Database Access Status

- Live Lovable Cloud / Supabase database credentials (`SUPABASE_SERVICE_ROLE_KEY`) and MCP database tooling are **not connected** in this environment.
- Therefore, **no live production or staging database was directly queried or modified**. All observations below are derived from `src/integrations/supabase/types.ts`, `drizzle/migrations/`, and isolated WASM PostgreSQL RLS tests (`src/test/selected-security-policies.test.ts`).

## Existing Tables Verified in Generated Types (`src/integrations/supabase/types.ts`)

All 28 existing tables remain intact and reused:

- `assessment_adjustments`, `assessment_results`, `assignments`, `audit_logs`, `case_approvals`, `case_search_vectors`, `clinical_cases`, `clinical_group_members`, `clinical_groups`, `clinical_keys`, `doctor_settings`, `doctor_students`, `encounter_actions`, `encounter_messages`, `encounter_submissions`, `encounters`, `examinations`, `handover_summaries`, `handover_summary_revisions`, `patient_facts`, `platform_settings`, `profiles`, `role_history`, `role_invitations`, `student_feedback`, `study_assistant_replies`, `universities`, `user_roles`.

## Existing Drizzle Migrations on Repo

- `0000_restore_dentbridge_source.sql`
- `0001_restore_case_symptom_search.sql`
- `0002_restore_private_assistant_attachments.sql`
- `0003_fix_selected_access_and_assistant_findings.sql` (verified with 8/8 PGlite RLS tests)
- `0004_keep_specialty_preferences_private.sql`
- `0005_restrict_assistant_reply_writes.sql`

## Required Additive Structures (NOT Yet Present in Generated Types / Live DB Unverified)

Full column definitions, foreign keys, `UNIQUE` constraints, indexes, and RLS policies are documented in `DENTBRIDGE_LOVABLE_SCHEMA_UPGRADES.md`:

| Domain             | Structure                         | Status in `types.ts` | Integration Status                                           |
| ------------------ | --------------------------------- | -------------------- | ------------------------------------------------------------ |
| Gamification       | `xp_rules`                        | Missing              | App uses `DEFAULT_XP_RULES` in `src/lib/xp.ts`               |
| Gamification       | `level_thresholds`                | Missing              | App uses `DEFAULT_LEVEL_THRESHOLDS` (levels 1–10)            |
| Gamification       | `xp_transactions`                 | Missing              | App computes deterministic duplicate-free ledger server-side |
| Gamification       | `university_leaderboard_settings` | Missing              | Spec ready; cross-student ranking blocked on DB              |
| Gamification       | `university_leaderboard_v`        | Missing              | Spec ready; privacy-safe view blocked on DB                  |
| Supervisor Support | `supervisor_help_requests`        | Missing              | Spec ready; awaiting Lovable Cloud staging migration         |
| Supervisor Support | `supervisor_help_responses`       | Missing              | Spec ready; awaiting Lovable Cloud staging migration         |
| Daily Challenges   | `daily_challenges`                | Missing              | Spec ready; awaiting Lovable Cloud staging migration         |
| Daily Challenges   | `daily_challenge_attempts`        | Missing              | Spec ready; awaiting Lovable Cloud staging migration         |
| Material Pipeline  | `course_materials`                | Missing              | Spec ready; awaiting Lovable Cloud staging migration         |
| Material Pipeline  | `material_extraction_jobs`        | Missing              | Spec ready; awaiting Lovable Cloud staging migration         |
| Material Pipeline  | `source_passages`                 | Missing              | Spec ready; awaiting Lovable Cloud staging migration         |
| Material Pipeline  | `case_source_references`          | Missing              | Spec ready; awaiting Lovable Cloud staging migration         |

## Remaining Verification Action

Apply the 13 additive structures via **Lovable Cloud** in **staging first**, then verify with the 2-university test matrix (`U1`/`U2`, `D1`/`D2`, `S1`/`S2`) documented in `DENTBRIDGE_LOVABLE_SCHEMA_UPGRADES.md`.
