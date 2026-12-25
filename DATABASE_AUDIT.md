# Database integrity audit — 2026-12-25

## Actual access

Read-only catalog SELECTs were executed through **Lovable Cloud → Database → Manage → SQL editor**, in project `a1476705-7bf8-4dc6-9921-8408fece312c`. This supersedes the earlier claim that no live schema was queried. No schema, policy, account, role, clinical record or stored object was modified. No secret values were retrieved.

Inspected `pg_class`, `pg_policies`, `pg_constraint`, `pg_index`, `information_schema.columns`, `pg_get_functiondef()` and `storage.buckets`. Repeatable SELECTs and observations are in `audit/`. Catalog reads do not establish role-based live behavioral correctness.

## Existing schema

All 28 generated-type public tables exist live; all 28 have RLS enabled and indexes. `case_search_vectors` has zero client policies and is server-only, not public. Table inventory is in `audit/source-inventory.json` and `audit/live-observations.json`.

Read columns/types, constraints, index counts and policy counts. Confirmed unique assessment per encounter, primary-key submission per encounter, case/exam composite key, unique user/role and university join code, group membership composite key, and unique handover/revision. Confirmed the case/university, exam/case, submission/encounter, assessment/encounter and adjustment/assessment foreign keys and relevant status/mode/language checks. Not every actor/user ID has a profile FK. Matching university relationships are not guaranteed by these existing keys.

A complete semantic equivalence proof of every query/constraint was not performed. Files under both restoration SQL and Drizzle are historical inputs; they are not evidence of an applied migration.

## Required structures: all thirteen confirmed missing live

`to_regclass('public.' || name)` returned false for each name below, including the view. Missing objects have no columns, FKs, indexes, uniqueness, RLS or live integration to verify.

| Structure                         | Current integration                                            |
| --------------------------------- | -------------------------------------------------------------- |
| `xp_rules`                        | Static defaults only.                                          |
| `level_thresholds`                | Static ten-level definitions.                                  |
| `xp_transactions`                 | Reconstructed XP; no persistent ledger.                        |
| `university_leaderboard_settings` | No persistent enable/privacy configuration.                    |
| `university_leaderboard_v`        | Formula card, no cross-student ranking query.                  |
| `supervisor_help_requests`        | No stored help workflow.                                       |
| `supervisor_help_responses`       | No response history/delivery.                                  |
| `daily_challenges`                | Existing assignments do not implement daily graded challenges. |
| `daily_challenge_attempts`        | No daily unique attempt/reward transaction.                    |
| `course_materials`                | No faculty material pipeline library.                          |
| `material_extraction_jobs`        | No extraction worker/deduplication lifecycle.                  |
| `source_passages`                 | No page/slide passage corpus.                                  |
| `case_source_references`          | No passage-to-generated-field provenance.                      |

Use the existing `DENTBRIDGE_LOVABLE_SCHEMA_UPGRADES.md` proposal. The older `LOVABLE-FOLLOW-UP.md` uses some alternative names; reconcile rather than creating both versions.

## Findings and required repair

| ID / severity                      | Root cause / affected objects                                                        | Action / verification                                                    | Remaining limit                                                             |
| ---------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| TENANT-01 / High                   | Live relationship functions omit current university equality for direct/group links. | Five app denial tests and offline stale-link reproduction.               | Direct RLS remains open; Lovable must repair and test it.                   |
| SCHEMA-01 / High readiness blocker | Thirteen documented structures absent from connected Cloud.                          | Actual catalog existence check; no duplicate tables created.             | Create via Lovable in staging, then implement dependent workflows.          |
| DATA-02 / Medium                   | Incomplete relationship FKs/invariants and nontransactional moves.                   | Active/same-university app write guards; membership lookup fails closed. | Atomic move/transfer and backfill compatibility need managed database work. |

Lovable repair acceptance criteria:

1. Require active caller/student, current doctor/student roles and equal current universities in non-platform-admin branches of `visible_student_ids()`. Keep deliberate global platform-admin access explicit.
2. Require active membership in an unarchived group in the caller's current university in `my_group_ids()`. Review every dependent profile/encounter/assignment/feedback policy.
3. Reject or reconcile mismatched links when assigning, grouping or moving users; preserve clinical history.
4. Verify a moved student's stale links using two isolated universities and direct authenticated Supabase reads, not only screens.
5. Apply the thirteen structures with reviewed FKs, unique reward/job keys, indexes, private buckets and answer-key restrictions, then regenerate contracts through Lovable.

`AGENTS.md` requires Lovable-managed schema work. No local migration/generated type was edited. Accounts were deferred by the owner; live role impersonation, writes and publication were not performed.
