# DENTBRIDGE — Full Codebase Audit (Phase 4)

## Scope Inspected

- `src/routes/` (student, doctor, university, super_admin, auth, legal, demo routes)
- `src/components/` (`clinical-shell.tsx`, `encounter/`, `doctor/`, `ai-elements/`, `ui/`)
- `src/lib/` (73 server functions in `dentbridge.functions.ts`, `account.server.ts`, `encounter.server.ts`, `doctor.server.ts`, `casework.server.ts`, `admin.server.ts`, `case-search.server.ts`, `assistant-attachments.server.ts`, `clinical-ai.server.ts`, `xp.ts`, `replay.ts`, `voice.ts`)
- `src/test/` (31 test files)
- `drizzle/` (schema + 6 migrations)

## Findings

| Severity   | Finding                                                                                      | Root Cause                                                                        | Affected File(s)                                                                                                  | Fix / Status                                                                        | Verification                                                  |
| ---------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| **Medium** | ESLint/Prettier failure on `origin/main` (`d3887e6`)                                         | Multi-line ternary formatting in `case-editor.tsx`                                | `src/components/doctor/case-editor.tsx:516`                                                                       | Fixed with `npx prettier --write src/components/doctor/case-editor.tsx`             | `npx eslint src/components/doctor/case-editor.tsx` (0 errors) |
| **Low**    | 28 pre-existing `react-refresh/only-export-components` and 1 unused `eslint-disable` warning | Co-located helper/constant exports in component files and generated `models.d.ts` | `src/components/ui/*`, `src/components/ai-elements/*`, `src/lib/i18n.tsx`, `src/generated/ai-gateway/models.d.ts` | Documented; left untouched to avoid churn outside Phase 4 scope                     | `npm run lint` (0 errors, 28 warnings)                        |
| **Low**    | `npm audit --omit=dev` transitive findings (previously noted in `LOVABLE-FOLLOW-UP.md`)      | `@streamdown/mermaid` -> `mermaid` -> nested `katex` dependency chain             | `package.json` / `bun.lock`                                                                                       | Major upgrades deferred to avoid breaking changes without staged regression testing | Documented                                                    |
| **Low**    | `/demo` test emits React DOM warning (`empty string href` and `<html>` inside `<div>`)       | Rendered full root route shell inside jsdom                                       | `src/test/demo-render.test.tsx`                                                                                   | Non-blocking; test passes                                                           | `npm test` (passed)                                           |

## Clean Checks Confirmed

- **73/73** server functions in `src/lib/dentbridge.functions.ts` use `.middleware([requireAccount])` or `.middleware([requireSupabaseAuth])`.
- Zero `eval()`, `new Function`, `innerHTML`, `outerHTML`, or `document.write` occurrences across `src/`.
- Zero `TODO`/`FIXME`/`@ts-ignore`/`@ts-expect-error`/`catch {}` occurrences in `src/routes/*.tsx`.
- Only one `dangerouslySetInnerHTML` usage in the codebase: shadcn `src/components/ui/chart.tsx:73` (theme CSS injection).
- `npx tsc --noEmit`: **0 errors**.
- `npm test`: **31/31 test files, 180/180 tests passed**.
