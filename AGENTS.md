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
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Standalone prototype integration decision

The project owner approved direct OpenAI calls for Milestone 3 match explanations in the standalone TanStack Start prototype. This exception to the gateway guidance above applies only to the match explanation server function. Read `OPENAI_API_KEY` from the server process environment and keep it out of browser code, public environment variables, and source control. Other Lovable-managed integrations and restrictions continue to apply.

## Frontend architecture
- Keep typed synthetic fixtures and service contracts in `src/features/meridian`. Failed or denied introduction writes leave history unchanged.
- Keep attendee selection and demo controls in the shared provider. Store synthetic introduction and consent history in the versioned browser-local store.
- Use separate content routes for discovery, directory, and introduction history; the root shell renders their outlet and each route owns its metadata.
- Keep sponsor placement logic deterministic and scoped to synthetic profiles. Tests protect tier-independent organic positions and distinct eligible featured placements. Generate OpenAI embeddings only through the local Milestone 1 script.
