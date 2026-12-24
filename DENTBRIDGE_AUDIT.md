# DENTBRIDGE engineering audit

**Audit date:** 2026-12-24  
**Canonical candidate:** `ahmadabutouq060-cmd/last-mile-web-publishing`, branch `main`, starting revision `101fb1ff3a235859c1472ffd4f64372c39e52b7c`.  
**Separate repository:** `ahmadabutouq060-cmd/last` has a different, unrelated Git history and newer local work. No merge was performed.

## Findings

- The open Lovable editor is titled “Last Mile Web Publishing”; its project reference is `a1476705-7bf8-4dc6-9921-8408fece312c`. Its repository instructions say commits on the connected branch sync to Lovable. This makes the private repository the strongest source candidate, but the database view remained loading and no deployment commit was visible.
- The open Supabase dashboard reference is `kznzkzoaptslgjzaccqj`. The private repository `.env` identifies a different Lovable Cloud project. These identifiers do not match; the dashboard project may be separate or old. No database configuration was changed.
- GitHub shows `.env` tracked in the private repository. A names-only check found public Supabase URL/project/publishable-key settings and no service-role, AI, or SMTP variables. The values were not copied into this report. The Desktop archive also contains `.env`; the newly produced safe archive excludes it.
- Doctor assignment and assessment query errors were silently treated as unassigned students and zero activity. This code now throws explicit load errors, with regression tests.
- Doctor dashboard now shows draft case count and empty states with next actions.
- Denti’s existing one-step guidance is now named Dinti and has a supportive tutor boundary and a regression for diagnosis leakage.
- No course-material extraction/source-to-case pipeline, persistent clinical image provenance, or approved-source Dinti retrieval is evidenced in this source. Local code now requires a patient portrait and a doctor-reviewed case image before publication, but it does not provide durable source provenance or image annotation tables.
- Four vector rank emblems are integrated into the student progress and achievement screens. The previously generated rank PNGs were not available in the repository, so those assets were not used.
- Local code now offers server-side fictional patient portrait generation through Lovable AI and stores the result in the university-scoped `case-media` bucket. The endpoint was not called against hosted services during verification.

## Latest hosted UI review

- The current Lovable project and its published URL were inspected. The GitHub `main` reference was `101fb1ff3a235859c1472ffd4f64372c39e52b7c`; local fixes are on the separate `codex/dashboard-reliability` branch and are not deployed.
- The fictional public student demo completed the interview, exam selection, diagnosis and scripted debrief. It explicitly does not save a grade.
- The signed-in doctor workspace showed one blocked AI draft, with the verified-source publication blocker, and zero assigned students, pending reviews and assessments. No approval or publication action was taken.
- No student login, invitation email, AI image request, cross-university denial, or live RLS/Storage test was performed.

## Security and evidence limits

No live login, invitation delivery, direct RLS/Storage request, production database query, or clinical review was performed. Unit tests use mocked data/provider behavior. No production SQL or deployment was applied.

## Final continuation update — 2026-12-24

- The canonical local source is `C:\Users\LENOVO\Desktop\New folder\DENTBRIDGE-CANONICAL-BASELINE`, branch `codex/dashboard-reliability`, starting commit `01ee8fe86867022bc11ec46116f4e46c58ed8076`. The matching private GitHub branch was fetched and confirmed at the same commit; private `main` remains `101fb1ff3a235859c1472ffd4f64372c39e52b7c`.
- Added a server-only `APP_URL` origin validator for invitation links. It accepts HTTPS in hosted use and loopback HTTP only for local development. A configured canonical origin wins over the request host.
- Added `.env.example` with blank values and ignore rules for `.env*`; the pre-existing local `.env` remains on disk, unchanged, and is removed from future Git tracking. No values were copied into documentation.
- Local `.env` variable-name status: Supabase URL and publishable-key aliases are present; `SUPABASE_SERVICE_ROLE_KEY`, `APP_URL`, and `LOVABLE_API_KEY` are absent. Hosted secret and SMTP configuration remain unknown. Supabase Auth, rather than app-level SMTP variables, sends invitations.
- Course-document ingestion, persistent source/image provenance, annotation assessment, fully conversational Dinti with authorized retrieval, Playwright end-to-end tests, and hosted role/tenant checks remain unimplemented or blocked. See the final delivery report for exact boundaries.
- No Lovable schema change, production database write, or deployment was made.
- A read-only visit to the hosted `/doctor` page restored an existing doctor session and showed zero assigned students, zero cases awaiting review, zero published cases, and zero assessments. The `/demo` page identifies itself as scripted, without an account, AI request, or saved grade; this review reached its examination stage but did not complete it. Neither view verifies a real student account or tenant isolation.
- The current Lovable editor tab did not expose readable project/commit metadata, and the web reader could not access these hosts. A prior browser review observed Lovable `main` at `101fb1ff3a235859c1472ffd4f64372c39e52b7c`; this continuation did not re-confirm the deployed commit.
