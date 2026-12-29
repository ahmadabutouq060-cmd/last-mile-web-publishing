# DENTBRIDGE production audit, 29 December 2026

## 1. Overall health
The public site is healthy. It is **not yet ready for real students, doctors and administrators**: two doctor workflows fail against the live database (fixed in code, not yet published), one tenant-isolation repair is recorded as not applied, and no signed-in journey was tested in a browser.

## 2. Pages inspected (published site)
/, /login, /demo, /privacy, /terms, /support, /reset-password, /auth/callback, /cases, /dashboard, /doctor, /admin, /university, /profile, /history, /progress, /assistant, /review and an unknown URL. Each at 1440, 768 and 390 px, in English and Arabic (RTL). Signed out, protected pages show a sign-in prompt.

## 3. Features tested
Page loading, console errors, failed requests, broken images, horizontal overflow, unnamed controls, internal links, anonymous database and file-listing access, secret leakage in browser files, live database structure and data consistency (counts only), dependency, static-code and privacy scans.

## 4. Tests passed
- 247 of 247 unit and integration tests (run with AI_PROVIDER=lovable so no live Gemini calls), type check, lint.
- No page errors, broken images or horizontal overflow on public pages. The only console error was the expected one for the unknown URL.
- All 16 internal links found returned 200.
- Anonymous reads of all 41 tables were refused. Anonymous file listings returned nothing.
- 353 published JavaScript files contained neither the service-role key, the Gemini key nor the session secret.
- Data counts: no cross-university assignments or group memberships, no duplicate assessments, no completed attempt without an assessment, no published case missing its parts.
- Static-code scan: 0 findings.

## 5. Tests failed
- Live database lacks the function `clinician_case_review_notes`.
- Live table `source_passages` lacks the column `page_number`.
- The 404 page stayed English in Arabic.

The production build was not rerun after these fixes. No end-to-end suite exists for signed-in journeys.

## 6-7. Confirmed bugs, root causes, fixes
| Issue | Severity | Root cause | Fix | Verification |
|---|---|---|---|---|
| Doctors cannot open the case editor, so cannot edit, approve or publish | P1 | The database script that adds the review-notes function never reached the live database | `casework.server.ts`: if the function is missing, read the notes with the same doctor and university checks | Missing function confirmed live; fix covered by unit tests; signed-in flow NOT TESTED |
| Course material cannot be registered | P1 | The table already existed, so "create table if not exists" never added `page_number` | `materials.server.ts`: fall back to `page_or_slide`; remove the material if its passages fail to save | Missing column confirmed live; fallback covered by unit tests (the cleanup step is not); live upload NOT TESTED |
| 404 page ignores Arabic | P3 | It renders outside the language provider | `__root.tsx`: give the 404 and error screens a provider | Checked in the preview in both languages; 2 new tests. The error screen itself was not triggered |

## 8. Files changed
`src/lib/casework.server.ts`, `src/lib/materials.server.ts`, `src/routes/__root.tsx`, `src/test/live-schema-fallbacks.test.ts`, `src/test/not-found-language.test.tsx`, and this report.

## 9. Database changes
None. Recommended, through Lovable, on a staging copy first:
1. `docs/TENANT_01_RLS_REPAIR.sql`
2. `drizzle/migrations/0006_protect_private_review_notes.sql`
3. `ALTER TABLE public.source_passages ADD COLUMN IF NOT EXISTS page_number integer NOT NULL DEFAULT 1 CHECK (page_number > 0);`

## 10. Security findings
- **High, not verified live: TENANT-01.** The repository's audit notes say a former university's doctor can still read a moved student's profile directly, and that the repair is not applied. No such cross-university rows exist today.
- **Medium, not verified live: private review notes.** Script 0006 also stops students reading review notes directly. Its function is missing, so the restriction is probably missing too. Both published cases have notes. Confirm with a test student account.
- The status of the other access rules on the live database could not be read.
- Sign-up is open, with email confirmation required.
- Seen in code, not reproduced: no per-user rate limit on patient chat or voice transcription; parallel hint requests may exceed the hint cap; the suspended-account check allows access if its own lookup fails.
- The published site sends HSTS. No content-security or framing header appeared on the home page.
- Dependencies: 0 critical, 22 high, 5 moderate, 2 low advisory entries. The high ones are in `tar` (build tooling) and `parse5` 7 (test tooling); neither appears as a library in the server build. Not upgraded.
- The privacy scan flagged `scripts/seed-test-doctors.mjs`. It logs test emails but not passwords, so the password part is a false positive. It can reset those accounts' passwords, so do not run it on production.

## 11. Performance (single run from this workspace)
| Page | Largest paint | Full load | Transferred |
|---|---|---|---|
| Home | 3.2 s | 3.9 s | 1.37 MB |
| Login | 1.1 s | 2.2 s | 1.07 MB |
| Case library (signed out) | 1.2 s | 2.4 s | 1.13 MB |
| Dashboard (signed out) | 2.8 s | 2.2 s | 1.18 MB |

The home page is somewhat slow. No optimisation made. Database query speed, memory and AI latency were NOT TESTED.

## 12. Responsive design
No layout faults found on public pages; screenshots were reviewed for desktop English and phone Arabic. Signed-in dashboards were NOT TESTED.

## 13. External limitations
No support address is configured (the Support page says so). Gemini is on the free tier with quota limits. The database is managed through Lovable.

## 14. Remaining manual tests (need dedicated test accounts)
Sign-in, sign-out, session and password reset; full student case journey, XP and leaderboard; virtual patient and Denti behaviour, including prompt injection and both languages; doctor review, approval, publishing and feedback; material upload; administrator actions; cross-university access with two test universities.

## 15. Readiness and scores
Judgement calls, not measurements. Untested areas lower them.

| Area | Score / 100 |
|---|---|
| Functionality | 50 |
| Security | 60 |
| Database integrity | 55 |
| UI/UX (public pages) | 80 |
| Performance | 70 |
| Reliability | 60 |
| Production readiness | 45 |

**Next:** publish the fixes, apply the three database changes, then run section 14.
