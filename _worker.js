import { handleDiscordInteractions } from "./src/discord-interactions.js";
const corsHeaders = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const json = (data, status=200) => new Response(JSON.stringify(data), { status, headers: corsHeaders });
const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
const fromB64url = value => Uint8Array.from(atob(value.replace(/-/g,"+").replace(/_/g,"/")+"===".slice((value.length+3)%4)), c=>c.charCodeAt(0));
async function signState(payload, secret) {
  const body=b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const sig=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(body));
  return body+"."+b64url(sig);
}
async function verifyState(value, secret) {
  const [body,sig]=String(value||"").split(".");
  if(!body||!sig)return null;
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
  const ok=await crypto.subtle.verify("HMAC",key,fromB64url(sig),new TextEncoder().encode(body));
  if(!ok)return null;
  const data=JSON.parse(new TextDecoder().decode(fromB64url(body)));
  return data.exp>Date.now()?data:null;
}
async function discordApi(request, env) {
  const url=new URL(request.url);
  const auth=request.headers.get("authorization")||"";
  const token=auth.startsWith("Bearer ")?auth.slice(7):"";
  if(url.pathname==="/api/integrations/discord/connect" && request.method==="POST"){
    if(!env.DISCORD_CLIENT_ID||!env.DISCORD_CLIENT_SECRET||!env.DISCORD_REDIRECT_URI||!env.NEXUS_OAUTH_STATE_SECRET||!env.SUPABASE_URL||!env.SUPABASE_ANON_KEY)return json({error:"Discord OAuth aún no está configurado en el servidor."},503);
    if(!token)return json({error:"Inicia sesión en NEXUS antes de vincular Discord."},401);
    const userRes=await fetch(env.SUPABASE_URL+"/auth/v1/user",{headers:{apikey:env.SUPABASE_ANON_KEY,authorization:"Bearer "+token}});
    if(!userRes.ok)return json({error:"La sesión de NEXUS no es válida o ha caducado."},401);
    const user=await userRes.json();
    if(!user?.id)return json({error:"No se pudo verificar tu cuenta de NEXUS."},401);
    const state=await signState({uid:user.id,nonce:crypto.randomUUID(),exp:Date.now()+5*60*1000},env.NEXUS_OAUTH_STATE_SECRET);
    const authorize=new URL("https://discord.com/oauth2/authorize");
    authorize.searchParams.set("client_id",env.DISCORD_CLIENT_ID);
    authorize.searchParams.set("redirect_uri",env.DISCORD_REDIRECT_URI);
    authorize.searchParams.set("response_type","code");
    authorize.searchParams.set("scope","identify");
    authorize.searchParams.set("state",state);
    return json({url:authorize.toString()});
  }
  if(url.pathname==="/api/integrations/discord/callback" && request.method==="GET"){
    const state=await verifyState(url.searchParams.get("state"),env.NEXUS_OAUTH_STATE_SECRET||"");
    if(!state)return Response.redirect(new URL("/conexiones.html?discord=invalid_state",url),303);
    if(url.searchParams.get("error"))return Response.redirect(new URL("/conexiones.html?discord=cancelled",url),303);
    const code=url.searchParams.get("code");
    if(!code)return Response.redirect(new URL("/conexiones.html?discord=missing_code",url),303);
    const form=new URLSearchParams({client_id:env.DISCORD_CLIENT_ID,client_secret:env.DISCORD_CLIENT_SECRET,grant_type:"authorization_code",code,redirect_uri:env.DISCORD_REDIRECT_URI});
    const tokenRes=await fetch("https://discord.com/api/oauth2/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:form});
    if(!tokenRes.ok)return Response.redirect(new URL("/conexiones.html?discord=token_error",url),303);
    const oauth=await tokenRes.json();
    const meRes=await fetch("https://discord.com/api/users/@me",{headers:{authorization:"Bearer "+oauth.access_token}});
    if(!meRes.ok)return Response.redirect(new URL("/conexiones.html?discord=profile_error",url),303);
    const me=await meRes.json();
    const avatar=me.avatar? "https://cdn.discordapp.com/avatars/"+me.id+"/"+me.avatar+".png?size=128":null;
    const save=await fetch(env.SUPABASE_URL+"/rest/v1/social_connections?on_conflict=provider,profile_id",{method:"POST",headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,authorization:"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY,"content-type":"application/json",prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({profile_id:state.uid,provider:"discord",external_user_id:me.id,username:me.global_name||me.username,avatar_url:avatar,updated_at:new Date().toISOString()})});
    if(!save.ok)return Response.redirect(new URL("/conexiones.html?discord=save_error",url),303);
    return Response.redirect(new URL("/conexiones.html?discord=connected",url),303);
  }
  if(url.pathname==="/api/integrations/discord/disconnect" && request.method==="POST"){
    if(!token||!env.SUPABASE_URL||!env.SUPABASE_ANON_KEY||!env.SUPABASE_SERVICE_ROLE_KEY)return json({error:"Inicia sesión para desconectar Discord."},401);
    const userRes=await fetch(env.SUPABASE_URL+"/auth/v1/user",{headers:{apikey:env.SUPABASE_ANON_KEY,authorization:"Bearer "+token}});
    if(!userRes.ok)return json({error:"Sesión no válida."},401);
    const user=await userRes.json();
    const del=await fetch(env.SUPABASE_URL+"/rest/v1/social_connections?profile_id=eq."+encodeURIComponent(user.id)+"&provider=eq.discord",{method:"DELETE",headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,authorization:"Bearer "+env.SUPABASE_SERVICE_ROLE_KEY}});
    return del.ok?json({ok:true}):json({error:"No se pudo desconectar la cuenta."},502);
  }
  return null;
}
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/discord/interactions" || url.pathname === "/api/discord/register-commands") return handleDiscordInteractions(request, env, ctx);
    if (url.pathname.startsWith("/api/integrations/discord/")) {
      try { const response=await discordApi(request,env); if(response)return response; }
      catch(error) { return json({error:"Error procesando la integración de Discord."},500); }
    }
    if (url.pathname === "/conexiones") return Response.redirect(new URL("/conexiones.html", url), 302);
    if (url.pathname.startsWith("/api/") || url.pathname === "/robots.txt" || url.pathname === "/sitemap.xml") {
      const upstream = new URL("https://nexus-pro-league.juandiegonotariocastro.workers.dev" + url.pathname + url.search);
      const headers = new Headers(request.headers); headers.delete("host");
      const init = { method: request.method, headers, redirect: request.redirect };
      if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;
      return fetch(new Request(upstream, init));
    }
    const response = await env.ASSETS.fetch(request);
    if ((url.pathname === "/" || url.pathname === "/index.html") && response.headers.get("content-type")?.includes("text/html")) {
      return new HTMLRewriter().on("nav", { element(element) {
        element.append('<a href="/conexiones" style="display:inline-flex;align-items:center;border:1px solid #54738d;border-radius:7px;padding:10px 14px;background:#152235;color:#eef4ff;text-decoration:none;font-weight:700;white-space:nowrap">Conexiones Nexus ↗</a>', { html: true });
      }}).transform(response);
    }
    return response;
  }
};