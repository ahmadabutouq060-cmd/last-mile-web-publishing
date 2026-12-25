# Phase 4 master audit changelog — 2026-12-25

Base main: `5f74a919e2a600db9739f50ae808cb78a4328fb9`. Current work: `codex/master-engineering-audit`; recovery ref preserves the prior readiness checkout.

## Incremental repairs

- Retained reviewed patient relevance, independent rubric evidence review, exam/report recovery, byte validation, async editor state and bilingual demo fixes from the separate readiness work.
- Retained all team PR #1–#5 work: trusted assistant replies, atomic invitations, Denti/case pack/replay/XP, SVG/ICO favicon and punctuation fixes.
- AUTH-01 (High): fail closed on profile/status/membership lookup failures; six added account regressions, including five observed pre-fix failures.
- DATA-01 (Medium): propagate dashboard and dependent lookup failures instead of false empty/count/default settings; 22 dashboard regressions.
- TENANT-01 (High): active/same-university relationship guards, explicit feedback/encounter/assessment guards and scoped doctor queries; five denial tests. Added offline policy probe showing unresolved direct RLS exposure.
- VOICE-01 (Medium): release microphone tracks if MediaRecorder construction/start fails; two regressions.
- SETUP-01 (Low): remove rejected hardcoded `.test` identities; seeder takes private real-email environment values. Account creation deferred.
- Added private fictional fixtures, Arabic architecture/AI explanation, repeatable metadata SELECTs and audit evidence; refreshed all eight required reports.
- Kept explicit Node/Replit commands separate from default Lovable build; no hosting migration performed.

## Actual live observations

Read-only Lovable SQL verified 28 existing RLS-enabled public tables, all thirteen requested structures absent, private case/assistant buckets and the current relationship function definitions. APP_URL/AI secret names were visible; values were not retrieved. No live records, roles, policies, schema or credentials changed.

## Verification and limits

See `audit/verification.json`, `audit/unit-tests.log`, `audit/dependency-audit.json`, `audit/tenant-isolation-probe.json`, and the production report. The successful unit suite does not turn the failing policy probe or deferred authenticated/AI/voice/email tests into successes.

No destructive reset, force push, rewritten published history, production publish, main merge, generated contract edit, schema migration or backend repointing was performed. Remaining High findings are release blockers, not completed features.
