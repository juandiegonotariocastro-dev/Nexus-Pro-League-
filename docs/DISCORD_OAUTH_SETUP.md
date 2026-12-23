# Discord OAuth configuration for NEXUS

This integration is intentionally inactive until the operator configures the secrets below in the Cloudflare Pages/Worker environment for the deployed project.

## Discord Developer Portal
1. Create an application for NEXUS PRO LEAGUE.
2. In OAuth2, add the exact redirect URL: `https://YOUR_NEXUS_DOMAIN/api/integrations/discord/callback`.
3. Keep the application client secret private. Request only the `identify` scope for account linking.

## Cloudflare secrets / variables
Set these server-side values (never in browser code or Git):
- `DISCORD_CLIENT_ID` — Discord application client ID (non-secret variable).
- `DISCORD_CLIENT_SECRET` — Discord OAuth client secret (secret).
- `DISCORD_REDIRECT_URI` — exact callback URL registered in Discord.
- `NEXUS_OAUTH_STATE_SECRET` — high-entropy random secret used to sign short-lived OAuth state.
- `SUPABASE_URL` — project URL.
- `SUPABASE_ANON_KEY` — Supabase publishable/anon key used only to validate the user's access token.
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service-role key (secret; server-side only).

## Database
Apply `supabase/migrations/20261223000100_social_connections.sql` before enabling the callback. It creates the RLS-protected account-link table. OAuth access tokens are not persisted. The callback stores only Discord user ID, display name, and avatar URL.

## Flow and safety
- A signed-in NEXUS user starts the flow; the Worker validates the Supabase access token with Supabase Auth.
- Worker signs a five-minute state payload containing the NEXUS profile UUID.
- Discord returns to the Worker callback; the Worker exchanges the code server-side and obtains the Discord identity.
- The Worker writes the link with the service-role key. The service-role key is never returned to the browser.
- Disconnect requires a valid NEXUS session and deletes only that user's Discord link.
- Bot/server automation is a separate phase and requires a Discord bot token stored as a Cloudflare secret. This account-link flow does not yet add a bot to any server or send messages.

Do not paste credentials into chat, GitHub issues, source files, or browser storage. Configure them in the Cloudflare dashboard's environment variables/secrets.
