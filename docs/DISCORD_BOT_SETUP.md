# Discord bot setup for NEXUS PRO LEAGUE

This config adds an HTTP-interactions bot endpoint to the existing Cloudflare Worker. It does not require a permanently running VPS. The bot must be configured in Discord to use Interactions Endpoint URL. For the current Pages preview, use `https://nexus-pro-league-ewu.pages.dev/api/discord/interactions` after that deployment is live; use the production domain only after the feature is merged and deployed.

## Discord Developer Portal
Application ID: configure as `DISCORD_CLIENT_ID`.
Public Key: copy the application's **Public Key** from General Information into `DISCORD_PUBLIC_KEY`.
In **General Information**, set Interactions Endpoint URL to:
`https://YOUR_NEXUS_DOMAIN/api/discord/interactions`

Keep the Bot token private. Do not paste it into chat, GitHub, or source files.

## Cloudflare Worker secrets / variables
Configure these server-side in the same Pages/Worker environment:
- `DISCORD_CLIENT_ID` — application ID (variable).
- `DISCORD_PUBLIC_KEY` — 64-character hex public key (variable).
- `DISCORD_BOT_TOKEN` — bot token (secret).
- `NEXUS_DISCORD_SETUP_SECRET` — a separate random secret of at least 32 characters (secret), used only to register slash commands.
- Existing OAuth secrets from `DISCORD_OAUTH_SETUP.md` are separate and remain required only for account linking.

## Register slash commands
After deploying the Worker and configuring the secrets, send one POST request to:
`https://YOUR_NEXUS_DOMAIN/api/discord/register-commands`
with header `x-nexus-setup-secret: YOUR_NEXUS_DISCORD_SETUP_SECRET` and an empty JSON body. This protected endpoint registers the global `/nexus estado` and `/nexus preparar-servidor` commands. Global command propagation can take time.

Example (run locally; do not put the secret in chat):
```bash
curl -X POST "https://YOUR_NEXUS_DOMAIN/api/discord/register-commands" \
  -H "x-nexus-setup-secret: YOUR_NEXUS_DISCORD_SETUP_SECRET" \
  -H "content-type: application/json" \
  --data '{}'
```

## Initial commands
- `/nexus estado` — verifies that Discord can reach the Worker.
- `/nexus preparar-servidor` — creates a starter set of information, competition, market, community, and staff categories/channels. It is idempotent: existing channels with the same names are not duplicated. It requires the invoking member to have Manage Server and the bot to have Manage Channels.

## Important limitations and safety
- The bot uses HTTP interactions, not a Gateway connection. It can respond to slash commands and call Discord REST APIs, but it will not show a live online/presence status or receive arbitrary chat messages.
- Channel provisioning is intentionally invoked by an administrator; it does not run automatically just because the bot was installed.
- The first structure creates public information, competition, market and community channels, including a public general voice room. The private staff category is deliberately deferred until a staff role ID and explicit permission overwrites are configured. It does not yet create team-specific private channels, roles, or voice rooms per registered team. Those require mapping NEXUS team IDs to Discord channel/role IDs and explicit permission overwrites; implement as a later sync feature.
- Do not grant Administrator. Ensure the bot's role is above any roles it must manage.
- Do not enable Message Content Intent; slash commands do not need it.
- Test in the official server only after reviewing the generated channel list.
