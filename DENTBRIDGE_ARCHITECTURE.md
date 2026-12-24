# DENTBRIDGE architecture

The private candidate is a TanStack Start/React application with TypeScript, Lovable AI Gateway, Supabase/Lovable Cloud-backed data, server functions, and bilingual English/Arabic screens. `AGENTS.md` assigns database schema and migration changes to Lovable.

The doctor dashboard reads casework and student activity through server functions. This update makes assignment/assessment query failures explicit and adds next-action links to empty states. Existing patient simulation uses approved case facts. Dinti remains a limited one-step hint, not retrieval over course sources.

The browser review identified the Lovable project as `Last Mile Web Publishing` and the candidate hosted URL as `last-mile-web-publishing.lovable.app`. The relationship between that app, the repository environment's Supabase URL, and the separately open Supabase dashboard is unverified. Do not infer that differently named Lovable URLs or matching project labels share a backend.

Current local test suite is Vitest. It does not exercise hosted auth, live RLS/Storage, real provider output, or clinical approval.

Invitation emails now use `APP_URL` as their canonical HTTPS origin in hosted deployments. Only loopback request origins are accepted as an unconfigured local-development fallback. The variable must be set in server configuration; it is not a browser variable.

Course-document ingestion and durable source/page citations are not present in the application schema. `LOVABLE-FOLLOW-UP.md` records additive table, policy, and storage proposals for Lovable review; no migration was applied. Patient portraits and examination images use the existing case payload/Storage path and case approval flow, but durable per-image provenance/review history is still missing.
