const API = "https://discord.com/api/v10";
const headers = (token) => ({ authorization: "Bot " + token, "content-type": "application/json" });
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
    if (!env.DISCORD_BOT_TOKEN || !env.DISCORD_CLIENT_ID) return json({ error: "Discord bot secrets are not configured" }, 503);
    const registered = await discordFetch("/applications/" + env.DISCORD_CLIENT_ID + "/commands", env.DISCORD_BOT_TOKEN, { method: "PUT", body: JSON.stringify(nexusCommands) });
    return json({ ok: true, commands: registered.map(c => c.name) });
  }
  const body = await request.text();
  if (!(await verifyDiscordRequest(request, body, env.DISCORD_PUBLIC_KEY))) return json({ error: "Invalid Discord signature" }, 401);
  const interaction = JSON.parse(body);
  if (interaction.type === 1) return json({ type: 1 });
  if (interaction.type !== 2) return json({ error: "Unsupported interaction" }, 400);
  const command = interaction.data?.name;
  const sub = interaction.data?.options?.[0]?.name;
  if (command !== "nexus") return reply("Comando no reconocido.");
  if (sub === "estado") return reply("NEXUS PRO LEAGUE: bot conectado al endpoint de interacciones. La sincronización con la web se habilitará en la siguiente fase.");
  if (sub !== "preparar-servidor") return reply("Usa /nexus estado o /nexus preparar-servidor.");
  if (!interaction.guild_id) return reply("Este comando solo funciona dentro del servidor oficial.");
  if (!env.DISCORD_BOT_TOKEN) return reply("Falta configurar DISCORD_BOT_TOKEN como secreto en Cloudflare.");
  if (!interaction.member?.permissions || !(BigInt(interaction.member.permissions) & (0x10n | 0x20n))) return reply("Necesitas permiso Gestionar canales o Gestionar servidor para ejecutar esta preparación.");
  const deferred = json({ type: 5, data: { flags: 64 } });
  const work = (async () => {
    try {
      const created = await setupGuild(interaction.guild_id, env.DISCORD_BOT_TOKEN);
      const message = created.length
        ? "Estructura inicial creada. Canales nuevos: " + created.map(n => "`" + n + "`").join(", ") + ". La categoría privada de Staff se habilitará al configurar un rol de staff específico."
        : "La estructura inicial ya estaba creada; no se duplicó ningún canal. La categoría privada de Staff se habilitará al configurar un rol de staff específico.";
      await followup(interaction.application_id, interaction.token, message);
    } catch (error) {
      await followup(interaction.application_id, interaction.token, "No se pudo completar la estructura: " + String(error.message || error).slice(0, 300));
    }
  })();
  if (ctx?.waitUntil) ctx.waitUntil(work);
  else await work;
  return deferred;
}
export const nexusCommands = [{
  name: "nexus", description: "Herramientas oficiales de NEXUS PRO LEAGUE",
  options: [
    { type: 1, name: "estado", description: "Comprueba la conexión del bot" },
    { type: 1, name: "preparar-servidor", description: "Crea la estructura inicial de canales del servidor" }
  ]
}];
