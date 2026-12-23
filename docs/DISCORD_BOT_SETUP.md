# Discord HTTP interactions for NEXUS PRO LEAGUE

NEXUS can receive and answer Discord slash-command interactions through Cloudflare Pages Functions without running a VPS and without a Discord bot token. Discord signs every interaction; the Worker verifies the Ed25519 signature and answers PING and command requests.

## Required application settings

- `DISCORD_CLIENT_ID` — Discord Application ID (plain variable).
- `DISCORD_PUBLIC_KEY` — Discord Public Key from General Information (plain variable).
- `DISCORD_CLIENT_SECRET` — Discord OAuth2 Client Secret (secret). Used only for the OAuth2 client-credentials grant to register slash commands and for the existing account-linking flow.
- `NEXUS_DISCORD_SETUP_SECRET` — independent random secret of at least 32 characters to protect the command-registration endpoint.
- Existing Supabase and OAuth secrets remain required only for linking Discord accounts to NEXUS profiles.

**A bot token is not required for the current slash-command feature.** Discord documents that application commands can work without a bot user and that command registration accepts an application client-credentials token with the `applications.commands.update` scope.

## Interaction endpoint

After the feature branch is deployed, set the Discord Developer Portal > General Information > Interactions Endpoint URL to:

`https://YOUR_NEXUS_DOMAIN/api/discord/interactions`

The endpoint verifies `X-Signature-Ed25519` and `X-Signature-Timestamp`, handles Discord PING, and responds to `/nexus estado` and `/nexus ayuda`.

## Register slash commands

Once `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, and `NEXUS_DISCORD_SETUP_SECRET` exist in the server environment, send one POST request to:

`https://YOUR_NEXUS_DOMAIN/api/discord/register-commands`

with header `x-nexus-setup-secret: YOUR_NEXUS_DISCORD_SETUP_SECRET`. The endpoint obtains a short-lived application token using the client-credentials grant and registers the commands. It does not use the bot token.

## Deliberate limitations

This first tokenless phase responds to slash commands only. It does not create channels, manage roles, read arbitrary messages, show online presence, or run a Gateway connection. Those capabilities require a bot user with explicitly granted server permissions and will remain disabled until separately authorized. Do not grant Administrator.
