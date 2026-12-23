# Discord HTTP interactions for NEXUS PRO LEAGUE

La primera fase utiliza interacciones HTTP de Discord. No necesita un proceso Gateway, VPS ni token de bot. Discord firma cada interacción; el Worker verifica la firma Ed25519 y responde al PING y a los comandos.

## Variables necesarias para comandos

- `DISCORD_CLIENT_ID`: ID de la aplicación (variable pública).
- `DISCORD_PUBLIC_KEY`: clave pública de la aplicación (variable pública).
- `DISCORD_CLIENT_SECRET`: secreto OAuth2 de la aplicación (secreto de Cloudflare).
- `NEXUS_DISCORD_SETUP_SECRET`: secreto aleatorio independiente de al menos 32 caracteres para proteger el registro de comandos.

El modo actual **no usa `DISCORD_BOT_TOKEN`**. Solo publica y responde a `/nexus estado` y `/nexus ayuda`. No crea canales, no asigna roles, no lee mensajes ni mantiene presencia. Las funciones administrativas quedan fuera de esta fase.

## URL de interacciones

Después de desplegar esta rama, configurar en Discord Developer Portal > General Information > Interactions Endpoint URL:

`https://TU_HOST_NEXUS/api/discord/interactions`

El endpoint acepta POST, verifica `X-Signature-Ed25519` y `X-Signature-Timestamp`, rechaza firmas inválidas o antiguas y responde al PING de Discord.

## Registrar comandos

Con las cuatro variables anteriores configuradas en el entorno Preview, enviar una sola petición POST a:

`https://TU_HOST_NEXUS/api/discord/register-commands`

Incluir el encabezado `x-nexus-setup-secret` con el valor de `NEXUS_DISCORD_SETUP_SECRET`. El endpoint obtiene un token de aplicación mediante OAuth2 client credentials con el alcance `applications.commands.update` y registra los comandos globales. Nunca se debe incluir el secreto en el navegador, el repositorio o el chat.

## Vinculación de cuentas (flujo separado)

La vinculación OAuth de perfiles NEXUS y Discord es independiente de los slash commands. Requiere además `DISCORD_REDIRECT_URI`, `NEXUS_OAUTH_STATE_SECRET`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` en secretos/variables de servidor, además de registrar exactamente la URL de callback en Discord. Aplicar la migración `supabase/migrations/20261223000100_social_connections.sql` antes de activar ese flujo.

No guardar tokens OAuth ni secretos en el navegador. No conceder permiso Administrator al bot. Las funciones que necesiten permisos de servidor se diseñarán y autorizarán en una fase independiente.
