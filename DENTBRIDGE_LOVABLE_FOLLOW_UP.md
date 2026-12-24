# DENTBRIDGE Lovable follow-up

`AGENTS.md` requires Lovable-managed schema changes. Do not edit `drizzle/` or `supabase/migrations/` in this worktree and do not apply production SQL.

The detailed, additive proposal is in [`LOVABLE-FOLLOW-UP.md`](./LOVABLE-FOLLOW-UP.md). It covers doctor help requests, source metadata and case links, radiograph references/annotations, academic requirements, RLS, private Storage, application order, and rollback. It is a proposal only; Lovable must first inspect the actual hosted schema and helper signatures.

Before implementing source ingestion:

1. Confirm the correct Lovable/Supabase project relationship.
2. Review the proposal against the live schema in a staging copy.
3. Configure approved extraction, OCR (if required), malware scanning, and identifier quarantine services; report unavailable services as blocked.
4. Add server handlers and tenant-scoped policies before exposing upload UI.
5. Preserve source document version, page/section references, processing metadata, and idempotency.
6. Keep generated cases private until faculty reviews the exact version.
7. Verify allowed and denied access across two test universities before pilot.

