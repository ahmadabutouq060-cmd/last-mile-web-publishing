# Running DENTBRIDGE on Replit

- Runtime: Node.js 24.
- Install dependencies with `npx --yes bun install --frozen-lockfile`. `scripts/post-merge.sh` runs this automatically after a task merges.
- Use the Run button to start the Vite server on `0.0.0.0:3000`.
- The app uses the existing Supabase and Gemini values from Replit Secrets; do not place secret values in repository files.
- Run the unit suite with `npm test`. Unit tests cannot make real network requests: `src/test/setup.ts` blocks `fetch` to outside hosts and fails the test. Tests that mock the AI gateway must still stub `AI_PROVIDER=lovable`, or the workspace's Gemini setting routes them to Gemini, where the guard blocks them.
- To check that the published build starts and loads, run `npm run verify:replit`. It builds, starts the server on a free port, opens the home, sign-in, password reset, privacy, terms, support and student, doctor and admin dashboard screens in Chromium, then the admin screens, the doctor's student list and detail, and the student's My groups screen, fails on any browser error, makes read-only requests to check the sign-in and data service, and makes no live AI calls. The signed-in screens use the made-up accounts and data in `scripts/verify-stand-ins.ts` and read no live data; add a reply there when one of these screens starts calling a new server function, and list a new screen under its role's `screens`. The type check compares each reply with that function's return type, so update the stand-ins when a reply changes shape; keep a sample row in every list. The `blank-page` validation check installs from the lockfile and runs it.
- The saved `test` validation check runs the suite with the AI keys removed, `AI_PROVIDER=lovable`, two workers and longer time limits for the database tests.
- The `lockfile` validation check runs `node scripts/check-lockfile.mjs`, which fails if `bun.lock` holds a Replit-internal package address that Netlify and Lovable cannot reach.
- `npm run audit:deps` (the `audit` validation check) fails when an installed package has a known high or critical security flaw. `docs/DEPENDENCY_AUDIT.md` says what to do and lists the accepted findings.
