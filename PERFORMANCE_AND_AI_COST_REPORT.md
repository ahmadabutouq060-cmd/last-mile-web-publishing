# DENTBRIDGE — Performance & AI Cost Optimization Report (Phase 4)

## Current AI Model & Cost Profile

| Operation                               | File                                                    | Model / Strategy                                                                                | Optimization Status                                                                                                              |
| --------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Virtual patient fact selection          | `src/lib/clinical-ai.server.ts` (`patientTurn`)         | `openai/gpt-6.1-sol`, `reasoning: { effort: "low" }`, strict JSON schema, last 24 messages only | **Good**: low reasoning effort & bounded history; candidate to move to a cheaper fast classification model if gateway offers one |
| Guided tutor hint (`Denti` inside case) | `src/lib/clinical-ai.server.ts` (`guideHint`)           | `openai/gpt-6.1-sol`, `reasoning: { effort: "medium" }`                                         | **Medium**: could use `effort: "low"` for simple next-step prompts                                                               |
| Study assistant (`Denti` `/assistant`)  | `src/lib/doctor.server.ts` (`studyAssistant`)           | `openai/gpt-6.1-sol`, `reasoning: { effort: "medium" }`                                         | **Good**: attachments validated & size-capped (`<= 10 MB` total, `<= 40k` chars text); user can toggle recent context            |
| Rubric judgement                        | `src/lib/clinical-ai.server.ts` (`judgeChecklists`)     | `openai/gpt-6.1-sol`, `reasoning: { effort: "medium" }`                                         | **Appropriate**: high-stakes evaluation                                                                                          |
| Case symptom search                     | `src/lib/case-search.server.ts` (`findCasesBySymptoms`) | `google/gemini-embedding-2` with SHA-256 `content_hash` caching in `case_search_vectors`        | **Well optimized**: embeddings computed once per case version                                                                    |
| TTS / STT voice                         | `src/lib/clinical-ai.server.ts` (`speak`, `transcribe`) | `google/gemini-3.8-flash-tts`, `openai/gpt-transcribe`                                          | **Good**: audio cached client-side in `audioCache` `Map` per message                                                             |

## Build & Bundle Notes

- `vite-plugin` timing report notes `vite-tsconfig-paths` (41–46% of plugin time) — Vite 8 supports native `resolve.tsconfigPaths: true` as a future build-speed optimization.
- Production build emits large lazy-loaded chunks for `assistant` (`~1.2 MB` raw / `~375 kB` gzip due to Shiki/Streamdown syntax languages), `emacs-lisp`, `cpp`, `cytoscape`, and `mermaid`. These are already code-split away from core student/doctor routes.
- Database queries in `encounter.server.ts` (`studentDashboard`) and `case-search.server.ts` use batched `.in(...)` queries and `Promise.all(...)` to avoid N+1 patterns.

## Recommended Next Cost Optimizations

1. Add `checksum` deduplication when implementing `material_extraction_jobs` so repeated uploads of identical PDF/DOCX/PPTX files never re-run extraction.
2. Consider routing `patientTurn` intent/fact classification to a lighter model tier once benchmarked on Arabic/English clinical phrasing.
3. Evaluate removing `vite-tsconfig-paths` in favor of Vite 8 native `resolve.tsconfigPaths: true` in a follow-up PR.
