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
  const encoded = encodeURIComponent(target.toString());
  const relays = [
    "https://r.jina.ai/http://" + target.host + target.pathname + target.search,
    "https://api.allorigins.win/raw?url=" + encoded,
    "https://corsproxy.io/?url=" + encoded
  ];
  let lastError = "No se pudo consultar el servicio público de EA";
  for (const relay of relays) {
    try {
      const response = await fetch(relay, {
        headers: { "Accept": "text/plain, application/json" },
        signal: AbortSignal.timeout(20000)
      });
      if (!response.ok) {
        lastError = "El intermediario respondió HTTP " + response.status;
        continue;
      }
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
      if (!starts.length) {
        lastError = "El intermediario devolvió contenido que no es JSON";
        continue;
      }
      body = body.slice(Math.min(...starts));
      try { return JSON.parse(body); }
      catch { lastError = "No se pudo interpretar el JSON público de EA"; }
    } catch (error) {
      lastError = error.message || String(error);
    }
  }
  throw new Error(lastError);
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
