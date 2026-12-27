/* NEXUS PRO LEAGUE — panel de las tres ligas oficiales. */
(function(){
'use strict';
const supabase=window.nexusSupabase;
const KEYS={
  liga_mexicana_nexus:{name:'Liga Mexicana Nexus',tag:'MÉXICO',color:'mex'},
  nexus_premier_league:{name:'Nexus Premier League',tag:'PREMIER',color:'premier'},
  nexus_mundial:{name:'Nexus Mundial',tag:'GLOBAL',color:'world'}
};
let selectedKey='liga_mexicana_nexus';
let competitions=[];
let activeSeason=null;
let selectedSeasonId=null;
const $=id=>document.getElementById(id);
const localDateValue=v=>{if(!v)return'';const d=new Date(v);if(Number.isNaN(d.getTime()))return'';const p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes());};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const admin=()=>typeof session!=='undefined'&&session?.role==='admin';
const signed=()=>typeof session!=='undefined'&&['player','dt','admin'].includes(session?.role);
const statusLabel=s=>({registration:'Altas exclusivas de administración',active:'En competencia',finished:'Finalizada',cancelled:'Cancelada',upcoming:'Próximamente',registered:'Pendiente de confirmación',confirmed:'Inscrito',withdrawn:'Retirado',pending:'Pendiente',scheduled:'Programado',finished_match:'Finalizado'}[s]||s||'—');
const notice=(id,msg,bad=false)=>{const e=$(id);if(e){e.textContent=msg;e.classList.toggle('nexus-module-error',bad);}};
function init(){
 const root=$('competiciones');if(!root||typeof supabase==='undefined')return;
 // Sustituir los SVG genéricos de las tarjetas por los escudos oficiales.
 const leagueEmblems={
  liga_mexicana_nexus:{src:'./nexus-liga-mexicana.svg?v=3',alt:'Escudo Liga Mexicana Nexus: águila, corona y colores nacionales'},
  nexus_premier_league:{src:'./nexus-premier-league.svg?v=3',alt:'Escudo Nexus Premier League: león coronado púrpura y oro'},
  nexus_mundial:{src:'./nexus-mundial.svg?v=3',alt:'Escudo Nexus Mundial: globo terráqueo azul y plata'}
 };
 document.querySelectorAll('[data-nexus-league-card]').forEach(card=>{
  const emblem=card.querySelector('.nexus-league-emblem');
  const data=leagueEmblems[card.dataset.nexusLeagueCard];
  if(!emblem||!data)return;
  const img=document.createElement('img');
  img.src=data.src;img.alt=data.alt;img.loading='eager';img.decoding='async';
  img.width=160;img.height=188;
  img.style.cssText='display:block;width:100%;height:100%;max-width:none;max-height:none;object-fit:contain;margin:auto;filter:drop-shadow(0 8px 14px #0009)';
  // Apply motion to the real crest node, not only its wrapper; respect reduced-motion.
  if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
   img.style.setProperty('animation','nplLeagueCrestFloat 5.2s ease-in-out infinite,nplLeagueCrestGlow 4.2s ease-in-out infinite','important');
   img.style.setProperty('will-change','transform,filter','important');
  }
  emblem.replaceChildren(img);
 });
 // Insert the final league-card layout after legacy page styles so it wins the cascade.
 let emblemStyle=$('nexus-league-emblem-responsive-css');
 if(!emblemStyle){
  emblemStyle=document.createElement('style');emblemStyle.id='nexus-league-emblem-responsive-css';
  emblemStyle.textContent=`
   html body #appShell main #competiciones .nexus-league-card{display:grid!important;grid-template-columns:minmax(0,1fr)!important}
   html body #appShell main #competiciones .nexus-league-emblem{width:clamp(118px,12vw,154px)!important;height:clamp(138px,14vw,180px)!important;margin:0 auto 18px!important}
   html body #appShell main #competiciones .nexus-league-emblem img{display:block!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;object-fit:contain!important}
   @media(max-width:700px){
    html body #appShell main #competiciones .nexus-league-grid{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:12px!important}
    html body #appShell main #competiciones .nexus-league-card{display:grid!important;grid-template-columns:104px minmax(0,1fr)!important;grid-template-rows:auto auto 1fr auto!important;column-gap:14px!important;align-items:center!important;min-height:0!important;padding:13px 14px!important;text-align:left!important}
    html body #appShell main #competiciones .nexus-league-emblem{grid-column:1!important;grid-row:1/5!important;width:100px!important;height:120px!important;margin:0!important}
    html body #appShell main #competiciones .nexus-league-card .eyebrow,html body #appShell main #competiciones .nexus-league-card h2,html body #appShell main #competiciones .nexus-league-card p{text-align:left!important}
    html body #appShell main #competiciones .nexus-league-card h2{font-size:clamp(14px,4vw,17px)!important;line-height:1.2!important}
    html body #appShell main #competiciones .nexus-league-card p{font-size:12px!important;line-height:1.4!important;display:-webkit-box!important;-webkit-box-orient:vertical!important;-webkit-line-clamp:3!important;overflow:hidden!important}
    html body #appShell main #competiciones .nexus-league-tag{grid-column:2!important;justify-self:start!important;margin:7px 0 0!important}
   }
   @media(max-width:380px){
    html body #appShell main #competiciones .nexus-league-card{grid-template-columns:88px minmax(0,1fr)!important;column-gap:10px!important;padding:11px!important}
    html body #appShell main #competiciones .nexus-league-emblem{width:86px!important;height:106px!important}
    html body #appShell main #competiciones .nexus-league-card p{font-size:11px!important}
   }
   @media(prefers-reduced-motion:reduce){html body #appShell main #competiciones .nexus-league-emblem img{animation:none!important;transition:none!important;filter:none!important}}
  `;
  document.head.appendChild(emblemStyle);
 }
 if($('nexusLeagueHub'))return;
 const hub=document.createElement('section');hub.id='nexusLeagueHub';hub.className='card';hub.innerHTML=
 '<div class="row"><div><div class="eyebrow">CENTRO DE COMPETICIONES</div><h2>Panel de las ligas oficiales</h2><p class="muted">Cada campeonato conserva su propia temporada, inscripciones, jornadas y clasificación.</p></div><button class="btn" id="nexusLeagueRefresh">Actualizar</button></div>'+
 '<div class="nexus-league-tabs" id="nexusLeagueTabs"></div>'+
 '<div id="nexusLeagueStatus" class="muted" aria-live="polite">Consultando las tres ligas…</div>'+
 '<div id="nexusLeagueSeasonAdmin" class="card" style="display:none;margin-top:14px"><h3>Crear temporada oficial</h3><div class="formgrid"><div><label>Nombre de temporada</label><input id="nexusLeagueSeasonName" maxlength="80" placeholder="Ej. Temporada 2027"></div><div><label>Fecha de inicio (opcional)</label><input id="nexusLeagueSeasonStart" type="datetime-local"></div><div class="actions"><button class="btn primary" id="nexusLeagueCreateSeason">Crear temporada</button></div></div></div>'+
 '<div id="nexusLeagueSeasonPanel"></div>';
 root.appendChild(hub);
 const style=document.createElement('style');style.id='nexus-league-hub-css';style.textContent=
 '[data-nexus-league-card]{cursor:pointer;transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease}[data-nexus-league-card]:hover,[data-nexus-league-card]:focus-visible{transform:translateY(-3px);border-color:rgba(215,182,111,.8);box-shadow:0 0 0 2px rgba(215,182,111,.18);outline:none}#nexusLeagueHub{margin-top:22px}#nexusLeagueHub .nexus-league-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}#nexusLeagueHub .nexus-league-tabs button{border:1px solid rgba(142,171,205,.3);background:#101e31;color:#e9f0fa;border-radius:10px;padding:10px 13px;font-weight:800}#nexusLeagueHub .nexus-league-tabs button[aria-pressed=true]{border-color:#d7b66f;background:linear-gradient(135deg,#243c55,#3b3325);color:#f3d99b}#nexusLeagueHub .nexus-league-block{border:1px solid rgba(143,174,210,.22);border-radius:14px;padding:15px;margin:14px 0;background:rgba(8,17,30,.5)}#nexusLeagueHub .nexus-league-block h3{margin:0 0 10px}#nexusLeagueHub .nexus-league-table{width:100%;border-collapse:collapse;font-size:13px}#nexusLeagueHub .nexus-league-table th,#nexusLeagueHub .nexus-league-table td{padding:9px 7px;text-align:left;border-bottom:1px solid rgba(143,174,210,.14);white-space:nowrap}#nexusLeagueHub .nexus-league-table th{color:#d8bd82}#nexusLeagueHub .nexus-league-actions{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}#nexusLeagueHub .nexus-league-fixture{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px solid rgba(143,174,210,.12)}#nexusLeagueHub .nexus-league-fixture small{color:#a9b7cb}#nexusLeagueHub .nexus-league-status{font-size:11px;color:#d8bd82;text-transform:uppercase;letter-spacing:1px}#nexusLeagueHub .nexus-league-scroll{overflow-x:auto}#nexusLeagueHub .nexus-league-empty{padding:15px;border:1px dashed rgba(143,174,210,.25);border-radius:10px;color:#a9b7cb}';
 document.head.appendChild(style);
 document.querySelectorAll('[data-nexus-league-card]').forEach(card=>{
  const open=()=>{
   const key=card.dataset.nexusLeagueCard;
   if(!Object.prototype.hasOwnProperty.call(KEYS,key))return;
   selectedKey=key;selectedSeasonId=null;renderTabs();
   if(competitions.length)renderSelected();
   const hub=$('nexusLeagueHub');
   if(hub)hub.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
  };
  card.addEventListener('click',open);
  card.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open();}});
 });
 $('nexusLeagueRefresh').addEventListener('click',()=>load(true));
 $('nexusLeagueCreateSeason').addEventListener('click',createSeason);
 renderTabs();load();
}
function renderTabs(){
 const el=$('nexusLeagueTabs');if(!el)return;
 el.innerHTML=Object.entries(KEYS).map(([key,v])=>'<button type="button" data-league="'+key+'" aria-pressed="'+(key===selectedKey)+'">'+esc(v.name)+'</button>').join('');
 el.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{selectedKey=b.dataset.league;selectedSeasonId=null;renderTabs();renderSelected();}));
}
async function load(force){
 notice('nexusLeagueStatus','Actualizando competiciones oficiales…');
 try{
  const r=await supabase.from('competitions').select('id,name,nexus_league_key,status,season_id,competition_policy,champion_team_id').not('nexus_league_key','is',null);
  if(r.error)throw r.error;
  competitions=r.data||[];
  const missing=Object.keys(KEYS).filter(k=>!competitions.some(c=>c.nexus_league_key===k));
  if(missing.length)throw new Error('Faltan definiciones de liga en la base de datos: '+missing.join(', ')+'. Aplica la migración oficial.');
  notice('nexusLeagueStatus','3 ligas oficiales conectadas · sin mezclar temporadas ni registros.');
  renderTabs();await renderSelected();
 }catch(e){notice('nexusLeagueStatus','No se pudieron cargar las ligas: '+(e.message||e),true);}
}
async function renderSelected(){
 const comp=competitions.find(c=>c.nexus_league_key===selectedKey),panel=$('nexusLeagueSeasonPanel'),adminBox=$('nexusLeagueSeasonAdmin');
 if(!comp||!panel)return;
 adminBox.style.display='none';
 panel.innerHTML='<div class="nexus-league-empty">Cargando temporada, inscripciones y resultados…</div>';
 try{
  const s=await supabase.from('nexus_league_seasons').select('id,season_id,season_label,status,starts_at,created_at,champion_team_id').eq('competition_id',comp.id).order('created_at',{ascending:false});
  if(s.error)throw s.error;
  const seasons=s.data||[];
  adminBox.style.display=admin()&&!seasons.some(x=>['registration','active'].includes(x.status))?'':'none';
  if(!seasons.length){
   panel.innerHTML='<div class="nexus-league-empty">Esta liga ya está definida, pero todavía no tiene una temporada creada.'+(admin()?' Usa el panel superior para crear su primera temporada.':' Espera el anuncio oficial de apertura.')+'</div>';
   return;
  }
  activeSeason=seasons.find(x=>x.season_id===selectedSeasonId)||seasons[0];
  selectedSeasonId=activeSeason.season_id;
  const seasonIds=seasons.map(x=>x.season_id);
  const [names,entries,fixtures,standings,playoffs]=await Promise.all([
   supabase.from('seasons').select('id,name,status').in('id',seasonIds),
   supabase.from('competition_entries').select('id,team_id,season_id,status,registered_at').eq('competition_id',comp.id).in('season_id',seasonIds).order('registered_at',{ascending:true}),
   supabase.from('league_fixtures').select('id,season_id,home_team_id,away_team_id,leg,round_number,match_id,status').in('season_id',seasonIds).order('round_number',{ascending:true}),
   supabase.from('league_standings').select('season_id,team_id,played,won,drawn,lost,goals_for,goals_against,goal_difference,points,position').in('season_id',seasonIds).order('position',{ascending:true}),
   supabase.from('competition_rounds').select('id,season_id,round_number,round_name,status,round_stage').eq('competition_id',comp.id).in('season_id',seasonIds).eq('round_stage','knockout')
  ]);
  for(const q of [names,entries,fixtures,standings,playoffs])if(q.error)throw q.error;
  const allMatchesRes=await supabase.from('matches').select('id,season_id,competition_round_id,match_number,home_team_id,away_team_id,home_goals,away_goals,home_penalties,away_penalties,winner_team_id,status,match_date').eq('competition_id',comp.id).in('season_id',seasonIds);
  if(allMatchesRes.error)throw allMatchesRes.error;
  const teamIds=[...new Set([...(entries.data||[]).map(x=>x.team_id),...(standings.data||[]).map(x=>x.team_id),...(fixtures.data||[]).flatMap(x=>[x.home_team_id,x.away_team_id]),...(allMatchesRes.data||[]).flatMap(x=>[x.home_team_id,x.away_team_id]),comp.champion_team_id].filter(Boolean))];
  const teamsRes=admin()?await supabase.from('teams').select('id,name,badge_url,approval_status').eq('approval_status','approved').order('name'):(teamIds.length?await supabase.from('teams').select('id,name,badge_url,approval_status').in('id',teamIds):{data:[],error:null});
  if(teamsRes.error)throw teamsRes.error;
  const teamMap=new Map((teamsRes.data||[]).map(t=>[t.id,t]));
  const matchMap=new Map((allMatchesRes.data||[]).map(m=>[m.id,m]));
  const seasonMap=new Map((names.data||[]).map(x=>[x.id,x]));
  const seasonOptions=seasons.map(x=>'<option value="'+x.season_id+'" '+(x.season_id===activeSeason.season_id?'selected':'')+'>'+esc(x.season_label)+' · '+esc(statusLabel(x.status))+'</option>').join('');
  const seasonEntries=(entries.data||[]).filter(x=>x.season_id===activeSeason.season_id);
  const availableTeams=(teamsRes.data||[]).filter(t=>t.approval_status==='approved'&&!seasonEntries.some(e=>e.team_id===t.id));
  const adminAddHtml=admin()&&activeSeason.status==='registration'?'<div class="nexus-league-actions"><label for="nexusLeagueAdminTeamSelect">Agregar equipo aprobado</label><select id="nexusLeagueAdminTeamSelect" '+(!availableTeams.length?'disabled':'')+'><option value="">'+(availableTeams.length?'Selecciona un equipo':'No hay equipos aprobados disponibles')+'</option>'+availableTeams.map(t=>'<option value="'+t.id+'">'+esc(t.name)+'</option>').join('')+'</select><button class="btn primary" id="nexusLeagueAdminAddTeam" '+(!availableTeams.length?'disabled':'')+'>Agregar a la temporada</button></div>':'';
  const seasonFixtures=(fixtures.data||[]).filter(x=>x.season_id===activeSeason.season_id);
  const seasonStandings=(standings.data||[]).filter(x=>x.season_id===activeSeason.season_id);
  const seasonRounds=(playoffs.data||[]).filter(x=>x.season_id===activeSeason.season_id).sort((a,b)=>a.round_number-b.round_number);
  const entryHtml=seasonEntries.map(e=>{const t=teamMap.get(e.team_id);return '<div class="player"><div><b>'+esc(t?.name||'Equipo')+'</b><small>'+esc(statusLabel(e.status))+(t?.approval_status==='pending'?' · Club pendiente de aprobación':'')+'</small></div>'+(admin()&&activeSeason.status==='registration'&&e.status==='registered'?'<button class="btn small primary" data-entry-confirm="'+e.id+'">Confirmar</button>':'')+'</div>';}).join('')||'<div class="nexus-league-empty">Aún no hay equipos inscritos en esta temporada.</div>';
  const leagueMatchIds=(allMatchesRes.data||[]).filter(m=>m.season_id===activeSeason.season_id).map(m=>m.id);
  const [playerStatsRes,playerDirectoryRes,lineupsRes,reportsRes]=await Promise.all([
   leagueMatchIds.length?supabase.from('player_match_stats').select('match_id,player_id,goals,assists,mvp,clean_sheets_gk,clean_sheets_def').in('match_id',leagueMatchIds):Promise.resolve({data:[],error:null}),
   supabase.from('public_player_directory').select('id,gamertag,primary_position,team_id,team_name,jersey_number,avatar_url'),
   leagueMatchIds.length?supabase.from('match_team_lineups').select('match_id,team_id,formation_name,slots').in('match_id',leagueMatchIds):Promise.resolve({data:[],error:null}),
   leagueMatchIds.length?supabase.from('match_team_reports').select('match_id,team_id,player_stats,evidence_files,status').in('match_id',leagueMatchIds):Promise.resolve({data:[],error:null})
  ]);
  for(const q of [playerStatsRes,playerDirectoryRes,lineupsRes,reportsRes])if(q.error)throw q.error;
  const reportRows=reportsRes.data||[];
  if(admin()||signed()){
   for(const report of reportRows){
    for(const file of (Array.isArray(report.evidence_files)?report.evidence_files:[])){
     if(file.path){
      const signedUrl=await supabase.storage.from('match-evidence').createSignedUrl(file.path,300);
      if(!signedUrl.error)file.signedUrl=signedUrl.data.signedUrl;
     }
    }
   }
  }
  const directoryRows=playerDirectoryRes.data||[];
  const directoryMap=new Map(directoryRows.map(p=>[p.id,p]));
  const enrolledTeamIds=new Set(seasonEntries.filter(e=>['confirmed','registered'].includes(e.status)).map(e=>e.team_id));
  const enrolledPlayers=directoryRows.filter(p=>p.team_id&&enrolledTeamIds.has(p.team_id)).sort((a,b)=>String(a.gamertag||'').localeCompare(String(b.gamertag||''),'es'));
  const enrolledPlayersHtml=activeSeason.status==='active'||activeSeason.status==='finished'
   ?'<div class="nexus-league-block"><h3>Jugadores de los equipos participantes</h3>'+(enrolledPlayers.length?'<div class="nexus-league-player-grid">'+enrolledPlayers.map(p=>'<article class="player"><div>'+(p.avatar_url?'<img src="'+esc(p.avatar_url)+'" alt="" style="width:38px;height:38px;object-fit:cover;border-radius:50%;vertical-align:middle;margin-right:8px">':'')+'<b>'+esc(p.gamertag||'Jugador')+'</b><small>'+esc(p.primary_position||'Posición por definir')+' · '+esc(teamMap.get(p.team_id)?.name||p.team_name||'Equipo')+' · #'+esc(p.jersey_number??'—')+'</small></div></article>').join('')+'</div>':'<div class="nexus-league-empty">Los jugadores aparecerán cuando estén vinculados a los equipos participantes.</div>')+'</div>':'';

  const playerTotals=new Map();
  (playerStatsRes.data||[]).forEach(row=>{
   const p=directoryMap.get(row.player_id);if(!p)return;
   const old=playerTotals.get(row.player_id)||{id:row.player_id,name:p.gamertag||'Jugador',position:(p.primary_position||'').toUpperCase(),team:p.team_name||'Sin equipo',goals:0,assists:0,mvps:0,gk:0,def:0};
   old.goals+=Number(row.goals||0);old.assists+=Number(row.assists||0);old.mvps+=row.mvp?1:0;old.gk+=Number(row.clean_sheets_gk||0);old.def+=Number(row.clean_sheets_def||0);playerTotals.set(row.player_id,old);
  });
  const playerRows=[...playerTotals.values()];
  const lineupRows=lineupsRes.data||[];
  const matchAppearancesHtml=(allMatchesRes.data||[]).filter(m=>m.season_id===activeSeason.season_id&&(m.status==='finished'||lineupRows.some(l=>l.match_id===m.id))).sort((a,b)=>(a.match_number||0)-(b.match_number||0)).map(m=>{
   const home=teamMap.get(m.home_team_id),away=teamMap.get(m.away_team_id);
   const sideHtml=teamId=>{
    const lineup=lineupRows.find(l=>l.match_id===m.id&&l.team_id===teamId);
    const report=reportRows.find(r=>r.match_id===m.id&&r.team_id===teamId);
    const stats=Array.isArray(report?.player_stats)?report.player_stats:[];
    const players=(Array.isArray(lineup?.slots)?lineup.slots:[]).filter(slot=>slot.played!==false).map(slot=>{
     const p=directoryMap.get(slot.player_id),st=stats.find(x=>x.player_id===slot.player_id)||{};
     if(!p)return '';
     return '<li><b>'+esc(p.gamertag||'Jugador')+'</b> · '+esc(slot.position_code||p.primary_position||'—')+(Number(st.goals)?' · '+st.goals+' G':'')+(Number(st.assists)?' · '+st.assists+' A':'')+(st.mvp?' · MVP':'')+'</li>';
    }).join('');
    const files=Array.isArray(report?.evidence_files)?report.evidence_files:[];
    return '<div><b>'+esc(teamMap.get(teamId)?.name||'Equipo')+'</b><ul>'+(players||'<li>Sin alineación publicada</li>')+'</ul>'+(files.length?'<small>Evidencias: '+files.map(x=>'<a href="'+esc(x.signedUrl||'')+'" target="_blank" rel="noopener">'+esc(x.name||'Ver archivo')+'</a>').join(' · ')+'</small>':'')+'</div>';
   };
   return '<details class="nexus-league-fixture"><summary><b>'+esc(home?.name||'Local')+' '+(m.status==='finished'?m.home_goals+' - '+m.away_goals:'vs')+' '+esc(away?.name||'Visitante')+'</b></summary><div class="nexus-league-player-grid">'+sideHtml(m.home_team_id)+sideHtml(m.away_team_id)+'</div></details>';
  }).join('');
  const leaderTable=(title,key,filter=()=>true)=>{const rows=playerRows.filter(p=>filter(p)&&p[key]>0).sort((a,b)=>b[key]-a[key]||a.name.localeCompare(b.name,'es'));return '<section class="nexus-league-block"><h3>'+title+'</h3>'+(rows.length?'<div class="nexus-league-scroll"><table class="nexus-league-table"><thead><tr><th>#</th><th>Jugador</th><th>Pos.</th><th>Equipo</th><th>Total</th></tr></thead><tbody>'+rows.slice(0,(typeof session!=='undefined'&&['admin','dt'].includes(session?.role)?rows.length:3)).map((p,i)=>'<tr><td>'+(i+1)+'</td><td><b>'+esc(p.name)+'</b></td><td>'+esc(p.position||'—')+'</td><td>'+esc(p.team)+'</td><td><b>'+p[key]+'</b></td></tr>').join('')+'</tbody></table></div>':'<div class="nexus-league-empty">Las estadísticas aparecerán cuando se registren resultados y actuaciones de esta temporada.</div>')+'</section>';};
  const goalsLeaders=leaderTable('Goleadores','goals');
  const assistLeaders=leaderTable('Asistidores','assists');
  const mvpLeaders=leaderTable('MVPs','mvps');
  const gkLeaders=leaderTable('Porterías imbatidas · PO','gk',p=>['PO','GK','POR','PORTERO'].includes(p.position));
  const defLeaders=leaderTable('Porterías imbatidas · Defensas','def',p=>!['PO','GK','POR','PORTERO'].includes(p.position));
  const standingsHtml=seasonStandings.slice(0,(typeof session!=='undefined'&&['admin','dt'].includes(session?.role)?seasonStandings.length:3)).map((x,i)=>{const t=teamMap.get(x.team_id);return '<tr><td>'+(x.position||i+1)+'</td><td>'+esc(t?.name||'Equipo')+'</td><td>'+x.played+'</td><td>'+x.won+'</td><td>'+x.drawn+'</td><td>'+x.lost+'</td><td>'+x.goals_for+':'+x.goals_against+'</td><td><b>'+x.points+'</b></td></tr>';}).join('')||'<tr><td colspan="8">La clasificación aparecerá cuando se genere el calendario.</td></tr>';
  const fixtureHtml=seasonFixtures.map(f=>{const h=teamMap.get(f.home_team_id),a=teamMap.get(f.away_team_id),m=matchMap.get(f.match_id);const dateLabel=m?.match_date?new Date(m.match_date).toLocaleString('es-MX'):'Fecha por definir';const dateEditor=admin()&&m?'<div class="nexus-league-actions"><input type="datetime-local" id="nexusLeagueDate-'+m.id+'" value="'+localDateValue(m.match_date)+'"><button class="btn small" data-match-date="'+m.id+'">Guardar fecha</button></div>':'<small>'+esc(dateLabel)+'</small>';return '<div class="nexus-league-fixture"><div><small>Jornada '+f.round_number+' · '+(f.leg===1?'Ida':'Vuelta')+'</small><br><b>'+esc(h?.name||'Local')+'</b> vs <b>'+esc(a?.name||'Visitante')+'</b><br>'+dateEditor+'</div><div style="text-align:right"><b>'+(m&&m.status==='finished'?m.home_goals+' - '+m.away_goals:'—')+'</b><br><small>'+esc(statusLabel(m?.status||f.status))+'</small></div></div>';}).join('')||'<div class="nexus-league-empty">El calendario se generará al confirmar al menos dos equipos.</div>';
  const playoffHtml=((activeSeason.champion_team_id||(activeSeason.season_id===comp.season_id?comp.champion_team_id:null))?'<div class="notice"><b>CAMPEÓN DE TEMPORADA:</b> '+esc(teamMap.get(activeSeason.champion_team_id||(activeSeason.season_id===comp.season_id?comp.champion_team_id:null))?.name||'Equipo campeón')+'</div>':'')+(seasonRounds.map(round=>'<div class="nexus-league-block"><h3>'+esc(round.round_name)+'</h3>'+((allMatchesRes.data||[]).filter(m=>m.competition_round_id===round.id).sort((a,b)=>a.match_number-b.match_number).map(m=>{const tied=m.status==='finished'&&m.home_goals===m.away_goals&&!m.winner_team_id;return '<div class="nexus-league-fixture"><div><b>'+esc(teamMap.get(m.home_team_id)?.name||'Local')+'</b> vs <b>'+esc(teamMap.get(m.away_team_id)?.name||'Visitante')+'</b><br><small>'+esc(statusLabel(m.status))+' · '+esc(m.match_date?new Date(m.match_date).toLocaleString('es-MX'):'Fecha por definir')+'</small>'+(admin()?'<div class="nexus-league-actions"><input type="datetime-local" id="nexusLeagueDate-'+m.id+'" value="'+localDateValue(m.match_date)+'"><button class="btn small" data-match-date="'+m.id+'">Guardar fecha</button></div>':'')+'</div><div style="text-align:right"><b>'+(m.status==='finished'?m.home_goals+' - '+m.away_goals:'—')+'</b>'+(m.home_penalties!==null&&m.away_penalties!==null?'<br><small>Penales '+m.home_penalties+' - '+m.away_penalties+'</small>':'')+'</div></div>'+(tied&&admin()?'<div class="nexus-league-actions"><input type="number" min="0" max="30" id="nexusPenaltyHome-'+m.id+'" placeholder="Penales local" style="max-width:125px"><input type="number" min="0" max="30" id="nexusPenaltyAway-'+m.id+'" placeholder="Penales visita" style="max-width:125px"><button class="btn small" data-playoff-resolve="'+m.id+'">Resolver empate</button></div>':'');}).join(''))+'</div>').join('')||'<div class="nexus-league-empty">La fase final se genera automáticamente al terminar la liga: final directa con dos equipos, semifinal y final con tres, o semifinales y final con cuatro o más.</div>');
  const seasonName=activeSeason.season_label||seasonMap.get(activeSeason.season_id)?.name||'Temporada';
  const rulesRes=await supabase.from('competition_rules').select('version,title,body,effective_at').eq('competition_id',comp.id).eq('published',true).order('version',{ascending:false}).limit(1);
  if(rulesRes.error)throw rulesRes.error;
  const currentRule=rulesRes.data?.[0];
  const rulesHtml=currentRule
   ?'<article class="nexus-league-rule" style="padding:14px;border:1px solid rgba(215,182,111,.28);border-radius:12px;background:rgba(7,15,27,.55)"><div class="nexus-league-status">VERSIÓN '+esc(currentRule.version)+' · VIGENTE DESDE '+new Date(currentRule.effective_at).toLocaleDateString('es-MX')+'</div><h4 style="margin:8px 0 12px;color:#f2d28c">'+esc(currentRule.title)+'</h4><div class="nexus-league-rule-body" style="line-height:1.7;color:#d5deed;overflow-wrap:anywhere">'+esc(currentRule.body).replace(/\\r?\\n/g,'<br>')+'</div></article>'
   :'<div class="nexus-league-empty">El reglamento oficial de esta competición se publicará próximamente.</div>';
  panel.innerHTML=
   '<div class="row"><div><h3>'+esc(comp.name)+'</h3><div class="nexus-league-status">'+esc(statusLabel(activeSeason.status))+'</div><small class="muted">'+esc(seasonName)+(activeSeason.starts_at?' · Inicio '+new Date(activeSeason.starts_at).toLocaleString('es-MX'):'')+'</small></div><div><label for="nexusLeagueSeasonSelect">Temporada</label><select id="nexusLeagueSeasonSelect">'+seasonOptions+'</select></div></div>'+
   '<div class="nexus-league-actions">'+(admin()&&activeSeason.status==='registration'?'<button class="btn" id="nexusLeagueSchedule">Iniciar liga · generar calendario</button>':'')+'</div>'+
   '<div class="nexus-league-block"><h3>Equipos inscritos</h3>'+adminAddHtml+entryHtml+'</div>'+
   enrolledPlayersHtml+'<div class="nexus-league-block"><h3>Clasificación · '+(typeof session!=='undefined'&&['admin','dt'].includes(session?.role)?'tabla completa':'primeros lugares')+'</h3><div class="nexus-league-scroll"><table class="nexus-league-table"><thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>GF:GC</th><th>PTS</th></tr></thead><tbody>'+standingsHtml+'</tbody></table></div></div>'+
   '<div class="nexus-league-block"><h3>Estadísticas individuales</h3>'+goalsLeaders+assistLeaders+mvpLeaders+gkLeaders+defLeaders+'</div>'+
   '<div class="nexus-league-block"><h3>Jornadas y resultados</h3>'+fixtureHtml+'</div>'+(matchAppearancesHtml?'<div class="nexus-league-block"><h3>Alineaciones y jugadores que participaron</h3>'+matchAppearancesHtml+'</div>':'')+
   '<div class="nexus-league-block"><h3>Fases finales y palmarés</h3>'+playoffHtml+'</div>'+
   '<div class="nexus-league-block"><h3>Reglamento oficial</h3>'+rulesHtml+'</div>';
  $('nexusLeagueSeasonSelect').addEventListener('change',()=>{selectedSeasonId=$('nexusLeagueSeasonSelect').value;renderSelected();});
  panel.querySelectorAll('[data-entry-confirm]').forEach(b=>b.addEventListener('click',()=>confirmEntry(b.dataset.entryConfirm)));
  panel.querySelectorAll('[data-match-date]').forEach(b=>b.addEventListener('click',()=>saveMatchDate(b.dataset.matchDate)));
  panel.querySelectorAll('[data-playoff-resolve]').forEach(b=>b.addEventListener('click',()=>resolvePlayoff(b.dataset.playoffResolve)));
  const addTeam=$('nexusLeagueAdminAddTeam');if(addTeam)addTeam.addEventListener('click',addTeamToSeason);
  const sched=$('nexusLeagueSchedule');if(sched)sched.addEventListener('click',()=>generateSchedule(activeSeason));
 }catch(e){panel.innerHTML='<div class="nexus-league-empty">Error al cargar la liga: '+esc(e.message||e)+'</div>';}
}
async function renderSeasonById(comp,seasons,season){
 // Reloading the view keeps every query scoped to the chosen league and season.
 activeSeason=season;
 const old=selectedKey;selectedKey=comp.nexus_league_key;
 await renderSelected();
 selectedKey=old;
}
async function createSeason(){
 if(!admin())return;
 const comp=competitions.find(c=>c.nexus_league_key===selectedKey),name=$('nexusLeagueSeasonName')?.value.trim(),raw=$('nexusLeagueSeasonStart')?.value;
 if(!comp||!name)return alert('Escribe el nombre de la temporada.');
 const starts=raw?new Date(raw).toISOString():null;
 try{const r=await supabase.rpc('nexus_create_league_season',{p_league_key:selectedKey,p_season_label:name,p_starts_at:starts});if(r.error)throw r.error;$('nexusLeagueSeasonName').value='';$('nexusLeagueSeasonStart').value='';await load(true);alert('Temporada creada para '+comp.name+'.');}
 catch(e){alert('No se pudo crear la temporada: '+(e.message||e));}
}
async function addTeamToSeason(){
 if(!admin())return;
 const teamId=$('nexusLeagueAdminTeamSelect')?.value;
 const comp=competitions.find(c=>c.nexus_league_key===selectedKey);
 if(!teamId||!comp||!activeSeason||activeSeason.status!=='registration')return alert('Selecciona un equipo y verifica que la temporada admita altas administrativas.');
 try{
  const exists=await supabase.from('competition_entries').select('id').eq('competition_id',comp.id).eq('season_id',activeSeason.season_id).eq('team_id',teamId).maybeSingle();
  if(exists.error)throw exists.error;
  if(exists.data)throw new Error('Este equipo ya está agregado a la temporada.');
  const saved=await supabase.from('competition_entries').insert({competition_id:comp.id,season_id:activeSeason.season_id,team_id:teamId,status:'confirmed'}).select('id').maybeSingle();
  if(saved.error)throw saved.error;
  if(!saved.data)throw new Error('La base de datos no confirmó el alta del equipo.');
  alert('Equipo agregado correctamente a '+comp.name+'.');
  await renderSelected();
 }catch(e){alert('No se pudo agregar el equipo: '+(e.message||e));}
}
async function registerTeam(comp,season){
 if(session?.role!=='dt')return alert('Solo un DT puede inscribir a su equipo.');
 try{
  const u=await supabase.auth.getUser();if(u.error)throw u.error;if(!u.data.user)throw new Error('Sesión no válida.');
  const tm=await supabase.from('team_members').select('team_id,membership_role').eq('profile_id',u.data.user.id).in('membership_role',['head_coach','co_coach']);
  if(tm.error)throw tm.error;
  if(!tm.data?.length)throw new Error('Para inscribir un equipo debes ser DT o co-DT de un club.');
  if(tm.data.length>1)throw new Error('Tu cuenta tiene más de un equipo como DT. Contacta a administración para validar el club.');
  const teamId=tm.data[0].team_id;
  const team=await supabase.from('teams').select('approval_status').eq('id',teamId).maybeSingle();if(team.error)throw team.error;if(team.data?.approval_status!=='approved')throw new Error('Tu equipo debe estar aprobado por NEXUS antes de inscribirse.');
  const r=await supabase.from('competition_entries').insert({competition_id:comp.id,season_id:season.season_id,team_id:teamId,status:'registered'});
  if(r.error)throw r.error;
  alert('Solicitud de inscripción enviada. Administración debe confirmarla.');
  await renderSelected();
 }catch(e){alert('No se pudo inscribir el equipo: '+(e.message||e));}
}
async function confirmEntry(id){
 if(!admin())return;
 try{const r=await supabase.rpc('nexus_set_league_entry_status',{p_entry_id:id,p_status:'confirmed'});if(r.error)throw r.error;await renderSelected();}
 catch(e){alert('No se pudo confirmar la inscripción: '+(e.message||e));}
}
async function saveMatchDate(matchId){
 if(!admin())return;
 const raw=$('nexusLeagueDate-'+matchId)?.value;
 if(!raw)return alert('Selecciona fecha y hora del partido.');
 const date=new Date(raw);if(Number.isNaN(date.getTime()))return alert('La fecha y hora no son válidas.');
 try{const r=await supabase.from('matches').update({match_date:date.toISOString()}).eq('id',matchId).select('id').maybeSingle();if(r.error)throw r.error;if(!r.data)throw new Error('No se pudo guardar la fecha; verifica permisos de administración.');await renderSelected();}
 catch(e){alert('No se pudo guardar la fecha: '+(e.message||e));}
}
async function resolvePlayoff(matchId){
 if(!admin())return;
 const home=Number($('nexusPenaltyHome-'+matchId)?.value),away=Number($('nexusPenaltyAway-'+matchId)?.value);
 if(!Number.isInteger(home)||!Number.isInteger(away)||home<0||away<0||home>30||away>30||home===away)return alert('Captura un marcador de penales válido con un ganador.');
 try{
  const r=await supabase.from('matches').select('home_team_id,away_team_id').eq('id',matchId).maybeSingle();if(r.error)throw r.error;if(!r.data)throw new Error('Partido no encontrado.');
  const winner=home>away?r.data.home_team_id:r.data.away_team_id;
  const saved=await supabase.rpc('nexus_resolve_league_playoff_draw',{p_match_id:matchId,p_home_penalties:home,p_away_penalties:away,p_winner_team_id:winner});if(saved.error)throw saved.error;
  await renderSelected();
 }catch(e){alert('No se pudo resolver la eliminatoria: '+(e.message||e));}
}
async function generateSchedule(season){
 if(!admin()||!season)return;
 if(!confirm('Se generará un calendario de ida y vuelta únicamente con los equipos confirmados de esta liga. ¿Continuar?'))return;
 try{const r=await supabase.rpc('nexus_generate_league_fixtures',{p_season_id:season.season_id});if(r.error)throw r.error;alert('Calendario creado: '+r.data+' partidos.');await renderSelected();}
 catch(e){alert('No se pudo generar el calendario: '+(e.message||e));}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
const nexusOldRenderAll=renderAll;
renderAll=function(){nexusOldRenderAll();if(document.querySelector('#appShell main .view.active')?.id==='competiciones')load();};
window.nexusLeaguesInit=init;
window.nexusLeaguesRefresh=load;
})();