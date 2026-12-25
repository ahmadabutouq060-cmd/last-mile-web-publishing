# Performance and AI cost — 2026-12-25

No provider calls were spent on this audit. Real usage/latency/cost was not benchmarked. The following are code-level observations, not measured savings.

| Operation               | Actual behavior                                                                                                           | Cost/latency implication                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Patient turn            | `openai/gpt-6.1-sol`, low reasoning, last 24 turns, fact selection plus candidate relevance review when candidates exist. | Often two sequential calls; added correctness guard increases cost/latency. No unsupported claim of savings. |
| Grading                 | Two structured judgements over approved rubric/student evidence; lower supported verdict.                                 | Two calls and possible retry. Cache/reuse saved final reports rather than regenerating settled attempts.     |
| Guided hint             | Strong model, short bounded response, no hidden diagnosis in prompt.                                                      | Benchmark low reasoning/lighter classifier before switching.                                                 |
| Denti                   | Medium reasoning; bounded thread and attachment budgets.                                                                  | Repeated attachments are downloaded/sent with request context; no extraction cache or course passage store.  |
| Symptom search          | Content-hash cached case embeddings, batched up to 20; query embedded per search.                                         | Reuses unchanged case vectors. This is not material-to-case retrieval.                                       |
| Voice                   | STT per recording; TTS object URLs cached per message and released on cleanup.                                            | Startup-failure track leak fixed; real provider/browser behavior not measured.                               |
| Portrait/draft/handover | On-demand provider calls.                                                                                                 | Do not auto-regenerate. Approved case material still requires faculty review.                                |

The build still emits large lazy-loaded assistant/diagram/math chunks (including Mermaid/parser/Cytoscape). Core routes are code-split, but a full performance budget and authenticated mobile trace remain pending. No untested rendering-library removal or major package bump was made.

Database access generally batches queries with `Promise.all`/`.in`; signed media URLs can still generate one request per displayed object. Admin/student history queries have limits (hundreds to thousands), so totals at scale need pagination or database aggregates. This audit did not turn bounded sample statistics into purported global totals.

| Finding / severity        | Root cause / surface                                                         | Implemented action / verification                            | Remaining work                                                             |
| ------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------------- |
| COST-01 / Medium          | No persistent user/university quota, concurrent reservation or daily budget. | Input/context caps and failure behavior inspected.           | Managed budget/rate policy, abuse/concurrency tests, usage accounting.     |
| PERF-01 / Medium at scale | Client-side aggregation over capped history samples.                         | Limits documented; no fabricated completeness claims.        | Indexed DB aggregates/pagination, measured on representative staging data. |
| VOICE-01 / Medium         | Failed startup leaked granted stream.                                        | Stop tracks on constructor/start exceptions; two tests pass. | Real browser media test.                                                   |

For the missing extraction pipeline, deduplicate by source checksum/version, persist successful jobs/passages, retry failed jobs, and regenerate only changed approved sources. These are acceptance requirements, not implemented optimizations. Choose cheaper models only after Arabic/English grounding and grading benchmarks prove acceptable quality. See the skipped live benchmark in `src/test/competition-ai-benchmark.test.ts`.
