# DENTBRIDGE final feature matrix, 29 December 2026

Read-only audit. No app code, database, account or setting was changed. This report is the only new file. It contains no percentages.

## 0. Baseline
- Branch `main`, HEAD `b5c87f22d61b8b6cc51a5eafad72e26ed6f1aa0c` ("Published your App", 10:41 UTC). Working tree was clean before this file.
- Since `872f4ea`: that one publish checkpoint, with no file changes. GitHub `main` is `872f4ea`.
- Published site: the login bundle contains the auth-fix wording, so the fix is live.
- Earlier report: `DENTBRIDGE_AUDIT_2026-12-29.md`. Its code fallbacks are published; its database items are still open.
- Pending project tasks were left alone.

**Status words:** *tested-real* = seen working on the real service; *tested-mock* = automated test with stand-ins; *implemented* = code exists, not exercised; *failed* = reproduced fault, or a required setting is absent; *blocked* = cannot be exercised with current data, access or screens.

## 1. What was checked
- Live database through its REST description, compared with a fresh in-memory build of all `drizzle/migrations`: table, column and function names only (not types, constraints, triggers, indexes or policies).
- Anonymous one-row reads of all 43 tables and views: none returned data.
- Row counts and role/status counts; storage bucket settings.
- Code reading of server operations and their role checks. A no-network probe of the AI library.
- The 264-test suite was not rerun (no code changed since it passed).

## 2. Live database facts
- 43 tables/views in both. Missing live: column `source_passages.page_number`; functions `clinician_case_review_notes`, `read_university_leaderboard`. Live only: column `daily_challenge_answer_keys.updated_at`, function `rls_auto_enable`.
- Accounts: 6, all with the student role; one is also super admin. **0 doctors.** 5 profiles have a university, all the same one; 2 universities exist.
- 2 published cases, neither with `approved_by`; 0 case approval records. So the live approval workflow has no recorded use.
- 0 groups, assignments, doctor-student links, materials, help requests, handovers, daily challenges, XP rules, XP transactions.
- 5 encounters (4 completed), 4 assessment results, 13 saved assistant replies.
- Buckets `case-media` and `assistant-attachments`: private, no size or file-type limit.

## 3. Release blockers (reproducible)

**B1. Voice, patient speech, portraits and symptom search do not work on Replit.**
`LOVABLE_API_KEY` is not set. These four call Lovable's gateway directly and ignore `AI_PROVIDER=gemini`: `src/lib/clinical-ai.server.ts` (`speak` ~651, `transcribe` ~680, `embedTexts` ~694) and `src/lib/casework.server.ts` (~600). Probe: all four library calls raise `ConfigurationError: LOVABLE_API_KEY is missing` before any network request. Reproduce in the app: hold the microphone in an encounter, or search cases by symptom. Caveat: this reads workspace secrets; the deployment's own values were not read.
*Minimal fix (owner decides):* either hide these four controls on non-Lovable hosting, or add a reviewed free-tier path for each. No paid fallback. Adding a Lovable key may use paid credits.

**B2. Live schema is behind the repository.** The code works around both known gaps (`reviewNotesFor`, `casework.server.ts` ~244; passage fallback, `materials.server.ts` ~140-173); neither workaround has been run signed in. *Fix, through Lovable, staging first:* `drizzle/migrations/0006_protect_private_review_notes.sql`; `ALTER TABLE public.source_passages ADD COLUMN IF NOT EXISTS page_number integer NOT NULL DEFAULT 1 CHECK (page_number > 0);`.

**B3. Invitation emails are never sent.** `INVITATION_EMAIL_ALLOWLIST` and `APP_URL` are unset; `src/lib/invitation-email.server.ts` ~25 returns `not_approved`. *Fix:* set both (owner), with only test addresses in the list first. Alternative for fixtures: super admin grants the doctor role to an existing account.

**B4. University leaderboard differs from the repository, isolation unknown.** The function behind the repository's view is missing live, but the view exists, so it was built differently. `getUniversityLeaderboard` (`xp.server.ts` ~121) applies no university filter and relies entirely on the view. **Run the query in section 7 before enabling it.** With no XP rows it shows nothing today.

**B5. University XP and daily challenges cannot produce data.** Only `submitDailyChallengeAttempt` calls `recordXpTransaction`; completing a case never does. No screen or server operation creates a daily challenge or its answer key. *Fix:* decide whether these ship; if not, hide the panels; if so, add encounter XP awarding and challenge authoring (feature work, not a patch).

**B6. Course materials have no user interface.** `getCourseMaterials`, `registerCourseMaterial` and `generateCaseFromMaterial` have no caller in routes, components or hooks. *Fix:* add a screen or drop the feature from the release claim.

**B7. Server error messages are English only.** For example `encounter.server.ts` 129 and 414. Arabic users see English when an action is refused. *Fix:* return error codes and translate them in the interface.

## 4. Security and integrity items
- **S1 (high, unverified live): TENANT-01.** The repository records that a former university's doctor can still read a moved student's profile, and the repair (`docs/TENANT_01_RLS_REPAIR.sql`) is not applied. Confirm with section 7 and fixtures F3/F4.
- **S2 (medium, unverified): review notes.** With script 0006 absent, students may be able to read `clinical_cases.review_comments` of published cases directly. Confirm with a test student.
- **S3 (from code):** `assertActive` (`account.server.ts` ~20) ignores a lookup error, so a suspended account passes if that read fails. *Fix:* refuse on error.
- **S4 (from code and live settings):** buckets have no size or type limit. *Fix:* set limits on both.
- **S5 (from code):** the hint cap is read-then-insert (`encounter.server.ts` ~571), so parallel requests can exceed it. No per-user limit was found on patient chat or transcription; this can exhaust the free quota.
- **S6 (design decision):** the repository's `transition_clinical_case` lets one doctor submit, approve and publish their own case. Confirm this is intended.
- **S7:** handover edits and help replies write with the service key after a read under the caller's access rules, so their protection depends on the unverified live rules.

## 5. Screens

| Route | Who | Status | Evidence / limit |
|---|---|---|---|
| / , /privacy, /terms, /support | Public | tested-real | Published pages loaded in the earlier 29 Dec audit; verify:replit. No support address configured |
| /demo | Public | tested-real | Page load only (earlier audit); interaction not tested |
| /login (password) | All | tested-real | Owner signed in on production |
| /login (sign-up) | Public | implemented | Not exercised (would create an account) |
| /login (Google) | All | blocked | Reaches Google; completion needs the owner's passkey. NOT complete |
| /reset-password | All | implemented | Allow-list fixed by owner; email round trip not tested |
| /auth/callback | All | tested-mock | auth-sign-in test; live error-state check in preview |
| /dashboard, /doctor/*, /admin/* | By role | tested-mock | verify:replit opens the three dashboards with made-up data; other sub-pages not opened |
| /cases, /cases/$id | Student | implemented | 2 published cases exist live |
| /encounters/$id | Student | implemented | Live rows exist (5 encounters, 4 reports); not replayed in this audit |
| /history, /progress, /assessments, /achievements, /profile | Student | implemented | Not opened signed in |
| /assistant, /patient, /groups, /university | Mixed | implemented | Not opened signed in |
| /review, /review/$id | Doctor | blocked | No doctor account; editor not opened live |
| /doctor/students, /students/$id, /groups, /assignments, /calendar, /handover, /reviews, /assessments | Doctor | blocked | No doctor, group or assignment rows |
| /doctor/challenges | Doctor | implemented | Shows the assignment board; it cannot author daily challenges |
| /admin, /users, /users/$id, /doctors, /students, /groups, /universities, /approvals, /analytics, /audit, /settings | Super admin | implemented | One super admin exists; not opened in this audit |
| /api/auth/$ | Legacy | implemented | Returns redirect / 410 |

## 6. Features and server operations

| Feature | Status | Note |
|---|---|---|
| Password sign-in | tested-real | Owner |
| Google sign-in | blocked | Human passkey needed |
| Gemini response in production | tested-real | Owner reported one response; which operation was not stated, so no single operation is marked from it |
| Patient chat, hints, evaluation, AI case draft, study assistant, handover | implemented | Go through the Gemini route; mock/helper tests only |
| Voice input, patient speech, portraits, symptom search | failed | B1 |
| Uploads: study attachments | implemented | Private bucket exists; not exercised |
| Uploads: case images | implemented | Private bucket exists; mock test; see S4 |
| Uploads: course materials | blocked | B6, B2 |
| Arabic / RTL | tested-real for public pages only | Signed-in Arabic not tested; see B7 |
| Rubric / score / report | tested-mock | 4 live reports exist; scoring not re-verified |
| XP, level, achievements (computed from encounters) | tested-mock | Separate from the university XP ledger (B5) |
| Tenant isolation (repo migrations) | tested-mock | In-memory database tests only |
| Tenant isolation (live) | blocked | Policies cannot be read with the available access |

All 88 server operations. Role = intended user. Role checks seen in code: every super admin operation calls `requireSuperAdmin`; doctor operations call `requireClinician` directly or through a helper (`createStarterCases` via `doctorDashboard`, handover edits via `ownHandover`, ratings via `reviewable`). This is code reading, not a live authorization test. In the repository's database rules `admin` and `super_admin` also count as clinicians.

| Operation | Role | Module | Status | Evidence / blocker |
|---|---|---|---|---|
| syncAccount | All | account | tested-real | Inferred from owner production password sign-in; also mock test |
| joinUniversity | All | account | tested-mock | Direct: account-hardening |
| getAdminOverview | Uni admin / super | account | implemented | No direct operation test found; module tests: account-hardening, access, roles |
| inviteMember | Uni admin / super | account | failed | B3 email not sent; record logic mock-tested |
| resendMemberInvitation | Uni admin / super | account | failed | B3 |
| revokeInvitation | Uni admin / super | account | implemented | No direct operation test found; module tests: account-hardening, access, roles |
| removeRole | Uni admin / super | account | implemented | No direct operation test found; module tests: account-hardening, access, roles |
| getDashboard | Student (+ others) | encounter | implemented | No direct operation test found; module tests: patient-turn, patient-grounding, clinical*, submission-recovery, xp-and-progress |
| findCasesBySymptoms | Student (+ others) | case-search | failed | B1 |
| startEncounter | Student (+ others) | encounter | implemented | No direct operation test found; module tests: patient-turn, patient-grounding, clinical*, submission-recovery, xp-and-progress |
| getEncounter | Student (+ others) | encounter | implemented | No direct operation test found; module tests: patient-turn, patient-grounding, clinical*, submission-recovery, xp-and-progress |
| compareEncounterAttempts | Student (+ others) | encounter | implemented | No direct operation test found; module tests: patient-turn, patient-grounding, clinical*, submission-recovery, xp-and-progress |
| sendPatientMessage | Student (+ others) | encounter | implemented | No direct operation test found; module tests: patient-turn, patient-grounding, clinical*, submission-recovery, xp-and-progress |
| requestExamination | Student (+ others) | encounter | implemented | No direct operation test found; module tests: patient-turn, patient-grounding, clinical*, submission-recovery, xp-and-progress |
| requestHint | Student (+ others) | encounter | implemented | No direct operation test found; module tests: patient-turn, patient-grounding, clinical*, submission-recovery, xp-and-progress |
| saveExamNote | Student (+ others) | encounter | implemented | No direct operation test found; module tests: patient-turn, patient-grounding, clinical*, submission-recovery, xp-and-progress |
| saveNotes | Student (+ others) | encounter | implemented | No direct operation test found; module tests: patient-turn, patient-grounding, clinical*, submission-recovery, xp-and-progress |
| setEncounterLanguage | Student (+ others) | encounter | implemented | No direct operation test found; module tests: patient-turn, patient-grounding, clinical*, submission-recovery, xp-and-progress |
| endInterview | Student (+ others) | encounter | implemented | No direct operation test found; module tests: patient-turn, patient-grounding, clinical*, submission-recovery, xp-and-progress |
| saveSubmissionDraft | Student (+ others) | encounter | tested-mock | Direct: submission-recovery |
| submitEncounter | Student (+ others) | encounter | tested-mock | Direct: submission-recovery |
| speakMessage | Student (+ others) | encounter | failed | B1 |
| transcribeVoice | Student (+ others) | encounter | failed | B1 |
| getDoctorDashboard | Doctor | casework | implemented | No direct operation test found; module tests: case-security, case-readiness, case-image-upload, live-schema-fallbacks, readiness-dashboard. Live test blocked: no doctor fixture |
| createStarterCases | Doctor | casework | implemented | No direct operation test found; module tests: case-security, case-readiness, case-image-upload, live-schema-fallbacks, readiness-dashboard. Live test blocked: no doctor fixture |
| getCaseEditor | Doctor | casework | implemented | No direct operation test found; module tests: case-security, case-readiness, case-image-upload, live-schema-fallbacks, readiness-dashboard. Live test blocked: no doctor fixture |
| saveCase | Doctor | casework | implemented | No direct operation test found; module tests: case-security, case-readiness, case-image-upload, live-schema-fallbacks, readiness-dashboard. Live test blocked: no doctor fixture |
| transitionCase | Doctor | casework | implemented | No direct operation test found; module tests: case-security, case-readiness, case-image-upload, live-schema-fallbacks, readiness-dashboard. Live test blocked: no doctor fixture |
| generateCaseDraft | Doctor | casework | implemented | No direct operation test found; module tests: case-security, case-readiness, case-image-upload, live-schema-fallbacks, readiness-dashboard. Live test blocked: no doctor fixture |
| generatePatientPortrait | Doctor | casework | failed | B1 |
| adjustAssessment | Doctor | casework | implemented | No direct operation test found; module tests: case-security, case-readiness, case-image-upload, live-schema-fallbacks, readiness-dashboard. Live test blocked: no doctor fixture |
| rateAssessment | Doctor | casework | implemented | No direct operation test found; module tests: case-security, case-readiness, case-image-upload, live-schema-fallbacks, readiness-dashboard. Live test blocked: no doctor fixture |
| renameUniversity | Uni admin / super | account | implemented | No direct operation test found; module tests: account-hardening, access, roles |
| getAdminHome | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| getAnalytics | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| listUsers | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| getUserDetail | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| setAccountStatus | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| changeUserRole | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| moveUserUniversity | Super admin | admin | tested-mock | Direct: move-university-cleanup |
| listInvitations | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| inviteUser | Super admin | admin | failed | B3 (record saved, no email) |
| resendInvitation | Super admin | admin | failed | B3 |
| revokeUserInvitation | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| listDoctors | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| saveDoctorSettings | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| getAssignmentBoard | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| assignStudent | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| endStudentAssignment | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| transferStudent | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| listGroups | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| saveGroup | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| setGroupMember | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| listUniversities | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| saveUniversity | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| getAuditLog | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| getPlatformSettings | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| savePlatformSettings | Super admin | admin | implemented | No direct operation test found; module tests: roles, move-university-cleanup, invitation-email-origin |
| getMyStudents | Doctor | doctor | tested-mock | Direct: doctor-workspace. Live test blocked: no doctor fixture |
| getStudentDetail | Doctor | doctor | implemented | No direct operation test found; module tests: doctor-workspace, ended-assignment-access, assistant-trusted-replies, assistant-attachments. Live test blocked: no doctor fixture |
| addStudentFeedback | Doctor | doctor | implemented | No direct operation test found; module tests: doctor-workspace, ended-assignment-access, assistant-trusted-replies, assistant-attachments. Live test blocked: no doctor fixture |
| getMyGroups | Doctor | doctor | implemented | No direct operation test found; module tests: doctor-workspace, ended-assignment-access, assistant-trusted-replies, assistant-attachments. Live test blocked: no doctor fixture |
| getMyAssignments | Doctor | doctor | implemented | No direct operation test found; module tests: doctor-workspace, ended-assignment-access, assistant-trusted-replies, assistant-attachments. Live test blocked: no doctor fixture |
| createAssignment | Doctor | doctor | implemented | No direct operation test found; module tests: doctor-workspace, ended-assignment-access, assistant-trusted-replies, assistant-attachments. Live test blocked: no doctor fixture |
| archiveAssignment | Doctor | doctor | implemented | No direct operation test found; module tests: doctor-workspace, ended-assignment-access, assistant-trusted-replies, assistant-attachments. Live test blocked: no doctor fixture |
| getMyLearning | Student (+ others) | doctor | implemented | No direct operation test found; module tests: doctor-workspace, ended-assignment-access, assistant-trusted-replies, assistant-attachments |
| askStudyAssistant | Student (+ others) | doctor | implemented | No direct operation test found; module tests: doctor-workspace, ended-assignment-access, assistant-trusted-replies, assistant-attachments |
| summariseHandover | Doctor | handover | implemented | No direct operation test found; module tests: handover. Live test blocked: no doctor fixture |
| getHandovers | Doctor | handover | implemented | No direct operation test found; module tests: handover. Live test blocked: no doctor fixture |
| confirmHandover | Doctor | handover | implemented | No direct operation test found; module tests: handover. Live test blocked: no doctor fixture |
| regenerateHandover | Doctor | handover | implemented | No direct operation test found; module tests: handover. Live test blocked: no doctor fixture |
| getHandoverHistory | Doctor | handover | implemented | No direct operation test found; module tests: handover. Live test blocked: no doctor fixture |
| deleteHandover | Doctor | handover | implemented | No direct operation test found; module tests: handover. Live test blocked: no doctor fixture |
| createHelpRequest | Student (+ others) | help | implemented | No direct operation test found; module tests: help-xp-challenges |
| getMyHelpRequests | Student (+ others) | help | implemented | No direct operation test found; module tests: help-xp-challenges |
| getSupervisorHelpQueue | Doctor | help | implemented | No direct operation test found; module tests: help-xp-challenges. Live test blocked: no doctor fixture |
| respondToHelpRequest | Student (+ others) | help | implemented | No direct operation test found; module tests: help-xp-challenges |
| updateHelpRequestStatus | Doctor | help | implemented | No direct operation test found; module tests: help-xp-challenges. Live test blocked: no doctor fixture |
| getUniversityXpConfig | Student (+ others) | xp | implemented | No direct operation test found; module tests: help-xp-challenges, required-cloud-schema |
| saveXpRule | Uni admin | xp | implemented | B5: encounter XP rules are never applied |
| saveLeaderboardSettings | Uni admin | xp | implemented | No direct operation test found; module tests: help-xp-challenges, required-cloud-schema |
| getUniversityLeaderboard | Student (+ others) | xp | blocked | B4, B5 |
| getDailyChallenges | Student (+ others) | challenges | blocked | B5: no challenges and no way to create one |
| getMyChallengeAttempts | Student (+ others) | challenges | blocked | B5 |
| submitDailyChallenge | Student (+ others) | challenges | blocked | B5 |
| getCourseMaterials | Doctor | materials | blocked | B6: no screen calls it |
| registerCourseMaterial | Doctor | materials | blocked | B6, B2; fallback mock-tested |
| generateCaseFromMaterial | Doctor | materials | blocked | B6 |

## 7. Owner-run read-only check (needed to close B4, S1, S2)
Run in the Supabase SQL editor of the live project. It reads definitions only, no user rows; the transaction is read-only. It ran without error on the in-memory build. Share the JSON result for comparison.

```sql
BEGIN TRANSACTION READ ONLY;
SELECT json_build_object(
 'rls_off', (SELECT json_agg(c.relname) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND NOT c.relrowsecurity),
 'policies', (SELECT json_agg(json_build_array(schemaname,tablename,policyname,cmd,roles,qual,with_check) ORDER BY tablename,policyname) FROM pg_policies WHERE schemaname IN ('public','storage')),
 'grants', (SELECT json_agg(json_build_array(table_name,grantee,privilege_type) ORDER BY table_name,grantee) FROM information_schema.role_table_grants WHERE table_schema='public' AND grantee IN ('anon','authenticated')),
 'views', (SELECT json_agg(json_build_array(c.relname,c.reloptions,pg_get_viewdef(c.oid))) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='v'),
 'functions', (SELECT json_agg(json_build_array(p.proname,p.prosecdef,has_function_privilege('anon',p.oid,'EXECUTE'),has_function_privilege('authenticated',p.oid,'EXECUTE'),pg_get_functiondef(p.oid)) ORDER BY p.proname) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind='f' AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid=p.oid AND d.deptype='e'))
) AS security_snapshot;
COMMIT;
```

## 8. Test-data and role fixture plan (not created; needs your approval)
Use a separate staging Supabase project if possible. On live, use clearly labelled synthetic accounts and universities.

| ID | Fixture | Proves |
|---|---|---|
| F1 | University A: Doctor A1, Student A1, Student A2 | Encounter, rubric, history, progress, review |
| F2 | University A: Doctor A2 with no link to Student A1; one group; one assignment | Visibility limits, groups, assignments, help, handover |
| F3 | University B: Doctor B1, Student B1 | Cross-university refusal |
| F4 | A transfer student moved from A to B after one attempt | TENANT-01 and past-attempt visibility |
| F5 | A suspended student | Suspension |
| F6 | A uni admin for A | /university limits |

Order: (1) section 7 query; (2) create F1 roles; (3) Doctor A1: create, edit, submit, approve, publish a synthetic case; (4) Student A1: full encounter in Guided and Exam, both languages, then history, progress, achievements; (5) F2-F6 refusal checks, by screen and by direct REST read with each test session; (6) delete or suspend fixtures. AI steps are done by hand, within the free quota.

## 9. Suggested order of work
1. Run section 7 and fix any isolation or policy gap (B4, S1, S2).
2. Apply B2. 3. Decide B1, B5, B6 (fix or hide). 4. Fix S3, S4, B3. 5. Run section 8. 6. B7.
