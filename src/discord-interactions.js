const API = "https://discord.com/api/v10";
const headers = (token) => ({ authorization: token.startsWith("Bearer ") ? token : "Bot " + token, "content-type": "application/json" });
const reply = (content, ephemeral = true) => Response.json({ type: 4, data: { content, flags: ephemeral ? 64 : 0 } });
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
function hexBytes(hex) {
  if (!/^[0-9a-f]{128}$/i.test(hex || "")) throw new Error("Invalid Discord public key");
  return Uint8Array.from(hex.match(/.{2}/g), x => parseInt(x, 16));
}
async function verifyDiscordRequest(request, body, publicKey) {
  const signature = request.headers.get("x-signature-ed25519");
  const timestamp = request.headers.get("x-signature-timestamp");
  if (!signature || !timestamp || !publicKey) return false;
  try {
    const key = await crypto.subtle.importKey("raw", hexBytes(publicKey), { name: "Ed25519" }, false, ["verify"]);
    const sig = Uint8Array.from(signature.match(/.{2}/g) || [], x => parseInt(x, 16));
    return await crypto.subtle.verify({ name: "Ed25519" }, key, sig, new TextEncoder().encode(timestamp + body));
  } catch { return false; }
}
async function discordFetch(path, token, init = {}) {
  const response = await fetch(API + path, { ...init, headers: { ...headers(token), ...(init.headers || {}) } });
  if (!response.ok) throw new Error("Discord API " + response.status + ": " + (await response.text()).slice(0, 250));
  return response.status === 204 ? null : response.json();
}
const layout = [
  { name: "01・INFORMACIÓN", type: 4, children: [{ name: "anuncios", type: 0 }, { name: "noticias", type: 0 }, { name: "reglamento", type: 0 }, { name: "calendario", type: 0 }] },
  { name: "02・COMPETICIONES", type: 4, children: [{ name: "liga-nexus", type: 0 }, { name: "relampagos", type: 0 }, { name: "resultados", type: 0 }, { name: "clasificaciones", type: 0 }] },
  { name: "03・MERCADO", type: 4, children: [{ name: "fichajes", type: 0 }, { name: "jugadores-libres", type: 0 }, { name: "busco-equipo", type: 0 }] },
  { name: "04・COMUNIDAD", type: 4, children: [{ name: "chat-general", type: 0 }, { name: "clips-y-jugadas", type: 0 }, { name: "transmisiones", type: 0 }, { name: "voz-general", type: 2 }] },
];
async function setupGuild(guildId, token) {
  const existing = await discordFetch("/guilds/" + guildId + "/channels", token);
  const byName = new Map(existing.map(c => [c.name, c]));
  const created = [];
  for (const category of layout) {
    let parent = byName.get(category.name);
    if (!parent) {
      parent = await discordFetch("/guilds/" + guildId + "/channels", token, { method: "POST", body: JSON.stringify({ name: category.name, type: 4 }) });
      created.push(category.name);
      byName.set(parent.name, parent);
    }
    for (const child of category.children) {
      if (byName.has(child.name)) continue;
      const channel = await discordFetch("/guilds/" + guildId + "/channels", token, { method: "POST", body: JSON.stringify({ name: child.name, type: child.type, parent_id: parent.id }) });
      created.push(channel.name);
      byName.set(channel.name, channel);
    }
  }
  return created;
}
async function followup(appId, interactionToken, content) {
  await fetch(API + "/webhooks/" + appId + "/" + interactionToken, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ content, allowed_mentions: { parse: [] } })
  });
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
