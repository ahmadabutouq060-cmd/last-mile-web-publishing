# DENTBRIDGE

DENTBRIDGE is a bilingual dental education platform built with TanStack Start, React, TypeScript, Supabase/Lovable Cloud, and the Lovable AI Gateway.

## Canonical source

- Private repository: [ahmadabutouq060-cmd/last-mile-web-publishing](https://github.com/ahmadabutouq060-cmd/last-mile-web-publishing)
- Canonical team branch: `main`; readiness repairs are prepared separately on `codex/readiness-latest`.
- Lovable editor: [project a1476705-7bf8-4dc6-9921-8408fece312c](https://lovable.dev/projects/a1476705-7bf8-4dc6-9921-8408fece312c)
- Candidate hosted app: [last-mile-web-publishing.lovable.app](https://last-mile-web-publishing.lovable.app/)

The separate `dentbridge-learning-studio.lovable.app` URL has not been verified as the same deployment. The currently reviewed Lovable project still points at its `main` revision; this working branch is not claimed to be published.

## Local setup

The repository includes `bun.lock`. Install the matching Bun runtime, then:

```powershell
bun install --frozen-lockfile
bun run dev
```

Keep the team's tracked public connection settings in `.env`. Use an ignored `.env.local` or server environment variables for private configuration; do not overwrite the public settings with an empty example. `VITE_*` values are exposed to the browser and must never contain server secrets. `SUPABASE_SERVICE_ROLE_KEY` and `LOVABLE_API_KEY` are server-managed secrets; in hosted environments configure them through the approved Lovable secret workflow. Set `APP_URL` to the canonical HTTPS site origin before sending hosted invitations.

Supabase Auth owns invitation email delivery. Configure its SMTP/provider and allowed redirect URLs in the intended Supabase project; this app does not read `SMTP_*` or `RESEND_API_KEY` environment variables.

## Checks

```powershell
npm test
npx tsc --noEmit
npm run lint -- --quiet
npm run build -- --logLevel error
```

The package also defines `typecheck`, `format:check`, and `check:config`. Configuration checks print presence only, never secret values. Export fictional faculty drafts with `node scripts/export-test-data.mjs`; preview the two QA account definitions with `node scripts/seed-test-workspace.mjs`. The seeder changes the backend only with `--apply` and the required private environment variables. Its live provisioning path requires verification in the intended test university.

For Replit/Node, use `npm run dev:replit`, or `npm run build:replit` followed by `npm run start:replit`. The default Lovable build remains unchanged. Importing source does not transfer database records, private credentials, or Auth redirect configuration.

## Database and deployment

`AGENTS.md` requires schema and policy changes to go through Lovable. `LOVABLE-FOLLOW-UP.md` is a proposal only. Do not run its SQL against production. Confirm the intended Lovable/Supabase project, use a staging copy, and run role and cross-university tests before publishing.
