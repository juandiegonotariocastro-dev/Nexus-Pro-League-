export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/fc27/health") {
      return Response.json({ ok: true, service: "NEXUS PRO LEAGUE FC 27 connector", provider: "EA public Pro Clubs API via read-only relay" }, { headers: cors(request) });
    }
    if (url.pathname === "/api/fc27/sync") {
      if (request.method === "OPTIONS") return new Response(null, { headers: cors(request) });
      if (request.method !== "GET") return Response.json({ error: "Method not allowed" }, { status: 405, headers: cors(request) });
      try {
        const platform = (url.searchParams.get("platform") || "common-gen5").trim();
        const clubName = (url.searchParams.get("clubName") || "").trim();
        let clubId = (url.searchParams.get("clubId") || "").trim();
        if (!clubId && !clubName) return Response.json({ error: "Falta clubId o clubName" }, { status: 400, headers: cors(request) });
        if (clubId && !/^[0-9]{1,20}$/.test(clubId)) return Response.json({ error: "clubId no válido" }, { status: 400, headers: cors(request) });
        const headers = { "Accept": "text/plain, application/json", "User-Agent": "NEXUS-PRO-LEAGUE/1.0" };
        if (!clubId) {
          const search = new URL("https://proclubs.ea.com/api/fc/allTimeLeaderboard/search");
          search.searchParams.set("platform", platform);
          search.searchParams.set("clubName", clubName);
          const results = await fetchEA(search, headers);
          const match = Array.isArray(results) ? results.find(x => String(x.clubName || x.clubInfo?.name || "").trim().toLowerCase() === clubName.toLowerCase()) : null;
          clubId = String(match?.clubId || match?.clubInfo?.clubId || "");
          if (!clubId) return Response.json({ error: "No se encontró el club en EA", clubName }, { status: 404, headers: cors(request) });
        }
        const matchesUrl = new URL("https://proclubs.ea.com/api/fc/clubs/matches");
        matchesUrl.searchParams.set("platform", platform);
        matchesUrl.searchParams.set("clubIds", clubId);
        matchesUrl.searchParams.set("matchType", "leagueMatch");
        matchesUrl.searchParams.set("maxResultCount", "10");
        const raw = await fetchEA(matchesUrl, headers);
        const matches = (Array.isArray(raw) ? raw : []).map(m => {
          const club = m.clubs?.[clubId] || {};
          const playerMap = m.players?.[clubId] || {};
          const players = Object.values(playerMap).map(p => ({
            gamertag: p.playername || p.name || "",
            goals: Number(p.goals) || 0,
            assists: Number(p.assists) || 0,
            mvp: String(p.mom) === "1" || p.mom === 1,
            redCards: Number(p.redcards) || 0,
            rating: Number(p.rating) || 0,
            cleanSheetsGK: Number(p.cleansheetsgk) || 0,
            cleanSheetsDef: Number(p.cleansheetsdef) || 0
          }));
          return {
            matchId: String(m.matchId || ""),
            timestamp: Number(m.timestamp || club.date) || null,
            round: "FC27-" + String(m.matchId || m.timestamp || "partido"),
            season: "FC 27",
            cleanSheet: Number(club.goalsAgainst) === 0,
            players
          };
        });
        return Response.json({ ok: true, clubId, clubName, matchCount: matches.length, matches }, { headers: cors(request) });
      } catch (error) {
        return Response.json({ error: error.message || "Error consultando EA" }, { status: 502, headers: cors(request) });
      }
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
