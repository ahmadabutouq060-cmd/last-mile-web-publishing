# DENTBRIDGE hosted setup and schema follow-up

This note records the manual checks and additive database work needed to finish the continuation request. The repository's `AGENTS.md` assigns schema and migration changes to Lovable, so this file is a proposal only. It does not change hosted data or local migrations.

## University account verification

### Code path

- Email/password, Google and Lovable sign-in are handled by the existing login screen and hosted auth client.
- Server functions validate the bearer token and confirmed email before loading an account.
- `loadAccount` creates a profile, applies an open invitation for the verified email, grants the role, links the invitation's university, and records audit events.
- University admin operations check the caller's admin role and university membership before privileged reads or writes. Doctor and student queries also apply university/assignment constraints in their server functions.
- Invitation email delivery calls Supabase Auth `inviteUserByEmail`; the invite does not grant a role from the browser. The role is applied server-side after the invited email signs in.

### Deployment checklist

1. Set `VITE_SUPABASE_URL` and `SUPABASE_URL` to the existing primary Supabase project URL. Set `VITE_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_PUBLISHABLE_KEY` to that project's publishable key.
2. Set `SUPABASE_SERVICE_ROLE_KEY` only in the server/hosting secret manager. The account provisioning, active-account middleware, invitation, audit and private media helpers require it. Without this value, authenticated data functions fail closed before loading an account. It must never use a `VITE_` prefix.
3. Set `APP_URL` to the canonical deployed origin (HTTPS in hosted environments). Invitation links now use this origin and the fixed `/reset-password` path; they do not trust the incoming request host.
4. Configure Supabase Auth email delivery/SMTP, sender identity, and rate limits. Confirm both `/auth/callback` and `/reset-password` are allowed redirect URLs for the primary project.
5. Configure the desired OAuth providers and their callback URLs if Google or Lovable sign-in is expected.
6. Confirm the deployed database contains the expected role, invitation, profile, university, audit and doctor-settings tables/functions, with the intended RLS policies. Do not infer hosted RLS state from generated TypeScript types.
7. Bootstrap or identify a trusted `super_admin` through the approved operator workflow. The university UI does not self-promote accounts.
8. With two universities, test an admin invite and doctor activation in each. Verify cross-university invite rejection, doctor assignment scope, student visibility, role removal, expired/revoked invitation behavior, and audit entries.
9. Verify email delivery by checking the recipient inbox and the invitation row's `email_sent_at`; an invitation row alone does not prove delivery.
10. Enable `LOVABLE_API_KEY` in the server secret manager for AI features. It is not required for basic sign-in but is required for live AI generation and patient/assistant calls.

The local `.env` inspected for this task has `SUPABASE_URL`, `VITE_SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `VITE_SUPABASE_PUBLISHABLE_KEY` set. Each server/browser alias pair has matching values. The two project-ID aliases match one another, but their value does not match the host portion of the configured Supabase URL; confirm the intended primary project in the Supabase dashboard before deploying. No credential values are recorded here.

`SUPABASE_SERVICE_ROLE_KEY` and `LOVABLE_API_KEY` were absent locally. At the start of the current continuation, `APP_URL` was also absent; the current invitation helper now requires it for hosted origins and only permits a loopback fallback in local development. The earlier claim that it was present locally is superseded. `RESEND_API_KEY` and `SMTP_*` are not read by the app; invitations use Supabase Auth's configured email provider. Hosted secrets, SMTP settings, and RLS are not visible to this workspace. The `.env` file was tracked at the start of this continuation; it remains on disk and its tracked entry is removed from the delivery branch. Its contents were not copied into reports. Unit tests use mocked database/auth behavior and cannot verify hosted login, SMTP, RLS or invitation activation.

## Environment setup and status

| Variable                                          | Status                                     | Use and safe setup                                                                                                                                                                               | Safe verification                                                                                                                                       |
| ------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SUPABASE_URL`                                    | Configured                                 | Server-side primary project URL. Keep it equal to `VITE_SUPABASE_URL`.                                                                                                                           | Compare aliases without printing values; compare host to the intended project in Supabase dashboard.                                                    |
| `VITE_SUPABASE_URL`                               | Configured                                 | Browser-visible primary project URL. URLs are public configuration, but must point to the same primary project.                                                                                  | Same as above.                                                                                                                                          |
| `SUPABASE_PUBLISHABLE_KEY`                        | Configured                                 | Server-side public/publishable key used for user-token validation.                                                                                                                               | Confirm the key is from the primary project and matches the browser alias.                                                                              |
| `VITE_SUPABASE_PUBLISHABLE_KEY`                   | Configured                                 | Browser-visible publishable key. Never put a service-role key here.                                                                                                                              | Compare alias equality without printing it.                                                                                                             |
| `SUPABASE_PROJECT_ID`, `VITE_SUPABASE_PROJECT_ID` | Configured                                 | Project identifiers used by the Lovable scaffold. Their aliases match, but they do not match the configured URL host.                                                                            | Confirm the intended primary project and resolve the mismatch in the secret/configuration manager without changing projects automatically.              |
| `SUPABASE_SERVICE_ROLE_KEY`                       | **Missing**                                | Server-only privileged key used by provisioning, role/invitation updates, audit and private media helpers. Add in the hosting secret manager or private local `.env`; never expose or commit it. | Check only that the server reports it configured, then run an authorized non-destructive account read/invite in staging. Never print the value.         |
| `APP_URL`                                         | **Missing locally; hosted status unknown** | Canonical server-side origin for invitation reset links. Set the verified HTTPS production origin in Lovable Secrets/server environment. HTTP is accepted only for loopback local development.   | Send one authorized staging invitation and confirm its origin matches `APP_URL` and path ends in `/reset-password`; inspect only the URL, never tokens. |
| `LOVABLE_API_KEY`                                 | **Missing**                                | Server-only Lovable AI Gateway credential for AI workflows. Add through Lovable/hosting Secrets, never under `VITE_*`.                                                                           | Use a safe provider health check or one authorized staging AI request; do not log headers or key material.                                              |
| Supabase Auth email/SMTP                          | **Unknown**                                | Invitation code uses `supabaseAdmin.auth.admin.inviteUserByEmail`; email is configured in Supabase Auth dashboard, not by `SMTP_*` variables consumed in this app.                               | Send one authorized staging invitation and verify inbox, sender, redirect, delivery logs and `email_sent_at`.                                           |
| `RESEND_API_KEY`, `SMTP_*`                        | **Not used by current app code**           | No values are required by the current invitation helper. Configure the provider in Supabase Auth instead, unless the implementation is deliberately changed later.                               | Confirm provider status in Supabase Auth dashboard; do not add unused local secrets.                                                                    |
| `LOVABLE_CRON_SECRET`                             | **Missing; not currently required**        | Only the shared cron-auth helper reads this. No scheduled edge function is present in this repository. Configure as a server/edge secret only if an authorized scheduled function is added.      | A future cron endpoint must reject missing/incorrect bearer values; never log the secret.                                                               |
| `LOVABLE_CRON_SECRET_PREVIOUS`                    | **Missing; optional**                      | Rotation overlap value for the cron-auth helper, not needed without a current scheduled function.                                                                                                | Use only during a planned secret rotation and remove after the overlap period.                                                                          |
| `LOVABLE_DB_MIGRATION_URL`                        | **Missing; not required for runtime**      | Used only by local Drizzle tooling. The repository instructions prohibit local schema migration changes, so do not set/use it for this task.                                                     | No runtime verification needed; Lovable owns approved schema application.                                                                               |
| `VITE_SUPPORT_EMAIL`                              | **Missing; optional**                      | Public support contact shown by the support route; it does not affect authentication/invitations.                                                                                                | Set to a verified support mailbox only if the owner wants a public contact link.                                                                        |

The current environment passes alias-to-alias equality for the two Supabase URLs and public keys. The project-ID aliases do not match the URL host. A code search found no runtime use of `SUPABASE_PROJECT_ID` or `VITE_SUPABASE_PROJECT_ID` beyond the generated environment type, so this is not a confirmed runtime defect. Confirm the intended primary project in Lovable/Supabase before deployment. This workspace's `origin` is the private canonical `last-mile-web-publishing` repository; the separate public `last` repository is unrelated. The relationship between either Lovable URL and the configured Supabase backend remains unverified. No identifiers or key material are recorded here.

## Current external dashboard access check

On 2026-12-23, the signed-in Supabase dashboard showed one organization named DENTBRIDGE and no database project in its project list. The local Supabase URL therefore could not be matched to a project visible in that account. No organization, project, database, or user was created or changed during this check. Confirm access to the existing primary project before changing configuration or applying schema.

The open Lovable project is titled `Last Mile Web Publishing` with project reference `a1476705-7bf8-4dc6-9921-8408fece312c`. The canonical repository established by Git history and remote branch comparison is the private `ahmadabutouq060-cmd/last-mile-web-publishing`; the public repository `ahmadabutouq060-cmd/last` is unrelated. The earlier statement that `last.git` is primary was incorrect and is superseded. The relationship between this Lovable Cloud and the differently referenced Supabase dashboard is still unverified. Do not apply schema or provision accounts there until the owner confirms the intended backend.

## Evidence required before hosted configuration or migration

Record these facts from the same Lovable project and deployment. Project IDs and commit IDs may be recorded; never copy key, password, bearer-token, invitation-token, or SMTP credential values into this file or screenshots.

1. In Lovable, capture the project title/reference, connected GitHub owner/repository, connected branch, and sync status.
2. In the published deployment view, capture the exact public URL and deployed commit/revision. A Git branch head or successful local build does not prove what is deployed.
3. In Lovable Cloud/backend settings, identify the actual Supabase project reference and URL host. Compare them with the Supabase dashboard project's reference and the repository URL/project-ID aliases. If they differ, stop and have the owner identify the intended backend; do not repoint either system.
4. In the hosting secret manager, record configured/missing status only for `SUPABASE_SERVICE_ROLE_KEY`, `APP_URL`, and `LOVABLE_API_KEY`. Confirm the first and third are server-only, `APP_URL` is the published HTTPS origin, and runtime `NODE_ENV` is not `development` in hosted use.
5. In Supabase Auth, record the active email provider, sender verification, delivery/logging status, and exact allowed callback/reset-password redirect URLs. Do not record credentials or live invitation links containing tokens.
6. Save these observations as owner-reviewed staging evidence before any schema or policy work. No dashboard evidence was available to this workspace during the current review.

## Full site verification snapshot

- On 2026-12-23, local and published read-only GET requests returned HTTP 200 for `/`, `/login`, `/demo`, `/support`, `/privacy`, `/terms`, and `/reset-password`. Protected route shells also loaded. A browser session signed in as a student showed the `/admin` route's Super Admin-only restriction. This verifies the visible student guard only; it does not verify server APIs, doctor permissions, or cross-university isolation.
- The 145-test result belongs to an earlier checkout and is not current evidence for this branch. See `DENTBRIDGE_TEST_REPORT.md` for the rerun against the final delivery commit.
- `npm audit --omit=dev` reports 3 low-severity findings in the `@streamdown/mermaid` → `mermaid` → nested `katex` dependency chain. Full `npm audit` reports 9 package findings in total, including 2 high and 4 moderate findings in the full dependency tree. No dependency update was applied because recommended fixes include major-version changes. Review the proposed updates with regression tests before release.
- No invitation email, password reset, AI provider call, database read/write test, second-university isolation test, migration, commit, or deployment was performed in this audit.

## Additive schema proposal for the remaining workflows

Apply through Lovable only after reviewing the live schema. Preserve existing rows, role relationships, project ID and policies. Keep all new records university-scoped and add indexes/foreign keys/unique constraints as appropriate.

### Doctor help requests

- `doctor_help_requests`: university, student, optional case and encounter, assigned doctor, status (`open`, `in_progress`, `resolved`, `closed`), priority, created/updated/resolved timestamps.
- `doctor_help_messages`: request, author, body, created timestamp; append-only message history.
- `doctor_help_attachments`: request/message, private storage object path, validated MIME, byte size, uploader, timestamp. Store objects in a private bucket with per-university and per-participant policies.
- Students may create and read their own requests and messages. Assigned doctors may read/respond and change status. University admins may assign and monitor within their university. No client may set `university_id` or `student_id` to another account's values.
- Add server-side notification/outbox support or a supported notification connector. Do not claim notifications until delivery is configured and tested.

### Educational source material for case generation

- `clinical_case_sources`: university, uploader, private object path, original filename, MIME, size, extraction status, optional de-identified extracted text, checksum and timestamps.
- `clinical_case_source_links`: case/source relationship, creator, created timestamp. Permit linking generated drafts to all source materials without making those files student-readable.
- Restrict source reads to the uploader, authorized doctors and university admins. Validate bytes, MIME, size and ownership on the server. Keep source objects private and use short-lived access only for authorized processing.
- Process PDF/text/image inputs through the existing Lovable AI Gateway. Add document extraction only for explicitly supported formats. Treat source content as untrusted data and keep doctor approval as a hard publication gate.

### Reference radiographs and student annotations

- `radiograph_references`: case/examination, doctor author, approval status, reference findings and explanation.
- `radiograph_reference_regions`: reference id, normalized polygon/rectangle coordinates, expected finding, tolerance/overlap rule and sort order.
- `radiograph_student_annotations`: encounter, student, examination, normalized geometry, submitted label/note and timestamps.
- Keep answer regions unavailable to students. Server-side comparison should return feedback without exposing hidden reference geometry until policy allows review. Scope doctor edits to authorized cases and student annotations to their own encounter.

### Academic requirements and approvals

- `academic_programs`: university, name, academic year/version, active flag.
- `academic_requirements`: program, specialty/category/activity, required count, whether doctor approval is required, effective dates and display order.
- `student_requirement_progress`: student/program/requirement, source encounter/activity, approval actor/status, completion timestamp and audit references. Enforce uniqueness for each source activity so retries cannot double count.
- Keep AI scores, practice completion, doctor-approved activities and university-recognized requirements as separate states. Do not derive verified competence from AI grades.

### Later gamification and OSCE work

- Server-only `xp_transactions` with source event, university, student, amount, rule version and unique event key to prevent duplicate rewards.
- `university_xp_rules` for configurable values and effective dates; optional leaderboard privacy/display-name settings.
- For OSCE stations, add versioned station definitions and attempt/station result records before exposing timed assessments. Preserve attempts and audit changes.

Every table above needs RLS for university isolation, participant/role access, storage policies, indexes, foreign keys and audit handling. Privileged server functions must still validate caller role and university before using the admin client.

## Table-level implementation specification

All primary keys below are UUIDs with `gen_random_uuid()`. Use `timestamptz` in UTC. Keep role checks against the existing `app_role`/`has_role` functions after confirming their hosted signatures. Do not add client-facing service-role access.

| Table                            | Purpose and core fields                                                                                                                                                                    | Relationships and constraints                                                                                                                                                                                                             | Required indexes                                                                                                                     | RLS and authorized roles                                                                                                                                                                                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `doctor_help_requests`           | Student request, subject, `university_id`, `student_id`, nullable `case_id`, nullable `encounter_id`, nullable `assigned_doctor_id`, status, priority, created/updated/resolved timestamps | FKs to `universities`, `profiles` (student/doctor), `clinical_cases`, `encounters`; status check (`open`, `in_progress`, `resolved`, `closed`); priority check. The server creates the first message with the request in one transaction. | `(university_id,status,updated_at DESC)`, `(assigned_doctor_id,status,updated_at DESC)`, `(student_id,created_at DESC)`, `(case_id)` | Student reads/inserts own university request; assigned doctor reads/updates; same-university admin reads/assigns; no client delete. The server verifies student/case/encounter/doctor all belong to the same university and doctor assignment is valid.                |
| `doctor_help_messages`           | Append-only message: `request_id`, `author_id`, body, created timestamp                                                                                                                    | FKs to request and profile; non-empty bounded body; no update/delete for client roles                                                                                                                                                     | `(request_id,created_at,id)`, `(author_id,created_at DESC)`                                                                          | Participants read. Student may insert only on own request; assigned doctor or same-university admin may insert response. Author is always `auth.uid()` for user submissions.                                                                                           |
| `doctor_help_attachments`        | `request_id`, nullable `message_id`, uploader, object path, original filename, MIME, byte size, created timestamp                                                                          | FKs to request/message/profile; unique `object_path`; size and MIME allowlist checks                                                                                                                                                      | `(request_id,created_at)`, unique object path                                                                                        | Participants read only after request access check; uploader inserts against own/assigned request; no client update/delete. Private bucket policies mirror these checks.                                                                                                |
| `doctor_help_notifications`      | Notification outbox/inbox: request, recipient, event key/type, delivery state, attempts, created/read/sent timestamps, minimal payload                                                     | FKs to request/profile; unique `event_key` for idempotent enqueue                                                                                                                                                                         | unique `(event_key)`, `(recipient_id,read_at,created_at DESC)`, `(delivery_state,created_at)`                                        | Recipient can read/update only their `read_at`; no client insert/delete. Server/service worker inserts and updates delivery state. Notification body must not duplicate clinical content.                                                                              |
| `clinical_case_sources`          | Source document metadata: university, uploader, private path, filename, MIME, bytes, checksum, extraction state, privacy-review state, extracted text, timestamps                          | FKs to university/profile; unique path; MIME/size/status checks. Extracted content stays under the same restricted RLS.                                                                                                                   | unique object path; `(university_id,uploaded_by,created_at DESC)`, `(university_id,processing_status)`                               | Authorized doctor/uploader and same-university admin only. Students receive no select or storage access. Server checks permission before AI processing and refuses sources not privacy-cleared.                                                                        |
| `clinical_case_source_links`     | Link from source to generated/authored case: source, case, university, linked_by, created timestamp                                                                                        | FKs to source/case/profile/university; unique `(source_id,case_id)`; source and case must share university (server check or integrity trigger)                                                                                            | unique pair; `(case_id,created_at)`, `(source_id)`                                                                                   | Authorized doctor/admin in same university only. No student reads. Link creation requires case author/reviewer permission.                                                                                                                                             |
| `radiograph_references`          | Approved reference set for a radiograph: case, examination, university, author, approval state, version, timestamps                                                                        | FK to case and `(case_id, examination_id)` to `examinations`; FK author profile; unique `(case_id,examination_id,version)`                                                                                                                | `(case_id,examination_id,approved_at DESC)`                                                                                          | Doctor author/authorized reviewer and same-university admin can manage. Students cannot select reference details/geometry. Server comparison reads approved references only.                                                                                           |
| `radiograph_reference_regions`   | Reference child: reference id, normalized geometry JSON, expected finding, explanation, sort order                                                                                         | FK to reference; geometry type/size check; unique `(reference_id,sort_order)`                                                                                                                                                             | `(reference_id,sort_order)`                                                                                                          | Same access as parent; no student access. Server validates coordinates are finite and within 0..1.                                                                                                                                                                     |
| `radiograph_student_annotations` | Student annotation: university, encounter, student, case/examination, geometry, finding, note, submitted/created timestamps                                                                | FKs to university/encounter/profile/case; validate student owns encounter and examination belongs to case; geometry bounds check; preserve revisions as separate rows or audit changes                                                    | `(encounter_id,examination_id,created_at)`, `(student_id,created_at DESC)`, `(university_id,case_id)`                                | Student reads own encounter annotations; an authenticated server RPC derives student/university and validates encounter, case, and examination before insert. Assigned doctor/admin read only within scope. No client update/delete.                                   |
| `radiograph_annotation_results`  | Server comparison: annotation id, scoring algorithm version, overlap/result JSON, feedback, assessed timestamp                                                                             | FK to annotation; unique `(annotation_id,algorithm_version)` for deterministic retry; do not store hidden region coordinates in student-visible result                                                                                    | unique `(annotation_id,algorithm_version)`                                                                                           | Student may read their own result only; authorized doctor/admin may read in scope; service role writes. It is educational comparison, not autonomous diagnosis.                                                                                                        |
| `academic_programs`              | University program: university, name, stable code, academic year, version, active state, created/updated metadata                                                                          | FK to university; unique `(university_id,code,version)`                                                                                                                                                                                   | `(university_id,active,academic_year)`                                                                                               | Same-university student/doctor read active program summary; admin creates/updates/deactivates. Never delete historical versions used by records.                                                                                                                       |
| `academic_requirements`          | Program item: specialty, case category/activity key, label, required count, approval required, effective order/dates, active state                                                         | FK to program; count positive; unique `(program_id,requirement_key,version)`                                                                                                                                                              | `(program_id,active,sort_order)`, `(program_id,specialty,category)`                                                                  | Same-university members read; admin edits. Requirement versions are immutable after use; changes create a new version.                                                                                                                                                 |
| `student_requirement_records`    | Completion claim: university, program, requirement, student, source type/id (encounter/activity), status, submitted timestamp, decision timestamp                                          | FKs to university/program/requirement/profile; unique `(requirement_id,student_id,source_type,source_id)` prevents duplicate counting; status check                                                                                       | `(student_id,program_id,status)`, `(university_id,requirement_id,status)`, unique source key                                         | Student reads own records and submits an initial claim through an authenticated server RPC that validates active requirement/source ownership and tenant. Assigned doctor/admin review through a server RPC. Completion is not competence without university approval. |
| `student_requirement_reviews`    | Immutable approval history: record, reviewer, decision, note, review number, created timestamp                                                                                             | FKs to record/profile; decision check; unique `(record_id,review_number)`                                                                                                                                                                 | `(record_id,created_at)`, `(reviewer_id,created_at DESC)`                                                                            | Reviewer/admin inserts within their authorized scope; student reads review outcome for own record; no update/delete. Every decision is audited.                                                                                                                        |

### Proposed additive SQL shape (handoff only; not applied)

This is a schema sketch for Lovable to adapt after inspecting the live database. It deliberately does not include `DROP`, `TRUNCATE`, `CASCADE`, data rewrites, or changes to existing clinical/auth tables. Verify actual types and RLS helper definitions before executing.

```sql
-- PROPOSAL ONLY. Lovable must inspect the live schema and apply as a new
-- additive migration in a staging copy first. Never run against production
-- until owner review and backup/restore readiness are confirmed.

create table public.doctor_help_requests (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities(id),
  student_id uuid not null references public.profiles(id),
  case_id uuid references public.clinical_cases(id),
  encounter_id uuid references public.encounters(id),
  assigned_doctor_id uuid references public.profiles(id),
  subject text not null check (length(btrim(subject)) between 3 and 200),
  status text not null default 'open'
    check (status in ('open','in_progress','resolved','closed')),
  priority text not null default 'normal'
    check (priority in ('normal','urgent')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index doctor_help_requests_queue_idx
  on public.doctor_help_requests (university_id,status,updated_at desc);
create index doctor_help_requests_assignee_idx
  on public.doctor_help_requests (assigned_doctor_id,status,updated_at desc);
create index doctor_help_requests_student_idx
  on public.doctor_help_requests (student_id,created_at desc);

create table public.doctor_help_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.doctor_help_requests(id),
  author_id uuid not null references public.profiles(id),
  body text not null check (length(btrim(body)) between 1 and 8000),
  created_at timestamptz not null default now()
);
create index doctor_help_messages_thread_idx
  on public.doctor_help_messages (request_id,created_at,id);

create table public.doctor_help_attachments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.doctor_help_requests(id),
  message_id uuid references public.doctor_help_messages(id),
  uploaded_by uuid not null references public.profiles(id),
  object_path text not null unique,
  filename text not null check (length(filename) between 1 and 180),
  mime_type text not null check (mime_type in ('application/pdf','image/jpeg','image/png','image/webp')),
  byte_size bigint not null check (byte_size between 1 and 5242880),
  created_at timestamptz not null default now()
);
create index doctor_help_attachments_request_idx
  on public.doctor_help_attachments (request_id,created_at);

create table public.doctor_help_notifications (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.doctor_help_requests(id),
  recipient_id uuid not null references public.profiles(id),
  event_key text not null unique,
  event_type text not null check (event_type in ('request_created','assigned','doctor_replied','status_changed')),
  delivery_state text not null default 'queued'
    check (delivery_state in ('queued','processing','sent','failed')),
  attempts integer not null default 0 check (attempts >= 0),
  minimal_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  sent_at timestamptz
);
create index doctor_help_notifications_recipient_idx
  on public.doctor_help_notifications (recipient_id,read_at,created_at desc);
create index doctor_help_notifications_queue_idx
  on public.doctor_help_notifications (delivery_state,created_at)
  where delivery_state in ('queued','failed');

create table public.clinical_case_sources (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities(id),
  uploaded_by uuid not null references public.profiles(id),
  object_path text not null unique,
  filename text not null check (length(filename) between 1 and 180),
  mime_type text not null check (mime_type in ('application/pdf','text/plain','image/jpeg','image/png','image/webp')),
  byte_size bigint not null check (byte_size between 1 and 10485760),
  sha256 text check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  processing_status text not null default 'uploaded'
    check (processing_status in ('uploaded','queued','processing','ready','failed')),
  privacy_status text not null default 'pending'
    check (privacy_status in ('pending','cleared','rejected')),
  extracted_text text,
  processing_error_code text,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create index clinical_case_sources_owner_idx
  on public.clinical_case_sources (university_id,uploaded_by,created_at desc);
create index clinical_case_sources_queue_idx
  on public.clinical_case_sources (processing_status,created_at)
  where processing_status in ('uploaded','queued','failed');

create table public.clinical_case_source_links (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities(id),
  source_id uuid not null references public.clinical_case_sources(id),
  case_id uuid not null references public.clinical_cases(id),
  linked_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (source_id,case_id)
);
create index clinical_case_source_links_case_idx
  on public.clinical_case_source_links (case_id,created_at);

create table public.radiograph_references (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities(id),
  case_id uuid not null references public.clinical_cases(id),
  examination_id text not null,
  authored_by uuid not null references public.profiles(id),
  version integer not null check (version > 0),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (case_id,examination_id,version),
  foreign key (case_id,examination_id)
    references public.examinations(case_id,id)
);
create table public.radiograph_reference_regions (
  id uuid primary key default gen_random_uuid(),
  reference_id uuid not null references public.radiograph_references(id),
  geometry jsonb not null check (jsonb_typeof(geometry) in ('object','array')),
  expected_finding text not null check (length(btrim(expected_finding)) between 1 and 1000),
  explanation text not null default '' check (length(explanation) <= 3000),
  sort_order integer not null check (sort_order >= 0),
  unique (reference_id,sort_order)
);
create table public.radiograph_student_annotations (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities(id),
  encounter_id uuid not null references public.encounters(id),
  student_id uuid not null references public.profiles(id),
  case_id uuid not null references public.clinical_cases(id),
  examination_id text not null,
  geometry jsonb not null check (jsonb_typeof(geometry) in ('object','array')),
  finding text not null check (length(btrim(finding)) between 1 and 1000),
  note text not null default '' check (length(note) <= 3000),
  submitted_at timestamptz not null default now(),
  foreign key (case_id,examination_id)
    references public.examinations(case_id,id)
);
create index radiograph_annotations_encounter_idx
  on public.radiograph_student_annotations (encounter_id,examination_id,submitted_at);
create index radiograph_annotations_student_idx
  on public.radiograph_student_annotations (student_id,submitted_at desc);
create table public.radiograph_annotation_results (
  id uuid primary key default gen_random_uuid(),
  annotation_id uuid not null references public.radiograph_student_annotations(id),
  algorithm_version text not null,
  feedback jsonb not null,
  assessed_at timestamptz not null default now(),
  unique (annotation_id,algorithm_version)
);

create table public.academic_programs (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities(id),
  code text not null check (length(btrim(code)) between 1 and 80),
  name text not null check (length(btrim(name)) between 1 and 180),
  academic_year text not null,
  version integer not null check (version > 0),
  active boolean not null default true,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (university_id,code,version)
);
create index academic_programs_university_idx
  on public.academic_programs (university_id,active,academic_year);
create table public.academic_requirements (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.academic_programs(id),
  requirement_key text not null,
  version integer not null check (version > 0),
  specialty text not null,
  category text not null,
  activity_key text not null,
  required_count integer not null check (required_count > 0),
  doctor_approval_required boolean not null default true,
  active boolean not null default true,
  sort_order integer not null default 0,
  effective_from date,
  effective_until date,
  unique (program_id,requirement_key,version),
  check (effective_until is null or effective_from is null or effective_until >= effective_from)
);
create index academic_requirements_program_idx
  on public.academic_requirements (program_id,active,sort_order);
create table public.student_requirement_records (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities(id),
  program_id uuid not null references public.academic_programs(id),
  requirement_id uuid not null references public.academic_requirements(id),
  student_id uuid not null references public.profiles(id),
  encounter_id uuid references public.encounters(id),
  activity_key text,
  status text not null default 'submitted'
    check (status in ('submitted','approved','rejected','withdrawn')),
  submitted_at timestamptz not null default now(),
  decided_at timestamptz,
  check ((encounter_id is not null) <> (activity_key is not null)),
  check (activity_key is null or length(btrim(activity_key)) between 1 and 120)
);
create index student_requirement_records_progress_idx
  on public.student_requirement_records (student_id,program_id,status);
create unique index student_requirement_records_encounter_unique
  on public.student_requirement_records (requirement_id,student_id,encounter_id)
  where encounter_id is not null;
create unique index student_requirement_records_activity_unique
  on public.student_requirement_records (requirement_id,student_id,activity_key)
  where activity_key is not null;
create table public.student_requirement_reviews (
  id uuid primary key default gen_random_uuid(),
  record_id uuid not null references public.student_requirement_records(id),
  reviewer_id uuid not null references public.profiles(id),
  review_number integer not null check (review_number > 0),
  decision text not null check (decision in ('approved','rejected','needs_revision')),
  note text not null default '' check (length(note) <= 4000),
  created_at timestamptz not null default now(),
  unique (record_id,review_number)
);
create index student_requirement_reviews_record_idx
  on public.student_requirement_reviews (record_id,created_at);
```

### RLS policy requirements and proposed policy shape

Enable RLS on every new table and grant only the minimum SQL privileges. Reuse verified hosted helpers such as `my_university()` and `has_role()` only after confirming return/argument types. Every comparison must bind `auth.uid()` and the caller's university; never trust a submitted university, student, author or reviewer ID.

| Table                         | SELECT                                                                    | INSERT                                                                                        | UPDATE                                                                                                          | DELETE                                                         |
| ----------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Help requests                 | Request student, assigned doctor, same-university admin                   | Student only; `student_id=auth.uid()` and university matches profile                          | Assigned doctor changes status/responds; same-university admin assigns; student cannot change assignment/status | None                                                           |
| Help messages/attachments     | Participants of parent request                                            | Request owner, assigned doctor or same-university admin; author/uploader must equal caller    | None for messages; none for attachment metadata                                                                 | None from clients; retention handled by audited admin workflow |
| Help notifications            | Recipient only                                                            | Server/service role only                                                                      | Recipient may mark own item read; worker may update delivery fields                                             | None from clients                                              |
| Source documents              | Uploader/authorized doctor and same-university admin                      | Authorized doctor, with university from verified profile                                      | Uploader/authorized doctor updates processing metadata through server; admin can review privacy status          | None from clients                                              |
| Source links                  | Authorized doctor/admin for that university                               | Doctor with case edit permission, source and case in same university                          | None; unlink creates an audit event/soft-state if needed                                                        | None from clients                                              |
| Radiograph references/regions | Doctor/admin in case university; **never student**                        | Authorized doctor on case                                                                     | Author/reviewer with case permission; approval requires explicit server workflow                                | None; version and audit history retained                       |
| Student annotations/results   | Student sees own; assigned doctor/admin sees in university                | Student owns encounter; server derives student/university/case                                | Annotation edits only before submit; results are server written                                                 | None                                                           |
| Programs/requirements         | Same-university members read active/versioned definitions                 | Admin only                                                                                    | Admin creates new versions; no destructive edits to versions referenced by records                              | None                                                           |
| Requirement records           | Student own, assigned doctor and admin in university                      | Student may submit only own eligible source; server validates requirement/source relationship | Doctor/admin review workflow only; each decision appended to review history                                     | None                                                           |
| Requirement reviews           | Student sees outcome for own record; reviewer/admin sees authorized scope | Authorized assigned doctor/admin; reviewer is caller                                          | None (append-only)                                                                                              | None                                                           |

For nested request records, use a narrowly scoped `SECURITY DEFINER` helper with a fixed `search_path` to check request participation without creating recursive RLS evaluation. Revoke execute from `PUBLIC`/`anon` and grant only `authenticated`/`service_role`. Unit-test the helper against two universities before allowing app integration. Keep service-role credentials server-only; because service role bypasses RLS, each server function still performs explicit ownership/university/role checks.

### Storage requirements

- Create private buckets `doctor-help-attachments` and `clinical-case-sources`; no public URLs.
- Key layout: `<university-uuid>/<request-or-source-uuid>/<random-uuid>.<validated-extension>`.
- Allow only PDF/JPEG/PNG/WebP with a documented size limit, verify file signatures server-side, and reject SVG/HTML/executable content.
- Storage `SELECT` checks must join the object path to the metadata row and apply the same request participant or authorized doctor/admin rule. Upload requires an authenticated authorized doctor/student and same-university parent. Client delete is denied.
- Source reads are limited to authorized doctors/admins and short-lived signed URLs. Do not include extracted text or signed URLs in student-facing case payloads. Keep source content out of external AI calls unless de-identified/privacy-cleared.
- Notification attachments are not sent inline; notify with a minimal event and reauthorize on open.

### Order, preflight, and rollback

1. In Lovable, export/inspect live columns, FK types, RLS helpers, storage policies and current table names. Check for naming collisions and orphan/cross-university relationships. Confirm the project is the existing primary project; do not use the local project-ID mismatch as a reason to change URLs.
2. In a staging copy, create helper functions and additive tables/indexes, enable RLS, apply policies, then run two-university policy tests. Do not backfill or mutate old rows in this phase.
3. Add private buckets and object policies. Verify denied cross-university reads and unauthenticated URLs before upload UI is enabled.
4. Deploy server handlers that validate roles, case/encounter ownership, file signatures and university relationships. Then expose student/doctor/admin UI in small releases.
5. Add notification delivery last, after an approved provider/worker and retry/dead-letter behavior are configured.
6. Add academic requirements only after the program owner approves requirement definitions and review authority.

## Final continuation gap review — proposal only

### What the current code actually supports

| Capability                 | Current evidence                                                                                                                                          | Remaining work                                                                                                                      |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Case draft generation      | Server-side clinician-only Lovable AI call; result is saved as an AI draft.                                                                               | It accepts a text brief, not uploaded source documents, and cannot cite document pages/sections.                                    |
| Patient portrait           | Server-side fictional portrait generation and private `case-media` upload.                                                                                | Hosted provider, bucket policy, output review, and image provenance were not verified.                                              |
| Examination image          | Doctor can attach an image; approval/publish readiness checks for an image and a reviewed case.                                                           | No durable per-image origin/version/reviewer history or annotation assessment schema. A generic image is not proof of a radiograph. |
| Dinti                      | One-step hint inside an active guided encounter; the diagnosis/key is not passed into the provider payload and output is checked against forbidden terms. | No conversational session, course-resource retrieval, post-submission feedback mode, or independent retrieval-authorization layer.  |
| Doctor, student, and admin | Existing server functions and university checks.                                                                                                          | No authorized live accounts, two-university staging setup, direct RLS tests, or Playwright suite were available.                    |

### Additional additive entities genuinely absent from the generated schema

The following complement the earlier SQL sketch. They are proposals for Lovable to reconcile against the live schema, not instructions to edit local migrations. Keep all text and object paths private from students until a faculty-approved case version is published.

| Proposed table                    | Purpose and core fields                                                                                                                                                                                                                                                                 | Relationships, constraints, and indexes                                                                                                                                                                             | RLS roles                                                                                                                             |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `clinical_source_processing_runs` | Idempotent attempts to extract one source: source id, idempotency key, attempt number, status, extractor/provider and version, safe error code, start/finish timestamps.                                                                                                                | FK to `clinical_case_sources`; unique `(source_id,idempotency_key)`; status check; index `(status,created_at)` for queued work and `(source_id,created_at DESC)`.                                                   | Same-university uploader/doctor/admin may read status; only trusted server/service role writes or retries.                            |
| `clinical_source_passages`        | Source-grounded passage: source id, source checksum, sequence, locator kind (`page`,`slide`,`section`), displayed locator, heading path, exact extracted passage, character bounds, created timestamp.                                                                                  | FK to source; unique `(source_id,source_checksum,sequence)`; index `(source_id,sequence)`. Locator is stored only if the extractor actually returns it; never infer a page number.                                  | Same-university clinician/admin read; service role writes; no student access.                                                         |
| `clinical_case_source_claims`     | Traceability from one case version/field to an exact source passage: case id/version, source id, passage id, field key, exact supporting quote, quote hash, creator, timestamp.                                                                                                         | FKs to case, source and passage; composite FK/trigger ensures passage belongs to source and case/source share university; unique `(case_id,case_version,field_key,passage_id)`; indexes by case/version and source. | Same-university clinician/admin read/write; no student read. Student-facing case payloads omit source text and private links.         |
| `clinical_case_media_provenance`  | Per image: university, case/version, optional examination id, kind (`patient_portrait`,`clinical_examination`), origin (`doctor_upload`,`ai_generated`,`bundled`), private bucket/path, MIME, byte count, SHA-256, uploader, model/provider metadata when generated, created timestamp. | FKs to university/case/profile and `(case_id,examination_id)` where applicable; MIME/size/hash checks; unique bucket/path; indexes `(case_id,case_version,kind)` and `(university_id,created_at DESC)`.             | Same-university clinician/admin only. Students get only published-case image URLs from an authorized server response.                 |
| `clinical_case_media_reviews`     | Append-only review for the exact media/case version: media id, version, reviewer, decision, checklist JSON, note, review number, timestamp.                                                                                                                                             | FK to media/profile; positive review number; decision check; unique `(media_id,case_version,review_number)`; index `(media_id,created_at DESC)`.                                                                    | Clinician/admin in the case university may read; authorized reviewer inserts; no client update/delete.                                |
| `clinical_case_version_reviews`   | Faculty decision over an immutable case payload hash: case/version, content hash, reviewer, decision, comments, review number, timestamp.                                                                                                                                               | FK to case/profile; positive version/review number; decision check; unique `(case_id,version,review_number)`; index `(case_id,version,created_at DESC)`.                                                            | Same-university clinician/admin reads; authorized doctor inserts. Publish procedure must match the reviewed version and content hash. |

Extend the source MIME allowlist only for explicitly supported formats: PDF, DOCX, PPTX and plain text. For the first release, set a documented byte limit (recommended 25 MiB), checksum every upload, process asynchronously with an idempotency key, and quarantine failures. No OCR, malware scanner, or extraction provider is configured in this repository; scans and image-only PDFs must remain `failed/needs_manual_review` until the owner selects and configures a provider. Never report extraction success from a filename or mocked response.

### RLS and Storage policy requirements

The checked-in baseline defines `public.my_university()` (no arguments), `public.is_clinician()` (no arguments), and `public.has_role(_user_id uuid, _role public.app_role)`. The enum includes `student`, `doctor`, `admin`, and `super_admin`. Lovable must verify the hosted definitions before using them. Every policy still needs an explicit university comparison; `is_clinician()` by itself is not a tenant check.

| Data                                                          | Read                                                                                                   | Insert/update                                                                                                                                                            | Student access                                                                                                                        |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Source metadata, processing runs, passages, and source claims | Uploader or clinician/admin with `university_id = my_university()`                                     | Server/service role writes extraction data; clinician may upload a source; admin may update only an explicit privacy-review decision through an audited server function. | No direct table or object access.                                                                                                     |
| Case media provenance and media/version reviews               | Clinician/admin in the case university                                                                 | Clinician with case-edit permission; reviewer decision is append-only and version/hash-bound.                                                                            | No provenance/answer-region table access. Published image bytes are delivered only through existing authorized case payload behavior. |
| Help requests/messages/attachments/notifications              | Request student, assigned doctor, and same-university admin; notifications only by recipient.          | Student creates own request/message; assigned doctor/admin assigns, responds, and changes allowed status; service role handles outbox delivery fields.                   | Own request and messages only; cannot assign a doctor or change university/status.                                                    |
| Radiograph references/regions                                 | Clinician/admin only; approved reference read by server comparison only.                               | Case-authorized clinician; reference approval and version change are audited.                                                                                            | Own submitted annotation and post-assessment feedback only. Never reference regions or hidden geometry.                               |
| Programs/requirements/records/reviews                         | Active definitions to same-university members; records to student owner, assigned reviewer, and admin. | Admin versions definitions; student submits own eligible completion; doctor/admin appends a decision.                                                                    | Own progress and outcome only.                                                                                                        |

For private Storage, create `clinical-case-sources` and `doctor-help-attachments` as non-public buckets with MIME/size limits. Use `<university UUID>/<parent UUID>/<random UUID>.<extension>` paths. Authorize an upload through a server-issued ticket tied to the authenticated user and parent row; verify the uploaded object's byte count, MIME, checksum and university before finalizing metadata. `SELECT` requires a matching metadata row and participant/role scope. Deny client delete. Do not create public URLs; issue short-lived signed URLs only after server authorization. Keep extracted text out of student responses and external AI calls unless the content is institutionally cleared and de-identified.

### Apply order, verification, and rollback

1. In a staging copy, inspect all live table/column types, constraints, grants, existing RLS, storage policies, and helper function definitions. Confirm the exact Lovable project and Supabase reference first.
2. Add source processing/passages/claim and media provenance/review tables using forward-only additive DDL; add indexes/checks/FKs without altering existing case rows or answer keys.
3. Enable RLS and grants, then create private buckets and storage policies. Test denied student access and cross-university access before adding upload UI.
4. Implement server upload tickets, checksum/idempotency, extraction status/error reporting, source passage review, and per-field source links. Keep unsupported OCR/scanning paths visibly blocked.
5. Add faculty media/version review and require review of the exact content hash before publish. Keep case approval under doctor control.
6. Add client screens and retry UI only after the staging policies and server handlers pass direct authenticated requests.
7. Verify with separate fake staging identities for student, doctor and admin in two universities. Check allowed and denied database queries and Storage `GET`/`INSERT`/`UPDATE`/`DELETE`; use no real student or patient information.
8. Rollback by disabling the new routes/workers, revoking new grants/policies and making buckets inaccessible while retaining records/objects for review. Do not drop tables or delete source files as an automatic rollback. Restore from a verified backup only through the owner-approved recovery process.

### Final environment correction

The source tree at the start of this continuation did not contain `APP_URL` in its local `.env`, contrary to an earlier paragraph in this file. Invitation links now use the server-configured `APP_URL`; hosted deployment must set it to the verified HTTPS origin. The local `.env` is still present on disk and is not included in the final source archive. Its tracked Git entry is being removed in the delivery branch. No local migration, hosted schema, production data, invitation, or deployment was changed.

Rollback: first disable new UI/server writes and notification workers. Keep additive tables and uploaded objects intact while checking whether they contain real records. Revoke table/bucket grants or disable new policies only with an approved recovery plan. Do not `DROP ... CASCADE`, truncate, delete old data, or remove buckets containing user uploads. A later cleanup migration requires a separate owner-reviewed export/retention plan. Schema changes are not applied by this workspace.

### Lovable RLS SQL patterns — proposal only

The policy matrix above is normative. The snippets below show how to apply the checked-in helper functions, but are not a standalone migration: Lovable must adapt parent joins to the live schema and test them in staging. Do not grant `anon` access. Keep service-role writes behind server functions that repeat role, ownership, and university checks. Annotation, assessment-result, requirement-record, and review writes have no direct client table policy: use authenticated RPC/server functions that derive identity/tenant from the session and enforce role, parent ownership, assignment, eligibility, and atomic audit/history writes. Grant no client `UPDATE` or `DELETE` on these records.

```sql
-- Pattern for private source metadata and extracted passages.
create policy source_metadata_read on public.clinical_case_sources
  for select to authenticated using (
    university_id = (select public.my_university())
    and (uploaded_by = (select auth.uid()) or (select public.is_clinician()))
  );
create policy source_metadata_insert on public.clinical_case_sources
  for insert to authenticated with check (
    university_id = (select public.my_university())
    and uploaded_by = (select auth.uid()) and (select public.is_clinician())
  );
create policy source_passages_read on public.clinical_source_passages
  for select to authenticated using (exists (
    select 1 from public.clinical_case_sources s where s.id = source_id
      and s.university_id = (select public.my_university())
      and (s.uploaded_by = (select auth.uid()) or (select public.is_clinician()))
  ));
-- Processing runs/passages are server-written. Do not add client update/delete policies.

-- Pattern for doctor-only provenance, with explicit tenant scope.
create policy case_media_provenance_read on public.clinical_case_media_provenance
  for select to authenticated using (
    university_id = (select public.my_university()) and (select public.is_clinician())
  );
create policy case_media_provenance_insert on public.clinical_case_media_provenance
  for insert to authenticated with check (
    university_id = (select public.my_university()) and (select public.is_clinician())
    and exists (select 1 from public.clinical_cases c
      where c.id = public.clinical_case_media_provenance.case_id
        and c.university_id = public.clinical_case_media_provenance.university_id)
  );
-- Case media review/version rows are append-only; reviewer_id must equal auth.uid().
-- Case/source claims must verify that both parent rows belong to my_university().

-- Each SELECT policy below binds the caller's role, tenant, parent records,
-- and (for clinicians) active student assignment.
create policy student_annotations_read on public.radiograph_student_annotations
  for select to authenticated using (
    university_id = (select public.my_university())
    and (select public.has_role((select auth.uid()), 'student'))
    and student_id = (select auth.uid())
    and exists (
      select 1 from public.encounters e
      where e.id = public.radiograph_student_annotations.encounter_id
        and e.user_id = (select auth.uid())
        and e.case_id = public.radiograph_student_annotations.case_id
        and e.university_id = public.radiograph_student_annotations.university_id)
    and exists (select 1 from public.clinical_cases c
      where c.id = public.radiograph_student_annotations.case_id
        and c.university_id = public.radiograph_student_annotations.university_id)
  );
create policy assigned_doctor_annotations_read on public.radiograph_student_annotations
  for select to authenticated using (
    university_id = (select public.my_university())
    and (select public.has_role((select auth.uid()), 'doctor'))
    and exists (select 1 from public.encounters e
      where e.id = public.radiograph_student_annotations.encounter_id
        and e.user_id = public.radiograph_student_annotations.student_id
        and e.university_id = public.radiograph_student_annotations.university_id
        and e.case_id = public.radiograph_student_annotations.case_id)
    and exists (select 1 from public.clinical_cases c
      where c.id = public.radiograph_student_annotations.case_id
        and c.university_id = public.radiograph_student_annotations.university_id)
    and exists (select 1 from public.doctor_students ds
      join public.profiles s on s.id = ds.student_id
      where ds.student_id = public.radiograph_student_annotations.student_id
        and ds.doctor_id = (select auth.uid())
        and ds.ended_at is null
        and s.university_id = public.radiograph_student_annotations.university_id
        and s.status = 'active')
  );
create policy university_admin_annotations_read on public.radiograph_student_annotations
  for select to authenticated using (
    university_id = (select public.my_university())
    and (select public.has_role((select auth.uid()), 'admin'))
    and exists (select 1 from public.encounters e
      where e.id = public.radiograph_student_annotations.encounter_id
        and e.user_id = public.radiograph_student_annotations.student_id
        and e.university_id = public.radiograph_student_annotations.university_id
        and e.case_id = public.radiograph_student_annotations.case_id)
    and exists (select 1 from public.clinical_cases c
      where c.id = public.radiograph_student_annotations.case_id
        and c.university_id = public.radiograph_student_annotations.university_id)
  );
create policy requirement_records_read on public.student_requirement_records
  for select to authenticated using (
    university_id = (select public.my_university())
    and (select public.has_role((select auth.uid()), 'student'))
    and student_id = (select auth.uid())
    and exists (select 1 from public.academic_programs p
      join public.academic_requirements r on r.program_id = p.id
      where p.id = public.student_requirement_records.program_id
        and r.id = public.student_requirement_records.requirement_id
        and p.university_id = public.student_requirement_records.university_id)
    and exists (select 1 from public.profiles s
      where s.id = public.student_requirement_records.student_id
        and s.university_id = public.student_requirement_records.university_id)
  );
create policy assigned_doctor_requirement_records_read on public.student_requirement_records
  for select to authenticated using (
    university_id = (select public.my_university())
    and (select public.has_role((select auth.uid()), 'doctor'))
    and exists (select 1 from public.doctor_students ds
      join public.profiles s on s.id = ds.student_id
      where ds.student_id = public.student_requirement_records.student_id
        and ds.doctor_id = (select auth.uid())
        and ds.ended_at is null
        and s.university_id = public.student_requirement_records.university_id
        and s.status = 'active')
    and exists (
      select 1 from public.academic_programs p
      join public.academic_requirements r on r.program_id = p.id
      where p.id = public.student_requirement_records.program_id
        and r.id = public.student_requirement_records.requirement_id
        and p.university_id = public.student_requirement_records.university_id)
  );
create policy university_admin_requirement_records_read on public.student_requirement_records
  for select to authenticated using (
    university_id = (select public.my_university())
    and (select public.has_role((select auth.uid()), 'admin'))
    and exists (select 1 from public.profiles s
      where s.id = public.student_requirement_records.student_id
        and s.university_id = public.student_requirement_records.university_id)
    and exists (select 1 from public.academic_programs p
      join public.academic_requirements r on r.program_id = p.id
      where p.id = public.student_requirement_records.program_id
        and r.id = public.student_requirement_records.requirement_id
        and p.university_id = public.student_requirement_records.university_id)
  );

create policy student_annotation_results_read on public.radiograph_annotation_results
  for select to authenticated using (exists (
    select 1 from public.radiograph_student_annotations a
    where a.id = public.radiograph_annotation_results.annotation_id
      and a.student_id = (select auth.uid())
      and a.university_id = (select public.my_university())
  ));
create policy clinician_annotation_results_read on public.radiograph_annotation_results
  for select to authenticated using (exists (
    select 1 from public.radiograph_student_annotations a
    where a.id = public.radiograph_annotation_results.annotation_id
      and a.university_id = (select public.my_university())
      and (
        (select public.has_role((select auth.uid()), 'admin'))
        or (
          (select public.has_role((select auth.uid()), 'doctor'))
          and exists (select 1 from public.doctor_students ds
            where ds.student_id = a.student_id
              and ds.doctor_id = (select auth.uid())
              and ds.ended_at is null)
        )
      )
  ));

create policy requirement_reviews_read on public.student_requirement_reviews
  for select to authenticated using (exists (
    select 1 from public.student_requirement_records r
    where r.id = public.student_requirement_reviews.record_id
      and r.university_id = (select public.my_university())
  ));

-- Do not grant clients direct INSERT/UPDATE/DELETE on annotation, result, or
-- requirement tables. Authenticated server RPCs derive student_id and
-- university_id from auth.uid(), validate the owned encounter/case/examination,
-- confirm the active program/requirement and eligible completed source, and
-- insert only an initial submitted claim. Review RPCs require the same-university
-- admin or an active doctor_students assignment, append a review row, and update
-- the current status atomically. Revoke execute from PUBLIC/anon and grant only
-- authenticated; use a fixed search_path and repeat all authorization checks.
-- No student update of status, reviewer, assignment, hidden region, or scoring fields.
```

For help requests, policy predicates must bind the request to `my_university()` and allow only its student, assigned doctor, or same-university admin; messages and attachment metadata inherit the parent request's participant check. Notifications are recipient-only. Academic definition writes are admin-only and versioned. Radiograph references/regions have no student SELECT policy. Lovable must supply and test the corresponding policies for every remaining proposal table, validate the composite case/examination FK and assignment joins, and grant only the columns/actions used by the UI. For Storage, source-object SELECT must join `storage.objects.name` to a same-university source row; help attachment SELECT must join to a participant-authorized request. Inserts require a pre-authorized parent/upload ticket. No client delete policy is allowed.

### Required staging verification matrix

Use synthetic data and separate student, university-admin, assigned-doctor, and unassigned-doctor accounts in both University A and University B. Also include a super-admin only for explicitly authorized platform-wide operations. Verify each allowed and denied result using direct authenticated requests as well as the application UI; never use real student or patient data.

| Area                | Allowed checks                                                                                                                                                                                                            | Denied checks                                                                                                                                                                                                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tenant and roles    | Each university's admin sees only its members; an assigned doctor sees assigned students; each student sees their own records.                                                                                            | Student cannot call doctor/admin operations; unassigned doctor cannot read student work; any University A identity cannot read or mutate University B data; same for the reverse.                                                                                                          |
| Student annotations | Student submits an annotation only for their owned encounter and a real examination in the same published case; assigned doctor and same-university admin read it.                                                        | Other students, unassigned doctors, other-university clinicians/admins, and anonymous users cannot read it; forged student/university/case/examination IDs, preview/foreign encounters, direct table writes, edits, and deletes are rejected. Hidden reference regions remain unavailable. |
| Requirement records | Student submits one eligible claim for their active university program; assigned doctor/admin reviews it; review history is append-only and duplicate retries are idempotent.                                             | Student cannot claim another student's activity, another university's program, an incomplete/ineligible encounter, or an arbitrary activity key; student cannot set approval/reviewer/status or alter a decision; unassigned doctors and other-university users are denied.                |
| Invitations         | Admin in each university invites an approved doctor/student identity; recipient receives email and activates with the invited verified address; role, tenant, audit, and expiry/revocation behavior match the invitation. | Cross-university invite/acceptance, wrong or unverified recipient, expired/revoked invitation, unauthorized role assignment, and hosted loopback redirect are rejected.                                                                                                                    |
| Storage             | Authorized doctor uploads to their university's private bucket; authorized signed read works only for the permitted case/participant and expires.                                                                         | Public/anonymous URL, cross-university path, student source/reference access, MIME/size/signature violations, unauthorized upload, direct delete, and expired signed URL are denied.                                                                                                       |

Before enabling UI, record policy names, role used, tenant, operation, expected result, actual result, and request ID without tokens or secret headers. Any mismatch blocks the staged rollout.
