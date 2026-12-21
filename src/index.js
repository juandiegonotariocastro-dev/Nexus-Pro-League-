export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/fc27/")) {
      return Response.json({ error: "La integración con EA SPORTS FC 27 está temporalmente desactivada." }, { status: 404 });
    }
    return env.ASSETS.fetch(request);
  }
};

async function fetchEA(target, headers) {
  const directHeaders = {
    "Accept": "application/json, text/plain, */*",
    "User-Agent": "Mozilla/5.0 (compatible; NEXUS-PRO-LEAGUE/1.0)",
    "Origin": "https://www.ea.com",
    "Referer": "https://www.ea.com/"
  };
  try {
    const direct = await fetch(target.toString(), { headers: directHeaders, signal: AbortSignal.timeout(12000) });
    if (direct.ok) {
      const directBody = await direct.text();
      try { return JSON.parse(directBody); } catch {}
    }
  } catch {}
  const relay = "https://r.jina.ai/http://" + target.host + target.pathname + target.search;
  let lastStatus = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await fetch(relay, {
      headers: { "Accept": "text/plain, application/json", "User-Agent": "Mozilla/5.0 (compatible; NEXUS-PRO-LEAGUE/1.0)" },
      signal: AbortSignal.timeout(25000),
      cf: { cacheTtl: 300, cacheEverything: true }
    });
    if (response.ok) {
      let body = await response.text();
      const marker = "Markdown Content:";
      const markerAt = body.indexOf(marker);
      if (markerAt >= 0) body = body.slice(markerAt + marker.length).trim();
      body = body.trim();
      if (body.startsWith("```")) {
        const newline = body.indexOf("\n");
        if (newline >= 0) body = body.slice(newline + 1);
        const fence = body.lastIndexOf("```");
        if (fence >= 0) body = body.slice(0, fence);
      }
      body = body.trim();
      const firstArray = body.indexOf("[");
      const firstObject = body.indexOf("{");
      const starts = [firstArray, firstObject].filter(n => n >= 0);
      if (!starts.length) throw new Error("EA devolvió una respuesta sin JSON reconocible");
      body = body.slice(Math.min(...starts));
      try { return JSON.parse(body); }
      catch { throw new Error("No se pudo interpretar el JSON público de EA"); }
    }
    lastStatus = response.status;
    if (response.status !== 429 || attempt === 2) break;
    await new Promise(resolve => setTimeout(resolve, attempt === 0 ? 8000 : 16000));
  }
  throw new Error("El intermediario de lectura respondió HTTP " + lastStatus);
}

function cors(request) {
  return {
    "Access-Control-Allow-Origin": new URL(request.url).origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Accept, Content-Type",
    "Cache-Control": "no-store",
    "Vary": "Origin"
  };
}
