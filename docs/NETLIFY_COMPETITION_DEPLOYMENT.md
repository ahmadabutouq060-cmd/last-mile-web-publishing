# DENTBRIDGE competition deployment on Netlify

This deployment profile hosts DentBridge on Netlify and connects it to the project's verified managed Lovable Cloud backend. The Netlify profile uses the official TanStack Start Vite adapter and serverless functions.

## Build and run locally

Run `npm run build:netlify` to build the Netlify target. Netlify publishes the files in `dist/client` and installs the server functions through the adapter.

The normal `npm run build` command uses the default Lovable target. It selects the Vercel target when Vercel sets `VERCEL`.

## Netlify environment variables

The build already supplies `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_SUPABASE_PROJECT_ID` from the verified Lovable Cloud connection. Remove stale Netlify overrides for these settings so the build can use the built-in configuration. The build stops if an override points at a different connection.

The Netlify server uses the same verified public connection for `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Remove any conflicting Functions overrides for these two aliases.

- `SUPABASE_SERVICE_ROLE_KEY` — private key from the same managed Lovable Cloud project. Set it in the Functions scope for each deploy context that needs authenticated account access. DentBridge uses it on the server during account loading and provisioning.
- `APP_URL` — exact Netlify production URL after the first deployment.
- `VITE_GOOGLE_AUTH_ENABLED=false` until Google OAuth is configured in this Supabase project.

Current AI case generation, Denti, and image generation still call the Lovable AI Gateway. A Supabase-only AI path requires replacing those calls and configuring an approved AI provider secret before that functionality can be called Lovable-free.

## Auth redirect settings

After the production domain exists, add its exact callback and password-recovery URLs in Supabase Auth URL Configuration. Do not add a broad `*.netlify.app` wildcard. Add Google OAuth only after the Google OAuth client is configured in the same Supabase project.

## Cost and release safety

The Netlify Free plan has a monthly usage-credit limit and can pause projects after the limit is reached. Keep auto-recharge disabled unless the project owner explicitly chooses a paid plan. A successful deploy build is not a substitute for testing sign-in, protected routes, server functions, and Supabase access from the Netlify URL.
