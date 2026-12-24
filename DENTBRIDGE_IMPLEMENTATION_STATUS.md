# DENTBRIDGE implementation status

**Canonical source starting revision:** `101fb1ff3a235859c1472ffd4f64372c39e52b7c`  
**Local implementation branch:** `codex/dashboard-reliability` (based on the private repository’s `main`).

| Area | Status | Evidence and limitation |
| --- | --- | --- |
| Doctor dashboard data errors | COMPLETE AND TESTED | Assignment and assessment query errors now throw instead of yielding false zero values; regression tests added. |
| Doctor dashboard actions | COMPLETE AND TESTED | Draft count added; empty case and assessment states link to the next useful action. |
| Dinti | PARTIALLY IMPLEMENTED | Named supportive next-step hint with leakage fallback test; no source-grounded conversational retrieval. |
| Authentication and role checks | IMPLEMENTED — HOSTED VERIFICATION REQUIRED | Present in source; no real role accounts or hosted rejection checks were run. |
| Case lifecycle | IMPLEMENTED — HOSTED VERIFICATION REQUIRED | Existing draft/review/approve/publish code; live version approval and RLS remain unverified. |
| Course source ingestion | BLOCKED BY EXTERNAL DEPENDENCY | Requires Lovable-managed schema, private storage policies, extraction/scanning service, and authorized course material. Proposal is in `LOVABLE-FOLLOW-UP.md`. |
| Clinical image provenance | NOT IMPLEMENTED | Existing uploads do not establish provenance or expert review. |
| Playwright and live tenant tests | NOT IMPLEMENTED | No isolated hosted accounts/environment were available. |
| Production configuration/deployment identity | BLOCKED BY EXTERNAL DEPENDENCY | Lovable project, private repository config, and open Supabase dashboard identifiers differ; owner must confirm intended backend before publish. |

