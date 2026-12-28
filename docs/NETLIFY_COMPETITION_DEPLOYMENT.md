# DENTBRIDGE competition deployment on Netlify

This deployment profile keeps Supabase as the application backend and preserves the existing Vercel build. Netlify is only the web host. The Netlify profile uses the official TanStack Start Vite adapter and serverless functions.

## Build and run locally

Run `npm run build:netlify` to build the Netlify target. Netlify publishes the files in `dist/client` and installs the server functions through the adapter.

The normal `npm run build` command continues to produce the existing Vercel target.

## Netlify environment variables

Add these in the Netlify project’s environment-variable settings. Never put private values in this file or in GitHub.

- `VITE_SUPABASE_URL` — public browser setting for the confirmed Supabase project.
- `VITE_SUPABASE_PUBLISHABLE_KEY` — public browser key for the same project.
- `SUPABASE_URL` — server-side URL for the same project.
- `SUPABASE_PUBLISHABLE_KEY` — server-side publishable key used by authenticated server requests.
- `SUPABASE_SERVICE_ROLE_KEY` — server-only privileged key. Do not prefix it with `VITE_`.
- `APP_URL` — exact Netlify production URL after the first deployment.
- For the ASU Supabase project (`kznzkzoaptslgjzaccqj`), the Netlify build enables Google when
  the browser and server settings both point to that project and use the same publishable key.
  An alternate host can select this profile explicitly with `DENTBRIDGE_BACKEND=asu-supabase`.

Current AI case generation, Denti, and image generation still call the Lovable AI Gateway. A Supabase-only AI path requires replacing those calls and configuring an approved AI provider secret before that functionality can be called Lovable-free.

## Auth redirect settings

After the production domain exists, add its exact callback and password-recovery URLs in Supabase Auth URL Configuration. Do not add a broad `*.netlify.app` wildcard. Add Google OAuth only after the Google OAuth client is configured in the same Supabase project.

## Cost and release safety

The Netlify Free plan has a monthly usage-credit limit and can pause projects after the limit is reached. Keep auto-recharge disabled unless the project owner explicitly chooses a paid plan. A successful deploy build is not a substitute for testing sign-in, protected routes, server functions, and Supabase access from the Netlify URL.
