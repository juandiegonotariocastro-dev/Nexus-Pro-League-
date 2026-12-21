export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/fc27/health") {
      return Response.json({ ok: true, service: "NEXUS PRO LEAGUE FC 27 connector" }, { headers: cors(request) });
    }
    if (url.pathname === "/api/fc27/sync") {
      if (request.method === "OPTIONS") return new Response(null, { headers: cors(request) });
      if (request.method !== "GET") return Response.json({ error: "Method not allowed" }, { status: 405, headers: cors(request) });
      try {
        const platform = url.searchParams.get("platform") || "common-gen5";
        const clubName = (url.searchParams.get("clubName") || "").trim();
        let clubId = (url.searchParams.get("clubId") || "").trim();
        if (!clubId && !clubName) return Response.json({ error: "Falta clubId o clubName" }, { status: 400, headers: cors(request) });
        const headers = { "Accept": "application/json, text/plain, */*", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36", "Origin": "https://www.ea.com", "Referer": "https://www.ea.com/" };
        if (!clubId) {
          const search = new URL("https://proclubs.ea.com/api/fc/allTimeLeaderboard/search");
          search.searchParams.set("platform", platform);
          search.searchParams.set("clubName", clubName);
          const sr = await fetch(search, { headers });
          if (!sr.ok) throw new Error("EA búsqueda respondió HTTP " + sr.status);
          const results = await sr.json();
          const match = Array.isArray(results) ? results.find(x => String(x.clubName || x.clubInfo?.name || "").toLowerCase() === clubName.toLowerCase()) || results[0] : null;
          clubId = String(match?.clubId || match?.clubInfo?.clubId || "");
          if (!clubId) return Response.json({ error: "No se encontró el club en EA", clubName }, { status: 404, headers: cors(request) });
        }
        const matchesUrl = new URL("https://proclubs.ea.com/api/fc/clubs/matches");
        matchesUrl.searchParams.set("platform", platform);
        matchesUrl.searchParams.set("clubIds", clubId);
        matchesUrl.searchParams.set("matchType", "leagueMatch");
        matchesUrl.searchParams.set("maxResultCount", "10");
        const response = await fetch(matchesUrl, { headers });
        if (!response.ok) throw new Error("EA partidos respondió HTTP " + response.status);
        const raw = await response.json();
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
        return Response.json({ ok: true, clubId, clubName, matches }, { headers: cors(request) });
      } catch (error) {
        return Response.json({ error: error.message || "Error consultando EA" }, { status: 502, headers: cors(request) });
      }
    }
    return env.ASSETS.fetch(request);
  }
};
function cors(request) {
  return {
    "Access-Control-Allow-Origin": new URL(request.url).origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Accept, Content-Type",
    "Cache-Control": "no-store"
  };
}
