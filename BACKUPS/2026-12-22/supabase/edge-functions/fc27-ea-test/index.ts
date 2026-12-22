import "jsr:@supabase/functions-js/edge-runtime.d.ts";
Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  if (req.method !== "GET") return new Response(JSON.stringify({error:"Method not allowed"}), {status:405,headers:{"content-type":"application/json"}});
  const clubId = url.searchParams.get("clubId") || "152750";
  const platform = url.searchParams.get("platform") || "common-gen5";
  const target = new URL("https://proclubs.ea.com/api/fc/clubs/matches");
  target.searchParams.set("platform", platform);
  target.searchParams.set("clubIds", clubId);
  target.searchParams.set("matchType", "leagueMatch");
  target.searchParams.set("maxResultCount", "1");
  try {
    const response = await fetch(target, {headers:{"Accept":"application/json","User-Agent":"Mozilla/5.0","Origin":"https://www.ea.com","Referer":"https://www.ea.com/"}});
    const body = await response.text();
    return new Response(JSON.stringify({upstream_status:response.status,content_type:response.headers.get("content-type"),body:body.slice(0,12000)}), {status:200,headers:{"content-type":"application/json","cache-control":"no-store"}});
  } catch (e) {
    return new Response(JSON.stringify({error:String(e)}), {status:200,headers:{"content-type":"application/json"}});
  }
});