# DENTBRIDGE architecture

The private candidate is a TanStack Start/React application with TypeScript, Lovable AI Gateway, Supabase/Lovable Cloud-backed data, server functions, and bilingual English/Arabic screens. `AGENTS.md` assigns database schema and migration changes to Lovable.

The doctor dashboard reads casework and student activity through server functions. This update makes assignment/assessment query failures explicit and adds next-action links to empty states. Existing patient simulation uses approved case facts. Dinti remains a limited one-step hint, not retrieval over course sources.

The browser-visible Lovable project ID and repository `.env` project ID align with the `last-mile-web-publishing` project naming context; the separately open Supabase dashboard has a different project reference. The precise service relationship is unverified. Never infer deployment identity from matching branding alone.

Current local test suite is Vitest. It does not exercise hosted auth, live RLS/Storage, real provider output, or clinical approval.

