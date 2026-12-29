# Running DENTBRIDGE on Replit

- Runtime: Node.js 24.
- Install dependencies with `npx --yes bun install --frozen-lockfile`.
- Use the Run button to start the Vite server on `0.0.0.0:3000`.
- The app uses the existing Supabase and Gemini values from Replit Secrets; do not place secret values in repository files.
- To run the unit suite without live Gemini requests, use `AI_PROVIDER=lovable npm test`. This override applies only to that command and does not change Replit Secrets.

