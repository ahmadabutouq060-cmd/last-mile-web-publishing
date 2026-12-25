# Lovable follow-up

`AGENTS.md` assigns all schema and migration changes to Lovable. Do not edit `drizzle/` or `supabase/migrations/` and do not apply the proposal to production.

The implementation handoff is in [`LOVABLE-FOLLOW-UP.md`](./LOVABLE-FOLLOW-UP.md). It contains the existing doctor-help, source, radiograph, academic and notification proposals plus the final source-passage, processing, image-provenance and version-review delta. It documents RLS roles, Storage requirements, order, staging verification and rollback considerations.

Before any schema work:

1. Confirm that Lovable project `a1476705-7bf8-4dc6-9921-8408fece312c` and private repository `ahmadabutouq060-cmd/last-mile-web-publishing` are the intended project pair.
2. Resolve the Supabase project-reference mismatch. Do not repoint a project based on branding or local environment aliases.
3. Have Lovable inspect the live schema, role helpers, current RLS, Storage policies and assignment relationships in staging.
4. Configure an approved PDF/DOCX/PPTX extraction service, malware scanning and OCR if needed. These are not configured in this repository.
5. Apply additive tables and restrictive policies in staging, then verify allowed and denied operations using isolated users in two universities.
6. Connect server handlers and upload UI only after staging authorization passes. Keep faculty approval required for each exact case version and image.

No database change is claimed as applied.
