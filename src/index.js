const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","access-control-allow-origin":"*","access-control-allow-headers":"content-type,authorization","access-control-allow-methods":"GET,POST,OPTIONS"}});
const id=()=>crypto.randomUUID();
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
const sha=async s=>hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));
const hashPassword=async p=>{const salt=crypto.getRandomValues(new Uint8Array(16));const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(p),"PBKDF2",false,["deriveBits"]);const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations:100000,hash:"SHA-256"},key,256);return "pbkdf2$100000$"+hex(salt)+"$"+hex(bits)};
const verifyPassword=async(p,stored)=>{if(!stored)return false;const a=stored.split("$");if(a.length!==4||a[0]!=="pbkdf2")return false;const salt=Uint8Array.from(a[2].match(/.{2}/g),x=>parseInt(x,16));const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(p),"PBKDF2",false,["deriveBits"]);const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt,iterations:Number(a[1]),hash:"SHA-256"},key,256);return hex(bits)===a[3]};
const body=async r=>{try{return await r.json()}catch{return null}};
async function auth(req,env){const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");if(!token)return null;const row=await env.DB.prepare("SELECT u.id,u.email,u.gamertag,u.role FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>datetime('now')").bind(await sha(token)).first();return row||null}
async function isDt(env,userId,teamId){return await env.DB.prepare("SELECT 1 FROM team_members WHERE user_id=? AND team_id=? AND team_role IN ('dt','co_dt') AND active=1").bind(userId,teamId).first()}
async function handle(req,env){
 const u=new URL(req.url),p=u.pathname;
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{"access-control-allow-origin":"*","access-control-allow-headers":"content-type,authorization","access-control-allow-methods":"GET,POST,OPTIONS"}});

 if(p==="/robots.txt"&&req.method==="GET")return new Response("User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /nexus-qa.html\nSitemap: https://nexus-pro-league-ewu.pages.dev/sitemap.xml\n",{headers:{"content-type":"text/plain; charset=utf-8","cache-control":"public, max-age=3600"}});
 if((p==="/sitemap.xml"||p==="/api/sitemap.xml")&&req.method==="GET")return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://nexus-pro-league-ewu.pages.dev/</loc></url></urlset>',{headers:{"content-type":"application/xml; charset=utf-8","cache-control":"public, max-age=3600"}});
 if(p==="/api/health"){const r=await env.DB.prepare("SELECT COUNT(*) AS tables_count FROM sqlite_master WHERE type='table'").first();return json({ok:true,service:"NEXUS PRO LEAGUE API",database:"connected",tables:r?.tables_count??0})}
 if(p==="/api/auth/register"&&req.method==="POST"){
  const b=await body(req);if(!b||!b.email||!b.gamertag||!b.password||String(b.password).length<8)return json({error:"Completa correo, gamertag y contraseña de al menos 8 caracteres."},400);
  const email=String(b.email).trim().toLowerCase();const exists=await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first();if(exists)return json({error:"Ese correo ya está registrado."},409);
  const uid=id(),pw=await hashPassword(String(b.password));await env.DB.prepare("INSERT INTO users(id,email,gamertag,password_hash,ea_psn_id,primary_position,secondary_position,jersey_number,level) VALUES(?,?,?,?,?,?,?,?,?)").bind(uid,email,String(b.gamertag).trim(),pw,b.ea_psn_id||null,b.primary_position||null,b.secondary_position||null,b.jersey_number??null,b.level||null).run();
  const token=crypto.randomUUID()+crypto.randomUUID();await env.DB.prepare("INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES(?,?,datetime('now','+30 days'))").bind(await sha(token),uid).run();return json({token,user:{id:uid,email,gamertag:String(b.gamertag).trim(),role:"player"}},201)
 }
 if(p==="/api/auth/login"&&req.method==="POST"){
  const b=await body(req);const email=String(b?.email||"").trim().toLowerCase();const user=await env.DB.prepare("SELECT id,email,gamertag,role,password_hash FROM users WHERE email=?").bind(email).first();if(!user||!await verifyPassword(String(b?.password||""),user.password_hash))return json({error:"Correo o contraseña incorrectos."},401);
  const token=crypto.randomUUID()+crypto.randomUUID();await env.DB.prepare("INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES(?,?,datetime('now','+30 days'))").bind(await sha(token),user.id).run();return json({token,user:{id:user.id,email:user.email,gamertag:user.gamertag,role:user.role}})
 }
 if(p==="/api/auth/me"&&req.method==="GET"){const user=await auth(req,env);return user?json({user}):json({error:"No autenticado."},401)}
 if(p==="/api/auth/logout"&&req.method==="POST"){const token=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");if(token)await env.DB.prepare("DELETE FROM auth_sessions WHERE token_hash=?").bind(await sha(token)).run();return json({ok:true})}
 const user=await auth(req,env);if(!user)return json({error:"Inicia sesión para continuar."},401);
 if(p==="/api/teams"&&req.method==="GET"){const rows=await env.DB.prepare("SELECT t.*,u.gamertag AS dt_gamertag,(SELECT COUNT(*) FROM team_members m WHERE m.team_id=t.id AND m.active=1) AS players FROM teams t JOIN users u ON u.id=t.owner_user_id ORDER BY t.created_at DESC").all();return json({teams:rows.results||[]})}
 if(p==="/api/teams"&&req.method==="POST"){const b=await body(req);const name=String(b?.name||"").trim();if(name.length<2)return json({error:"El nombre del equipo es obligatorio."},400);const teamId=id();try{await env.DB.batch([env.DB.prepare("INSERT INTO teams(id,name,logo_url,owner_user_id) VALUES(?,?,?,?)").bind(teamId,name,b.logo_url||null,user.id),env.DB.prepare("INSERT INTO team_members(id,team_id,user_id,team_role) VALUES(?,?,?,'dt')").bind(id(),teamId,user.id)]);return json({team:{id:teamId,name,owner_user_id:user.id,role:"dt"}},201)}catch(e){return json({error:"No se pudo crear el equipo. Puede que el nombre ya exista."},409)}}
 const tm=p.match(/^\/api\/teams\/([^/]+)\/(members|formations)$/);
 if(tm&&req.method==="POST"){const teamId=tm[1];if(!await isDt(env,user.id,teamId))return json({error:"Solo el DT o co-DT del equipo puede realizar esta acción."},403);const b=await body(req);
  if(tm[2]==="members"){
   let target=String(b?.user_id||"");
   if(!target&&b?.gamertag){const found=await env.DB.prepare("SELECT id FROM users WHERE gamertag=? COLLATE NOCASE").bind(String(b.gamertag).trim()).first();target=found?.id||""}
   if(!target)return json({error:"Indica un jugador registrado por su gamertag o user_id."},400);
   const memberId=id();
   try{await env.DB.prepare("INSERT INTO team_members(id,team_id,user_id,team_role,shirt_number,primary_position) VALUES(?,?,?,'player',?,?)").bind(memberId,teamId,target,b.shirt_number??null,b.position||null).run();return json({member_id:memberId},201)}catch{return json({error:"El jugador no existe o ya pertenece al equipo."},409)}
  }
  const formationId=id();if(!b?.name||!b?.shape)return json({error:"Indica nombre y esquema de formación."},400);await env.DB.prepare("INSERT INTO formations(id,team_id,name,shape,is_active) VALUES(?,?,?,?,1)").bind(formationId,teamId,b.name,b.shape).run();return json({formation_id:formationId},201)
 }
 if(p==="/api/matches"&&req.method==="POST"){const b=await body(req);if(!b?.home_team_id||!b?.away_team_id||b.home_team_id===b.away_team_id)return json({error:"Indica dos equipos distintos."},400);if(!await isDt(env,user.id,b.home_team_id)&&!await isDt(env,user.id,b.away_team_id))return json({error:"Debes ser DT de uno de los equipos."},403);const mid=id();await env.DB.prepare("INSERT INTO matches(id,season_id,home_team_id,away_team_id,played_at,status,reported_by_user_id) VALUES(?,?,?,?,?,'scheduled',?)").bind(mid,b.season_id||null,b.home_team_id,b.away_team_id,b.played_at||null,user.id).run();return json({match_id:mid},201)}
 const mr=p.match(/^\/api\/matches\/([^/]+)\/(report|confirm)$/);
 if(mr&&req.method==="POST"){const mid=mr[1],m=await env.DB.prepare("SELECT * FROM matches WHERE id=?").bind(mid).first();if(!m)return json({error:"Partido no encontrado."},404);const b=await body(req);
  if(mr[2]==="report"){
   const teamId=b?.team_id;
   if(![m.home_team_id,m.away_team_id].includes(teamId)||!await isDt(env,user.id,teamId))return json({error:"Solo el DT de uno de los equipos puede reportar el resultado."},403);
   if(m.status==="confirmed")return json({error:"El resultado ya fue confirmado y no puede modificarse."},409);
   const hs=Number(b.home_score),as=Number(b.away_score);
   if(!Number.isInteger(hs)||!Number.isInteger(as)||hs<0||as<0||hs>99||as>99)return json({error:"Marcador inválido."},400);
   const events=Array.isArray(b.events)?b.events:[];
   const goals=events.filter(e=>e.type==="goal");
   if(events.length&&(goals.filter(e=>e.team_id===m.home_team_id).length!==hs||goals.filter(e=>e.team_id===m.away_team_id).length!==as))return json({error:"Los goles registrados deben coincidir con el marcador."},400);
   for(const e of events){
    if(!["goal","assist","yellow_card","red_card"].includes(e.type)||![m.home_team_id,m.away_team_id].includes(e.team_id)||!e.member_id)return json({error:"Evento de partido inválido."},400);
    if(e.minute!==undefined&&e.minute!==null&&(!Number.isInteger(Number(e.minute))||Number(e.minute)<0||Number(e.minute)>130))return json({error:"Minuto de evento inválido."},400);
    const member=await env.DB.prepare("SELECT id FROM team_members WHERE id=? AND team_id=? AND active=1").bind(e.member_id,e.team_id).first();
    if(!member)return json({error:"El jugador del evento no pertenece al equipo indicado."},400);
    if(e.related_member_id){const related=await env.DB.prepare("SELECT id FROM team_members WHERE id=? AND team_id=? AND active=1").bind(e.related_member_id,e.team_id).first();if(!related)return json({error:"El jugador relacionado no pertenece al equipo indicado."},400)}
   }
   await env.DB.prepare("DELETE FROM match_events WHERE match_id=?").bind(mid).run();
   if(events.length)await env.DB.batch(events.map(e=>env.DB.prepare("INSERT INTO match_events(id,match_id,team_id,member_id,event_type,minute,related_member_id) VALUES(?,?,?,?,?,?,?)").bind(id(),mid,e.team_id,e.member_id,e.type,e.minute??null,e.related_member_id||null)));
   await env.DB.prepare("UPDATE matches SET home_score=?,away_score=?,status='pending_confirmation',reported_by_user_id=?,reported_team_id=? WHERE id=?").bind(hs,as,user.id,teamId,mid).run();
   return json({ok:true,status:"pending_confirmation"})
  }
  if(mr[2]==="confirm"){
   if(m.status!=="pending_confirmation")return json({error:"El partido no está pendiente de confirmación."},409);
   const opposingTeam=m.reported_team_id===m.home_team_id?m.away_team_id:m.home_team_id;
   if(!m.reported_team_id||m.reported_by_user_id===user.id||!await isDt(env,user.id,opposingTeam))return json({error:"La confirmación debe realizarla el DT del equipo contrario."},403);
   await env.DB.prepare("UPDATE matches SET status='confirmed',confirmed_by_user_id=? WHERE id=?").bind(user.id,mid).run();
   return json({ok:true,status:"confirmed",clean_sheets:{home:m.away_score===0,away:m.home_score===0}})
  }
 }
 if(p==="/api/matches"&&req.method==="GET"){const rows=await env.DB.prepare("SELECT m.*,h.name AS home_team_name,a.name AS away_team_name FROM matches m JOIN teams h ON h.id=m.home_team_id JOIN teams a ON a.id=m.away_team_id ORDER BY COALESCE(m.played_at,m.created_at) DESC").all();return json({matches:rows.results||[]})}
 if(p.startsWith("/api/teams/")&&req.method==="GET"){const teamId=p.slice("/api/teams/".length);if(teamId.includes("/"))return json({error:"Ruta no encontrada."},404);const team=await env.DB.prepare("SELECT t.*,u.gamertag AS owner_gamertag FROM teams t JOIN users u ON u.id=t.owner_user_id WHERE t.id=?").bind(teamId).first();if(!team)return json({error:"Club no encontrado."},404);const members=await env.DB.prepare("SELECT tm.id,tm.user_id,tm.team_role,tm.shirt_number,tm.primary_position,tm.active,u.gamertag FROM team_members tm JOIN users u ON u.id=tm.user_id WHERE tm.team_id=? AND tm.active=1 ORDER BY tm.shirt_number,u.gamertag").bind(teamId).all();return json({team,members:members.results||[]})}
 if(p.endsWith("/lineup")&&(req.method==="GET"||req.method==="POST")){const mid=p.split("/")[3];const m=await env.DB.prepare("SELECT * FROM matches WHERE id=?").bind(mid).first();if(!m)return json({error:"Partido no encontrado."},404);if(req.method==="GET"){const rows=await env.DB.prepare("SELECT l.*,tm.shirt_number,u.gamertag FROM match_team_lineups l JOIN team_members tm ON tm.id=l.player_member_id JOIN users u ON u.id=tm.user_id WHERE l.match_id=? ORDER BY l.team_id,l.slot_type,l.position_code").bind(mid).all();return json({lineups:rows.results||[]})}const b=await body(req),teamId=b?.team_id,slots=Array.isArray(b?.slots)?b.slots:[],formation=String(b?.formation_name||"").trim();if(![m.home_team_id,m.away_team_id].includes(teamId)||!await isDt(env,user.id,teamId))return json({error:"Solo el DT del equipo puede guardar su alineación."},403);if(m.status==="confirmed")return json({error:"Partido confirmado: alineación bloqueada."},409);if(!formation||!slots.length||slots.length>30)return json({error:"Indica formación y entre 1 y 30 jugadores."},400);const seen=new Set();for(const x of slots){if(!x.member_id||seen.has(x.member_id)||!x.position_code||!["starter","substitute"].includes(x.slot_type))return json({error:"Alineación inválida o jugador repetido."},400);seen.add(x.member_id);const ok=await env.DB.prepare("SELECT id FROM team_members WHERE id=? AND team_id=? AND active=1").bind(x.member_id,teamId).first();if(!ok)return json({error:"Un jugador no pertenece al equipo o está inactivo."},400)}await env.DB.prepare("DELETE FROM match_team_lineups WHERE match_id=? AND team_id=?").bind(mid,teamId).run();await env.DB.batch(slots.map(x=>env.DB.prepare("INSERT INTO match_team_lineups(id,match_id,team_id,formation_name,player_member_id,position_code,slot_type) VALUES(?,?,?,?,?,?,?)").bind(id(),mid,teamId,formation,x.member_id,x.position_code,x.slot_type)));return json({ok:true,saved:slots.length})}
 if(p==="/api/standings"&&req.method==="GET"){const season=u.searchParams.get("season_id");const sql=`SELECT t.id,t.name,COUNT(m.id) played,SUM(CASE WHEN (m.home_team_id=t.id AND m.home_score>m.away_score) OR (m.away_team_id=t.id AND m.away_score>m.home_score) THEN 1 ELSE 0 END) wins,SUM(CASE WHEN m.home_score=m.away_score THEN 1 ELSE 0 END) draws,SUM(CASE WHEN (m.home_team_id=t.id AND m.home_score<m.away_score) OR (m.away_team_id=t.id AND m.away_score<m.home_score) THEN 1 ELSE 0 END) losses,SUM(CASE WHEN m.home_team_id=t.id THEN m.home_score ELSE m.away_score END) goals_for,SUM(CASE WHEN m.home_team_id=t.id THEN m.away_score ELSE m.home_score END) goals_against,SUM(CASE WHEN (m.home_team_id=t.id AND m.away_score=0) OR (m.away_team_id=t.id AND m.home_score=0) THEN 1 ELSE 0 END) clean_sheets FROM teams t LEFT JOIN matches m ON (m.home_team_id=t.id OR m.away_team_id=t.id) AND m.status='confirmed' ${season?"AND m.season_id=?":""} GROUP BY t.id ORDER BY (wins*3+draws) DESC,(goals_for-goals_against) DESC,goals_for DESC`;const q=env.DB.prepare(sql);const rows=season?await q.bind(season).all():await q.all();return json({standings:(rows.results||[]).map((r,i)=>({...r,points:r.wins*3+r.draws,position:i+1}))})}
 return json({error:"Ruta no encontrada."},404)
}
export default {
 async fetch(req,env){
  const u=new URL(req.url);
  if(u.pathname==="/"||u.pathname==="/index.html"){
   return Response.redirect("https://nexus-pro-league-ewu.pages.dev/",301);
  }
  if(u.pathname==="/robots.txt"||u.pathname==="/sitemap.xml"){
   return Response.redirect("https://nexus-pro-league-ewu.pages.dev"+u.pathname,301);
  }
  if(u.pathname.startsWith("/api/")){
   try{return await handle(req,env)}
   catch(e){return json({error:"Error interno de API.",detail:String(e?.message||e)},500)}
  }
  return new Response("Not found",{status:404});
 }
};