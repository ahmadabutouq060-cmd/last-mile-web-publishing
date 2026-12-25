# DENTBRIDGE — Additive Lovable Cloud Schema Upgrades

Per `AGENTS.md`, database schema changes and migrations are managed exclusively through **Lovable Cloud** (do not manually add files to `supabase/migrations/` or `drizzle/`).

The application code already computes verified XP, levels (1–10), duplicate-free XP event histories, `My Clinical Cases` aggregations, conversation replay feedback links, and quality-first leaderboard scores server-side.

To persist the remaining multi-user workflows with full Row Level Security and university isolation, apply the following **additive** tables via Lovable Cloud:

## 1. Persistent XP, Levels & Privacy-Safe Leaderboard
- `xp_rules` (`university_id`, `event_kind`, `xp_amount`, `updated_by`, `updated_at`)
  - Unique `(university_id, event_kind)`. Editable only by `admin` / `super_admin`.
- `level_thresholds` (`university_id`, `level`, `title`, `title_ar`, `min_xp`)
  - Unique `(university_id, level)`.
- `xp_transactions` (`id`, `university_id`, `student_id`, `event_id` UNIQUE, `event_kind`, `encounter_id`, `case_id`, `xp_amount`, `reason`, `created_at`)
  - Immutable (`INSERT` only from service role / server; `SELECT` own rows for students, scoped rows for assigned doctors/admins).
- `university_leaderboard_settings` (`university_id` PK, `enabled`, `show_academic_year`, `updated_by`, `updated_at`)
  - Paired with a read-only aggregate view/RPC exposing only opt-in student rank & score components (never emails, hidden answers, or private doctor notes).

## 2. Supervisor Help Requests
- `supervisor_help_requests` (`id`, `university_id`, `student_id`, `assigned_doctor_id`, `case_id`, `encounter_id`, `status` CHECK in `('Pending','In Progress','Answered','Resolved')`, `question`, `created_at`, `updated_at`, `resolved_at`)
  - Fallback routing to the university's designated `admin` when `assigned_doctor_id` is NULL.
  - RLS enforces student ownership, assigned doctor access, and strict university isolation.
- `supervisor_help_responses` (`id`, `request_id`, `author_id`, `body`, `attachment_path`, `created_at`)
  - Auditable reply history.

## 3. Daily Clinical Challenges
- `daily_challenges` (`id`, `university_id`, `scheduled_date`, `title`, `title_ar`, `objective`, `prompt`, `explanation`, `xp_reward`, `status`, `approved_by`, `approved_at`)
- `daily_challenge_attempts` (`id`, `challenge_id`, `student_id`, `answer`, `is_correct`, `xp_awarded`, `created_at`)
  - Unique `(challenge_id, student_id)` prevents duplicate rewards.

## 4. Material-to-Case Extraction & Source Grounding
- `course_materials` (`id`, `university_id`, `uploaded_by`, `storage_path`, `mime_type`, `size_bytes`, `version`, `created_at`)
- `material_extraction_jobs` (`id`, `material_id`, `status`, `error_message`, `created_at`, `completed_at`)
- `source_passages` (`id`, `material_id`, `page_or_slide`, `excerpt`, `checksum`)
- `case_source_references` (`id`, `case_id`, `passage_id`, `target_field`, `created_at`)

## Security Note: `.env` File in Git
- `.env` is currently tracked in Git containing **only public/publishable client identifiers** (`SUPABASE_PROJECT_ID`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `VITE_SUPABASE_PROJECT_ID`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_URL`), intentionally committed in `8186805` so Lovable published builds can connect.
- No `SUPABASE_SERVICE_ROLE_KEY` or `LOVABLE_API_KEY` is present in `.env`. Keep `.env` free of server secrets at all times.
