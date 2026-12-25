# DENTBRIDGE

DENTBRIDGE is a bilingual dental education platform built with TanStack Start, React, TypeScript, Supabase/Lovable Cloud, and the Lovable AI Gateway.

## Canonical source

- Private repository: [ahmadabutouq060-cmd/last-mile-web-publishing](https://github.com/ahmadabutouq060-cmd/last-mile-web-publishing)
- Primary branch: `main` (Phase 4 audit branch: `codex/phase-4-full-audit`)
- Lovable editor: [project a1476705-7bf8-4dc6-9921-8408fece312c](https://lovable.dev/projects/a1476705-7bf8-4dc6-9921-8408fece312c)
- Candidate hosted app: [last-mile-web-publishing.lovable.app](https://last-mile-web-publishing.lovable.app/)

The separate `dentbridge-learning-studio.lovable.app` URL has not been verified as the same deployment. The currently reviewed Lovable project still points at its `main` revision; this working branch is not claimed to be published.

## Local setup

The repository includes `bun.lock`. Install the matching Bun runtime, then:

```powershell
bun install --frozen-lockfile
Copy-Item .env.example .env
bun run dev
```

Fill `.env` only with configuration from the project's owner. Do not commit `.env`. `VITE_*` values are exposed to the browser and must never contain server secrets. `SUPABASE_SERVICE_ROLE_KEY` and `LOVABLE_API_KEY` are server-managed secrets; in hosted environments configure them through the approved Lovable secret workflow. Set `APP_URL` to the canonical HTTPS site origin before sending hosted invitations.

Supabase Auth owns invitation email delivery. Configure its SMTP/provider and allowed redirect URLs in the intended Supabase project; this app does not read `SMTP_*` or `RESEND_API_KEY` environment variables.

## Checks

```powershell
npm test
npx tsc --noEmit
npm run lint -- --quiet
npm run build -- --logLevel error
```

The package does not define `typecheck` or `format:check` scripts; run `npx tsc --noEmit` and `npx prettier --check .` directly. See `DENTBRIDGE_TEST_REPORT.md` for current verification results.

## Database and deployment

`AGENTS.md` requires schema and policy changes to go through Lovable. `LOVABLE-FOLLOW-UP.md` is a proposal only. Do not run its SQL against production. Confirm the intended Lovable/Supabase project, use a staging copy, and run role and cross-university tests before publishing.
