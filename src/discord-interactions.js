const API = "https://discord.com/api/v10";
const reply = (content, ephemeral = true) => Response.json({ type: 4, data: { content, flags: ephemeral ? 64 : 0 } });
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
function hexBytes(hex) {
  if (!/^[0-9a-f]{128}$/i.test(hex || "")) throw new Error("Invalid Discord public key");
  return Uint8Array.from(hex.match(/.{2}/g), x => parseInt(x, 16));
}
async function verifyDiscordRequest(request, body, publicKey) {
  const signature = request.headers.get("x-signature-ed25519");
  const timestamp = request.headers.get("x-signature-timestamp");
  if (!signature || !/^[0-9a-f]{128}$/i.test(signature) || !timestamp || !/^\\d{10,}$/.test(timestamp) || !publicKey) return false;
  if (Math.abs(Date.now() - Number(timestamp) * 1000) > 5 * 60 * 1000) return false;
  try {
    const key = await crypto.subtle.importKey("raw", hexBytes(publicKey), { name: "Ed25519" }, false, ["verify"]);
    const sig = Uint8Array.from(signature.match(/.{2}/g) || [], x => parseInt(x, 16));
    return await crypto.subtle.verify({ name: "Ed25519" }, key, sig, new TextEncoder().encode(timestamp + body));
  } catch { return false; }
}
async function discordFetch(path, token, init = {}) {
  const response = await fetch(API + path, { ...init, headers: { authorization: token, "content-type": "application/json", ...(init.headers || {}) } });
  if (!response.ok) throw new Error("Discord API " + response.status + ": " + (await response.text()).slice(0, 250));
  return response.status === 204 ? null : response.json();
}
export async function handleDiscordInteractions(request, env, ctx) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (new URL(request.url).pathname === "/api/discord/register-commands") {
    const supplied = request.headers.get("x-nexus-setup-secret") || "";
    if (!env.NEXUS_DISCORD_SETUP_SECRET || supplied.length < 32 || supplied !== env.NEXUS_DISCORD_SETUP_SECRET) return json({ error: "Unauthorized" }, 401);
    if (!env.DISCORD_CLIENT_ID || !env.DISCORD_CLIENT_SECRET) return json({ error: "Falta DISCORD_CLIENT_ID o DISCORD_CLIENT_SECRET. No se requiere token de bot para registrar comandos." }, 503);
    const credentials = btoa(env.DISCORD_CLIENT_ID + ":" + env.DISCORD_CLIENT_SECRET);
    const tokenResponse = await fetch("https://discord.com/api/oauth2/token", {
      method: "POST",
      headers: { authorization: "Basic " + credentials, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "client_credentials", scope: "applications.commands.update" })
    });
    if (!tokenResponse.ok) return json({ error: "Discord rechazó la autenticación de la aplicación para registrar comandos." }, 502);
    const appToken = (await tokenResponse.json()).access_token;
    const registered = await discordFetch("/applications/" + env.DISCORD_CLIENT_ID + "/commands", "Bearer " + appToken, { method: "PUT", body: JSON.stringify(nexusCommands) });
    return json({ ok: true, commands: registered.map(c => c.name), authentication: "client_credentials" });
  }
  const body = await request.text();
  if (!(await verifyDiscordRequest(request, body, env.DISCORD_PUBLIC_KEY))) return json({ error: "Invalid Discord signature" }, 401);
  const interaction = JSON.parse(body);
  if (interaction.type === 1) return json({ type: 1 });
  if (interaction.type !== 2) return json({ error: "Unsupported interaction" }, 400);
  const command = interaction.data?.name;
  const sub = interaction.data?.options?.[0]?.name;
  if (command !== "nexus") return reply("Comando no reconocido.");
  if (sub === "estado") return reply("NEXUS PRO LEAGUE: endpoint de interacciones activo. Este modo funciona sin token de bot; las acciones de administración del servidor se mantienen desactivadas hasta habilitar permisos específicos.");
  if (sub === "ayuda") return reply("Comandos disponibles de NEXUS:\n/nexus estado — comprueba la conexión con NEXUS.\n/nexus ayuda — muestra esta ayuda.\n\nLa vinculación de cuentas y la sincronización avanzada se activarán por fases.");
  return reply("Usa /nexus estado o /nexus ayuda.");
}
export const nexusCommands = [{
  name: "nexus", description: "Herramientas oficiales de NEXUS PRO LEAGUE",
  options: [
    { type: 1, name: "estado", description: "Comprueba la conexión de NEXUS" },
    { type: 1, name: "ayuda", description: "Muestra los comandos disponibles de NEXUS" }
  ]
}];
