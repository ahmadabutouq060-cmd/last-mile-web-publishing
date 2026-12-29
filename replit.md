# Running DENTBRIDGE on Replit

- Runtime: Node.js 24.
- Install dependencies with `npx --yes bun install --frozen-lockfile`.
- Use the Run button to start the Vite server on `0.0.0.0:3000`.
- The app uses the existing Supabase and Gemini values from Replit Secrets; do not place secret values in repository files.
- Run the unit suite with `npm test`. Tests that mock the AI gateway must stub `AI_PROVIDER=lovable`, or the workspace's Gemini setting sends them to live Gemini.

