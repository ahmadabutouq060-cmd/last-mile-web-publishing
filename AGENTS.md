<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Architecture

- Preserve the imported DentBridge TanStack Start structure and its verified-email, university-scoped access rules; the app uses Lovable Cloud for persistence.
- Invitation role grants are atomic, service-only database operations that revalidate the issuer; study-assistant history trusts only owner-scoped server-saved replies, to prevent stale authority and forged model turns.
- Public Lovable Cloud connection values have a built-in fallback in `vite.config.ts` because `.env` is untracked; keep it so builds from the repository alone still connect (never put private keys there).
- The Vercel build target in `vite.config.ts` applies only when the build runs on Vercel (`VERCEL` set); never force it for all builds, because Lovable hosting needs the default target.
- Validate public build identifiers against the verified managed Cloud connection and stop mismatched builds; never silently repoint an external deployment or embed server credentials.
