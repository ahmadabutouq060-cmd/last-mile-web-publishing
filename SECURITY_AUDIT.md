# Security audit — 2026-12-25

**Production approval is blocked.** App-level fixes are tested; a live policy definition still permits stale relationship paths across universities. This replaces the earlier overly broad statement that the security boundary was fully verified.

## Confirmed findings

| ID / severity                 | Root cause and affected surface                                                                                                                  | Repair / evidence                                                                                                                                                                                                                          | Residual limit                                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| AUTH-01 / High, fixed in code | Active-account check ignored lookup errors/missing profiles.                                                                                     | Fail-closed `assertActive`, provisioning and membership checks; added regression failures observed before fix, then passed.                                                                                                                | Not deployed automatically.                                                                                               |
| TENANT-01 / High, open DB     | Live `visible_student_ids()` and `my_group_ids()` contain relationship branches without current university equality; admin moves preserve links. | App guards reject cross-university assignment/group addition, feedback, encounter reads and assessment reviews. Offline PGlite query reads one moved student's profile. Live function definitions were read and match the deficient logic. | Direct database access is not fixed by app filters. Lovable RLS repair and two-university staging are release gates.      |
| COST-01 / Medium, open        | No durable per-user/university AI quota or reservation flow.                                                                                     | Existing input caps, limited context and gateway errors inspected.                                                                                                                                                                         | Gateway throttling alone does not enforce institutional budgets; add managed quotas after requirements/schema review.     |
| DEP-01 / Low, open            | Transitive installed KaTeX matches GHSA-238p-pmpm-9mq7, vulnerable range `>=0.11.0 <0.18.2`.                                                     | Fresh `bun audit --production --json` recorded in `audit/dependency-audit.json`.                                                                                                                                                           | One low advisory; no exploit path demonstrated here. Upgrade and render-test compatible math dependencies before release. |

Advisory: https://github.com/advisories/GHSA-238p-pmpm-9mq7. No broad dependency upgrades were applied without regression evidence.

## Controls actually inspected

- 73/73 server entry points have account/auth middleware. Role and per-record checks remain necessary beyond authentication.
- Bearer token and confirmed email checked server-side; suspended/unverifiable status now stops protected functions.
- Service-role client remains server-only. The public `.env` contains six public connection aliases, not service/AI keys; generated files are unchanged. Secret **names** in source are not secret **values**: earlier claims of zero name occurrences were inaccurate.
- Live catalog: RLS enabled on all 28 tables. Case reads require current university; clinical keys require clinician access through visible cases. Owner/visible-student policies govern encounters. Those policies inherit TENANT-01 where relationship helpers are too broad.
- Cloud buckets `case-media` and `assistant-attachments` are private. Read/insert case-media policies have clinician/current-university folder checks. Duplicate equivalent case-media read/insert policy names exist; they were not deleted. Counts and bucket privacy do not prove all storage behavior.
- Attachments are caller-scoped, size/type/header checked, ownership checked and de-identification acknowledged. Previous assistant turns require an owner-scoped server-saved reply ID/content. No new real patient data was used.
- Patient output uses approved fact text; candidate relevance and evidence binding reduce model errors. Prompts/filters are not a proof against all prompt injection.
- No new raw HTML renderer was introduced. The chart theme component's CSS injection is a code-owned UI primitive; no new user input path into it was established.

## Test boundaries

The eight existing PGlite security tests pass for their covered rules (suspension, removed/archived relationships, former-doctor access, feedback, immutable media, invitation authority and saved replies). The **separate tenant probe fails**, correctly reporting the uncovered stale-university issue; it is not hidden or relabeled as a passing test.

Accounts were deferred. Student/doctor/university-admin/platform-admin isolation, recovery/email and real private-file reads were not exercised as live users. No account, role, credential or policy was modified. Follow `DATABASE_AUDIT.md` before publishing.
