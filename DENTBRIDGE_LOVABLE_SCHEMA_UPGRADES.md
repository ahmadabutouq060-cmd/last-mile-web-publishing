# DENTBRIDGE — Additive Lovable Cloud Schema & Release Handoff

> **IMPORTANT (`AGENTS.md`)**: Do **not** manually add or edit files in `supabase/migrations/` or `drizzle/`.
> Schema changes, RLS policies, and Storage buckets must be applied through **Lovable Cloud** (staging first, then verified before production).
> **Ready-to-apply SQL reference**: [`docs/LOVABLE_CLOUD_ADDITIVE_SCHEMA.sql`](./docs/LOVABLE_CLOUD_ADDITIVE_SCHEMA.sql) (syntax, FKs, `UNIQUE` constraints, indexes, and 2-university RLS validated in isolated PGlite via `src/test/additive-schema-proposal.test.ts`).
> **Status**: Proposal only — **NOT applied to any live database yet.**

---

## Pre-Flight Identity Check (Must Resolve Before Any Schema Work)

1. Confirm Lovable project `a1476705-7bf8-4dc6-9921-8408fece312c` (`Last Mile Web Publishing`) is paired with private GitHub repo `ahmadabutouq060-cmd/last-mile-web-publishing`.
2. Confirm the canonical Supabase backend (`SUPABASE_PROJECT_ID="odmpbxolfqmbtgqosrqd"`, `SUPABASE_URL="https://c--6ac61c7a-2648-4741-a411-f77246393399-prod.lovable.cloud"`). Do not repoint projects automatically.
3. Verify server-only secrets in Lovable Cloud Secrets (never in `VITE_*` or Git):
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `LOVABLE_API_KEY`
   - `APP_URL` (canonical HTTPS production origin)
4. Verify Supabase Auth email delivery, sender identity, and allowed redirect URLs: `/auth/callback` and `/reset-password`.
5. Keep `.env` limited to **public/publishable** client identifiers only (committed in `8186805` for Lovable builds).

---

## Additive Schema Specification (13 Structures)

All tables use `uuid PRIMARY KEY DEFAULT gen_random_uuid()`, UTC `timestamptz`, strict foreign keys to existing `universities(id)`, `profiles(id)`, `clinical_cases(id)`, and `encounters(id)`, and **university-scoped RLS** reusing existing `has_role(...)`, `my_university()`, `is_clinician()`, `is_super_admin()`, and `visible_student_ids()`.

### 1. Gamification & Leaderboard (Persistent)

1. **`xp_rules`**
   - `id uuid PK`, `university_id uuid FK -> universities(id) ON DELETE CASCADE`, `event_kind text NOT NULL`, `xp_amount integer NOT NULL CHECK (xp_amount >= 0)`, `updated_by uuid FK -> profiles(id)`, `updated_at timestamptz DEFAULT now()`.
   - `UNIQUE (university_id, event_kind)`.
   - RLS: `SELECT` members of same university; `INSERT/UPDATE/DELETE` `admin` of same university or `super_admin`.
2. **`level_thresholds`**
   - `id uuid PK`, `university_id uuid FK -> universities(id) ON DELETE CASCADE`, `level integer NOT NULL CHECK (level BETWEEN 1 AND 20)`, `title text NOT NULL`, `title_ar text NOT NULL`, `min_xp integer NOT NULL CHECK (min_xp >= 0)`.
   - `UNIQUE (university_id, level)`.
   - RLS: `SELECT` members of same university; `INSERT/UPDATE/DELETE` `admin` of same university or `super_admin`.
3. **`xp_transactions`** (Immutable Ledger)
   - `id uuid PK`, `university_id uuid FK -> universities(id) ON DELETE CASCADE`, `student_id uuid FK -> profiles(id) ON DELETE CASCADE`, `event_id text NOT NULL UNIQUE`, `event_kind text NOT NULL`, `encounter_id uuid FK -> encounters(id) ON DELETE SET NULL`, `case_id uuid FK -> clinical_cases(id) ON DELETE SET NULL`, `xp_amount integer NOT NULL CHECK (xp_amount > 0)`, `reason text NOT NULL`, `created_at timestamptz DEFAULT now()`.
   - Indexes: `(student_id, created_at DESC)`, `(university_id, created_at DESC)`.
   - RLS: `SELECT` own rows (`student_id = auth.uid()`), assigned doctor (`student_id = ANY(visible_student_ids())`), same-university `admin`, or `super_admin`. **No client `INSERT`/`UPDATE`/`DELETE`** (service-role / server only).
4. **`university_leaderboard_settings`**
   - `university_id uuid PK FK -> universities(id) ON DELETE CASCADE`, `enabled boolean NOT NULL DEFAULT false`, `show_academic_year boolean NOT NULL DEFAULT true`, `updated_by uuid FK -> profiles(id)`, `updated_at timestamptz DEFAULT now()`.
   - RLS: `SELECT` members of same university; `UPDATE` same-university `admin` or `super_admin`.
5. **Privacy-Safe Leaderboard View (`university_leaderboard_v`)**
   - `SECURITY INVOKER` or controlled RPC returning only `(university_id, display_alias, academic_year, total_xp, level, unique_cases_completed, ranking_score, rank_position)` when `university_leaderboard_settings.enabled = true`.
   - Never expose student emails, hidden answer keys, raw transcripts, or private doctor notes.

### 2. Supervisor Help Requests

6. **`supervisor_help_requests`**
   - `id uuid PK`, `university_id uuid FK -> universities(id) ON DELETE CASCADE`, `student_id uuid FK -> profiles(id) ON DELETE CASCADE`, `assigned_doctor_id uuid FK -> profiles(id) ON DELETE SET NULL`, `case_id uuid FK -> clinical_cases(id) ON DELETE SET NULL`, `encounter_id uuid FK -> encounters(id) ON DELETE SET NULL`, `status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending','In Progress','Answered','Resolved'))`, `question text NOT NULL`, `created_at timestamptz DEFAULT now()`, `updated_at timestamptz DEFAULT now()`, `resolved_at timestamptz`.
   - Indexes: `(university_id, status, created_at DESC)`, `(assigned_doctor_id, status)`, `(student_id, created_at DESC)`.
   - Routing rule: if `assigned_doctor_id IS NULL`, route to the university's `admin` role.
   - RLS: students `INSERT/SELECT` own rows only; assigned doctor `SELECT/UPDATE` assigned rows within university; same-university `admin` `SELECT/UPDATE` within university; `super_admin` read/audit.
7. **`supervisor_help_responses`**
   - `id uuid PK`, `request_id uuid FK -> supervisor_help_requests(id) ON DELETE CASCADE`, `author_id uuid FK -> profiles(id)`, `body text NOT NULL`, `attachment_path text`, `created_at timestamptz DEFAULT now()`.
   - Append-only history; RLS mirrors parent request participants within same university.

### 3. Daily Clinical Challenges

8. **`daily_challenges`**
   - `id uuid PK`, `university_id uuid FK -> universities(id) ON DELETE CASCADE`, `scheduled_date date NOT NULL`, `title text NOT NULL`, `title_ar text NOT NULL DEFAULT ''`, `objective text NOT NULL`, `prompt text NOT NULL`, `answer_key jsonb NOT NULL`, `explanation text NOT NULL`, `xp_reward integer NOT NULL DEFAULT 20 CHECK (xp_reward >= 0)`, `status text NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft','Approved','Published','Archived'))`, `approved_by uuid FK -> profiles(id)`, `approved_at timestamptz`, `created_at timestamptz DEFAULT now()`.
   - `UNIQUE (university_id, scheduled_date)`.
   - Keep `answer_key` unreadable directly to students (serve via server function only after submission).
9. **`daily_challenge_attempts`**
   - `id uuid PK`, `challenge_id uuid FK -> daily_challenges(id) ON DELETE CASCADE`, `student_id uuid FK -> profiles(id) ON DELETE CASCADE`, `answer text NOT NULL`, `is_correct boolean`, `xp_awarded integer NOT NULL DEFAULT 0`, `created_at timestamptz DEFAULT now()`.
   - `UNIQUE (challenge_id, student_id)` prevents duplicate rewards.

### 4. Material-to-Case Extraction & Source Grounding

10. **`course_materials`**
    - `id uuid PK`, `university_id uuid FK -> universities(id) ON DELETE CASCADE`, `uploaded_by uuid FK -> profiles(id)`, `storage_path text NOT NULL`, `original_filename text NOT NULL`, `mime_type text NOT NULL`, `size_bytes bigint NOT NULL CHECK (size_bytes > 0)`, `checksum text NOT NULL`, `version integer NOT NULL DEFAULT 1`, `created_at timestamptz DEFAULT now()`.
    - Private Storage bucket; never student-readable.
11. **`material_extraction_jobs`**
    - `id uuid PK`, `material_id uuid FK -> course_materials(id) ON DELETE CASCADE`, `status text NOT NULL CHECK (status IN ('Queued','Processing','Succeeded','Failed'))`, `error_message text`, `created_at timestamptz DEFAULT now()`, `completed_at timestamptz`.
    - Deduplicate: skip re-extraction when a `Succeeded` job already exists for the same `checksum`.
12. **`source_passages`**
    - `id uuid PK`, `material_id uuid FK -> course_materials(id) ON DELETE CASCADE`, `page_or_slide text`, `excerpt text NOT NULL`, `checksum text NOT NULL`, `created_at timestamptz DEFAULT now()`.
13. **`case_source_references`**
    - `id uuid PK`, `case_id uuid FK -> clinical_cases(id) ON DELETE CASCADE`, `passage_id uuid FK -> source_passages(id) ON DELETE RESTRICT`, `target_field text NOT NULL`, `created_at timestamptz DEFAULT now()`.
    - Draft-only gate: every generated case stays `Draft` until a qualified doctor approves that exact version.

---

## Staging Verification Matrix (Before Production Publish)

Run with **2 isolated test universities (U1, U2)**, **2 doctors (D1 in U1, D2 in U2)**, and **2 students (S1 in U1, S2 in U2)**:

- S1 cannot read S2's `xp_transactions`, `encounters`, `supervisor_help_requests`, or `daily_challenge_attempts`.
- S1 cannot `INSERT` into `xp_transactions` or read `daily_challenges.answer_key` before submitting.
- D1 cannot read S2's or U2's help requests, `course_materials`, or `case_source_references`.
- Duplicate `xp_transactions.event_id` and duplicate `daily_challenge_attempts (challenge_id, student_id)` are rejected by DB constraints.
- When `supervisor_help_requests.assigned_doctor_id IS NULL`, U1's `admin` sees and can resolve it; U2's `admin` cannot.
- When `university_leaderboard_settings.enabled = false`, `university_leaderboard_v` returns 0 rows for students.
