# DENTBRIDGE deployment and AI handoff

The canonical source is `ahmadabutouq060-cmd/last-mile-web-publishing`, branch `main`.
The direct Gemini integration is server-side. The owner authorized it for the external
deployment. Lovable remains the default provider for its existing managed deployment.

## Replit

Import the GitHub repository. Use Node 24. The committed `.replit` file defines the
development command and a production Node build. Install with the committed Bun lock
(`npx --yes bun install --frozen-lockfile`). Production builds use `npm run build:replit`
and start with `npm start`. The built server entry is `.output/server/index.mjs`.
Set HOST to `0.0.0.0` and PORT to the platform's assigned port.

Run unit tests with a command-local provider override so the gateway mocks do not
inherit the live Gemini setting from Replit Secrets:

```sh
AI_PROVIDER=lovable npm test
npx tsc --noEmit
npm run lint -- --quiet
npm run build:replit
```

This override applies only to that test command. Keep the app's `AI_PROVIDER=gemini`
Secret unchanged. The direct-provider unit tests mock their own Gemini requests.
Replit's generated `.cache/` directory is excluded from Git and ESLint; its
workspace-generated `.local/` tools are also excluded from ESLint.

Configure Secrets using `.env.example`. The ASU deployment needs:

- `VITE_SUPABASE_URL` and `SUPABASE_URL` both set to `https://kznzkzoaptslgjzaccqj.supabase.co`.
- `VITE_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_PUBLISHABLE_KEY` with the matching public key.
- `VITE_SUPABASE_PROJECT_ID=kznzkzoaptslgjzaccqj`.
- `SUPABASE_SERVICE_ROLE_KEY` supplied privately by the owner.
- `APP_URL` set to the actual HTTPS deployment origin.
- `AI_PROVIDER=gemini`, `GEMINI_MODEL=gemini-3.5-flash-lite` and private `GEMINI_API_KEY`.
- `GEMINI_FREE_TIER_CONFIRMED=true` only after checking Google AI Studio shows Free tier.
- `INVITATION_EMAIL_ALLOWLIST` containing only owner-approved invitation recipients.

Add the actual deployment origin's `/auth/callback` and `/reset-password` URLs to the
existing Supabase Auth redirect allowlist. Keep the existing Google OAuth client and
Supabase callback configuration. Credentials belong in hosting secrets and never Git.

## AI behavior and costs

Gemini uses `POST https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent`.
The key travels in the server request header. The assistant retains the dental tutor
instructions, trusted saved assistant turns and owner-scoped attachment reads. Patient
selection, relevance checking, hints, case drafts, handovers and rubric assessments use
the same provider while retaining approved facts, JSON schemas and Zod validation.
The provider adapter returns completed text to existing consumers. It does not stream
partial provider tokens to the learner.

Google AI Studio showed the owner's matching project on Free tier on 2026-12-28.
Google controls quota and billing. The confirmation flag cannot verify or freeze the
Google billing tier. Leave billing disabled. Exhausted quota produces an error, without
automatic retries, provider changes, search grounding or paid-tool calls.
Free-tier content may be used to improve Google services. Use fictional educational
cases and de-identified study material. AI output still requires faculty verification.

Speech synthesis, transcription, embeddings and generated case images continue using
the existing Lovable gateway and require its valid managed credential. Direct Gemini
text support does not activate these capabilities. Patient simulations also require
a doctor-authored, reviewed and published case in the intended university database.

## Verification

Run `npx tsc --noEmit`, `npm test -- --maxWorkers=2` and the relevant build command.
Provider tests use synthetic content and mocked transport. Live verification must test
the deployed assistant separately. A passing build is insufficient to establish live AI
access or medical accuracy. Never claim complete clinical validation from unit tests.

Verified on 2026-12-28: 238 tests across 42 files passed, TypeScript and changed-file
lint passed, both deployment builds succeeded, and the Node entry served HTTP 200.
After installing dependencies independently from `bun.lock` and bypassing the Netlify
function cache, the production assistant returned an Arabic dental explanation through
Gemini and saved the reply successfully. Public homepage, demo, login, privacy and
password-reset routes returned HTTP 200. The answer was not clinically validated.
The ASU library had zero published cases, so a full live patient encounter and assessment
could not be tested. Speech, image generation and semantic search were not verified live.
