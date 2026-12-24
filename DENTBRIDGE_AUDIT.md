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
- No course-material extraction/source-to-case pipeline, clinical image provenance gate, or approved-source Dinti retrieval is evidenced in this source.

## Security and evidence limits

No live login, invitation delivery, direct RLS/Storage request, production database query, or clinical review was performed. Unit tests use mocked data/provider behavior. No production SQL or deployment was applied.

