/* NEXUS PRO LEAGUE — módulos funcionales adicionales. Sin conexiones de redes sociales. */
(function(){
'use strict';
const supabase=window.nexusSupabase;
const ids=['nexusNewsroom','nexusCards','nexusScouting','nexusCalendar','nexusNotifications'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl=v=>{try{const u=new URL(String(v||''));return u.protocol==='https:'?u.href:'';}catch(_){return '';}};
const admin=()=>session?.role==='admin',signed=()=>['player','dt','admin'].includes(session?.role);
const msg=(id,s,bad)=>{const e=document.getElementById(id);if(e){e.textContent=s;e.classList.toggle('nexus-module-error',!!bad);}};
const empty=s=>'<div class="empty">'+esc(s)+'</div>';
const card=(title,body,tag)=>'<article class="card nexus-module-card"><div class="nexus-module-card-head"><b>'+esc(title)+'</b>'+(tag?'<span class="pill">'+esc(tag)+'</span>':'')+'</div>'+body+'</article>';
const user=async()=>{const r=await supabase.auth.getUser();if(r.error)throw r.error;if(!r.data.user)throw new Error('Inicia sesión para continuar.');return r.data.user;};
const moduleViewTemplates=new Map();
const moduleLogoByView={nexusNewsroom:'/assets/nexus-logo-newsroom.svg',nexusCards:'/assets/nexus-logo-cartas.svg',nexusScouting:'/assets/nexus-logo-scouting-module.svg',nexusCalendar:'/assets/nexus-logo-calendario.svg',nexusNotifications:'/assets/nexus-logo-notificaciones.svg',nexusAdminAudit:'/assets/nexus-logo-audit.svg',nexusAdminTeams:'/assets/nexus-logo-admin-equipos.svg',nexusAdminEntries:'/assets/nexus-logo-inscripciones.svg',nexusAdminPlayers:'/assets/nexus-logo-admin-jugadores.svg',nexusControl:'/assets/nexus-logo-control.svg'};
const navLogoByView={inicio:'/assets/nexus-logo-inicio.svg',competiciones:'/nexus-module-logos.svg#competitions',relampagos:'/nexus-module-logos.svg#lightning',jugadores:'/nexus-module-logos.svg#players',explorarJugadores:'/assets/nexus-logo-explorar.svg',rankingJugadores:'/nexus-module-logos.svg#ranking',equipos:'/assets/nexus-logo-equipo.svg',perfilJugador:'/nexus-module-logos.svg#profile',scouting:'/nexus-module-logos.svg#scouting',noticias:'/nexus-module-logos.svg#news',transmisiones:'/nexus-module-logos.svg#live',prensa:'/nexus-module-logos.svg#press',mercado:'/nexus-module-logos.svg#market',bajas:'/assets/nexus-logo-bajas.svg',ajustes:'/nexus-module-logos.svg#settings',nexusNewsroom:'/assets/nexus-logo-newsroom.svg',nexusCards:'/assets/nexus-logo-cartas.svg',nexusScouting:'/assets/nexus-logo-scouting-module.svg',nexusCalendar:'/assets/nexus-logo-calendario.svg',nexusNotifications:'/assets/nexus-logo-notificaciones.svg',nexusAdminAudit:'/assets/nexus-logo-audit.svg',nexusAdminTeams:'/assets/nexus-logo-admin-equipos.svg',nexusAdminEntries:'/assets/nexus-logo-inscripciones.svg',nexusAdminPlayers:'/assets/nexus-logo-admin-jugadores.svg'};
function addView(id,title,sub,html){
 const main=document.querySelector('#appShell main');if(!main||document.getElementById(id))return;
 const s=document.createElement('section');s.id=id;s.className='view';s.dataset.nexusLazyView='1';
 const heading=document.createElement('h1');heading.className='nexus-view-heading';
 const logoSrc=moduleLogoByView[id];if(logoSrc){const logo=document.createElement('img');logo.className='nexus-view-logo';logo.src=logoSrc;logo.alt='';logo.setAttribute('aria-hidden','true');heading.append(logo);}
 const label=document.createElement('span');label.textContent=title;heading.append(label);
 const description=document.createElement('p');description.className='sub';description.textContent=sub;
 s.append(heading,description);moduleViewTemplates.set(id,html);main.appendChild(s);
}
function ensureModuleView(id){
 const html=moduleViewTemplates.get(id);if(html===undefined)return;
 const section=document.getElementById(id);if(!section||section.dataset.nexusLazyView!=='1')return;
 section.insertAdjacentHTML('beforeend',html);delete section.dataset.nexusLazyView;moduleViewTemplates.delete(id);
}
function setup(){
 if(typeof supabase==='undefined'||typeof NEXUS_PUBLIC_VIEWS==='undefined')return;
 if(typeof window.show==='function'&&!window.show.__nexusLazyModuleViews){
  const originalShow=window.show;
  const lazyShow=function(id,...args){ensureModuleView(id);return originalShow.apply(this,[id,...args]);};
  lazyShow.__nexusLazyModuleViews=true;window.show=lazyShow;
 }
 const nav=document.getElementById('nav');if(!nav)return;
 const style=document.createElement('style');style.id='nexus-modules-styles';style.textContent='.nexus-view-heading{display:flex;align-items:center;gap:12px}.nexus-view-logo{width:54px;height:60px;object-fit:contain;filter:drop-shadow(0 0 10px rgba(95,180,230,.28))}.nexus-nav-logo{width:27px;height:30px;object-fit:contain;flex:0 0 27px;filter:drop-shadow(0 0 6px rgba(95,180,230,.2))}.nexus-module-toolbar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:12px 0 18px}.nexus-module-card{min-width:0}.nexus-module-card-head{display:flex;justify-content:space-between;gap:10px;align-items:center}.nexus-module-error{color:#ff8795!important}.nexus-player-card{min-height:230px;border:1px solid rgba(220,184,105,.5);background:radial-gradient(circle at 85% 10%,rgba(70,133,190,.25),transparent 42%),linear-gradient(145deg,#15243b,#091321)!important;overflow:hidden}.nexus-card-top,.nexus-card-footer{display:flex;align-items:center;justify-content:space-between;gap:8px}.nexus-card-rating{font-size:30px;font-weight:900;color:#f5c45e}.nexus-card-avatar{display:block;width:100%;height:112px;object-fit:cover;object-position:center 25%;border-radius:8px;margin:8px 0;background:#0b1625}.nexus-card-avatar-placeholder{height:112px;display:grid;place-items:center;margin:8px 0;border-radius:8px;background:linear-gradient(135deg,#132d4b,#081321);color:#e9c46a;font-weight:900;letter-spacing:4px}.nexus-card-position{font-size:23px;font-weight:800;color:#55d7c7}.nexus-card-footer img{max-width:34px;max-height:34px;object-fit:contain}.nexus-notification-unread{border-left:3px solid #f5c45e!important;background:rgba(245,196,94,.07)!important}';document.head.appendChild(style);
 const group=document.createElement('div');group.id='nexusModulesNav';group.className='nav-group';group.dataset.group='nexus';
 group.innerHTML='<span class="nav-group-label">UNIVERSO NEXUS</span><button data-view="nexusNewsroom">Newsroom</button><button data-view="nexusCards">Cartas Nexus</button><button data-view="nexusScouting">Scouting</button><button data-view="nexusCalendar">Calendario</button><button data-view="nexusNotifications">Notificaciones</button>';
 nav.appendChild(group);group.querySelectorAll('button[data-view]').forEach(b=>b.addEventListener('click',()=>show(b.dataset.view)));
 ids.forEach(id=>{if(!NEXUS_PUBLIC_VIEWS.includes(id))NEXUS_PUBLIC_VIEWS.push(id);});
 const adminGroup=document.createElement('div');adminGroup.id='nexusAdminNav';adminGroup.className='nav-group';adminGroup.dataset.group='admin';adminGroup.innerHTML='<span class="nav-group-label">ADMINISTRACIÓN</span><button data-view="nexusAdminAudit">Centro de auditoría</button><button data-view="competiciones">Ligas</button><button data-view="nexusAdminEntries">Inscripciones</button><button data-view="nexusAdminTeams">Equipos</button><button data-view="nexusAdminPlayers">Jugadores</button>';nav.appendChild(adminGroup);adminGroup.querySelectorAll('button[data-view]').forEach(b=>b.addEventListener('click',()=>{show(b.dataset.view);if(b.dataset.view==='nexusAdminAudit')loadAdminAudit();if(b.dataset.view==='nexusAdminEntries')loadAdminEntries();if(b.dataset.view==='nexusAdminTeams')loadAdminTeams();if(b.dataset.view==='nexusAdminPlayers')loadAdminPlayers();if(b.dataset.view==='competiciones'&&typeof window.nexusLeaguesRefresh==='function')window.nexusLeaguesRefresh();}));
 nav.querySelectorAll('button[data-view]').forEach(b=>{const src=navLogoByView[b.dataset.view];if(!src||b.querySelector('.nexus-nav-logo'))return;const img=document.createElement('img');img.className='nexus-nav-logo';img.src=src;img.alt='';img.setAttribute('aria-hidden','true');b.prepend(img);});
 addView('nexusNewsroom','Nexus Newsroom','Noticias oficiales, comunicados, transmisiones y contenido editorial de NEXUS.',
 '<div class="nexus-module-toolbar"><button class="btn" onclick="nexusModuleNews()">Actualizar</button><span id="nexusNewsStatus" class="muted">Cargando publicaciones…</span></div><div class="two"><div><h2>Nexus News</h2><div id="nexusNewsList"></div></div><div><h2>Nexus Live & Press Room</h2><div id="nexusMediaList"></div></div></div><div class="card" id="nexusNewsAdmin" style="display:none"><h2>Publicar contenido oficial</h2><p class="muted">Contenido alojado en NEXUS; no conecta cuentas de redes sociales.</p><div class="formgrid"><div><label>Título</label><input id="nexusMediaTitle" maxlength="160"></div><div><label>Tipo</label><select id="nexusMediaType"><option value="article">Noticia / artículo</option><option value="press_release">Comunicado / Press Room</option><option value="highlight">Resumen / destacado</option><option value="live_stream">Transmisión</option></select></div><div><label>URL HTTPS</label><input id="nexusMediaUrl" type="url" placeholder="https://…"></div><div><label>Descripción</label><input id="nexusMediaDescription" maxlength="3000"></div><div><label>Origen</label><select id="nexusMediaProvider"><option value="website">Sitio NEXUS</option><option value="other">Otro enlace web</option></select></div><div class="actions"><button class="btn primary" onclick="nexusModulePublish()">Publicar</button></div></div></div><div class="card" id="nexusAnnouncementAdmin" style="display:none"><h2>Publicar comunicado NEXUS</h2><p class="muted">Avisos generales oficiales, independientes de una liga específica.</p><div class="formgrid"><div><label>Título</label><input id="nexusAnnouncementTitle" maxlength="160"></div><div><label>Tipo</label><select id="nexusAnnouncementType"><option value="general">General</option><option value="official">Oficial</option><option value="press_release">Comunicado de prensa</option><option value="maintenance">Mantenimiento</option></select></div><div><label>Contenido</label><textarea id="nexusAnnouncementBody" rows="4" maxlength="10000"></textarea></div><div><label><input type="checkbox" id="nexusAnnouncementPinned"> Fijar comunicado</label></div><div class="actions"><button class="btn primary" onclick="nexusModulePublishAnnouncement()">Publicar comunicado</button></div></div></div>');
 addView('nexusCards','Cartas Nexus','Colección de futbolistas, ediciones temáticas, sobres y galería personal.',
 '<div class="grid"><div class="card"><div class="eyebrow">MI SALDO</div><h2 id="nexusCardBalance">—</h2><small class="muted">Fichas Nexus</small></div><div class="card"><div class="eyebrow">MI COLECCIÓN</div><h2 id="nexusCardOwned">—</h2><small class="muted">Cartas en tu galería</small></div><div class="card"><div class="eyebrow">EDICIONES ACTIVAS</div><h2 id="nexusCardEditionCount">—</h2></div></div><div class="nexus-module-toolbar"><button class="btn" onclick="nexusModuleCards()">Actualizar</button><span id="nexusCardsStatus" class="muted">Cargando cartas…</span></div><h2>Ediciones y sobres</h2><div id="nexusPacksList" class="grid"></div><h2>Galería de cartas</h2><div id="nexusCardGallery" class="grid"></div><h2>Mi inventario</h2><div id="nexusCardInventory"></div><div class="card" id="nexusCardAdmin" style="display:none"><h2>Administrar Fichas Nexus</h2><div class="formgrid"><div><label>ID de perfil</label><input id="nexusCreditProfile" placeholder="UUID del jugador"></div><div><label>Ajuste de Fichas (+ o -)</label><input id="nexusCreditDelta" type="number" step="1" placeholder="Ej. 500"></div><div class="wide"><label>Motivo</label><input id="nexusCreditReason" maxlength="200" placeholder="Motivo del ajuste"></div><div class="actions"><button class="btn primary" onclick="nexusModuleAdjustCredits()">Aplicar ajuste</button></div></div></div>');
 addView('nexusScouting','Nexus Scouting','Descubre talento, publica tu disponibilidad y recibe solicitudes de equipos.',
 '<div class="two"><div class="card" id="nexusScoutOwnForm"><h2>Mi ficha de scouting</h2><div class="formgrid"><div><label>Posición</label><select id="nexusScoutPosition"><option>PO</option><option>DFC</option><option>LI</option><option>LD</option><option>MCD</option><option>MC</option><option>MCO</option><option>MI</option><option>MD</option><option>DC</option></select></div><div><label>Plataforma</label><select id="nexusScoutPlatform"><option value="crossplay">Crossplay</option><option value="playstation">PlayStation</option><option value="xbox">Xbox</option><option value="pc">PC</option></select></div><div><label>Disponibilidad</label><select id="nexusScoutAvailability"><option value="available">Disponible</option><option value="weekends">Fines de semana</option><option value="evenings">Noches</option><option value="trial_only">Solo pruebas</option></select></div><div class="wide"><label>Descripción</label><textarea id="nexusScoutBio" maxlength="1000" rows="3"></textarea></div><div class="actions"><button class="btn primary" onclick="nexusModuleSaveScout()">Guardar ficha</button><span id="nexusScoutOwnStatus" class="muted"></span></div></div></div><div><h2>Jugadores disponibles</h2><div id="nexusScoutDirectory"></div></div></div><div class="card"><h2>Solicitudes de scouting</h2><div id="nexusScoutRequests"></div></div>');
 addView('nexusCalendar','Calendario Nexus','Fechas de competiciones, jornadas y eventos temáticos oficiales.',
 '<div class="nexus-module-toolbar"><button class="btn" onclick="nexusModuleCalendar()">Actualizar</button><span id="nexusCalendarStatus" class="muted">Cargando agenda…</span></div><div class="two"><div><h2>Competiciones</h2><div id="nexusCompetitionCalendar"></div></div><div><h2>Eventos Nexus</h2><div id="nexusThemeCalendar"></div></div></div><div class="card" id="nexusCalendarAdmin" style="display:none"><h2>Crear evento temático</h2><p class="muted">Programa eventos oficiales; solo los publicados y vigentes aparecen al público.</p><div class="formgrid"><div><label>Clave del evento</label><input id="nexusEventKey" maxlength="80" placeholder="nexus-season-2027"></div><div><label>Título</label><input id="nexusEventTitle" maxlength="120"></div><div><label>Clave visual</label><input id="nexusEventTheme" maxlength="80" value="npl-theme-custom" placeholder="npl-theme-custom"></div><div><label>Inicio</label><input id="nexusEventStart" type="datetime-local" required></div><div><label>Fin</label><input id="nexusEventEnd" type="datetime-local" required></div><div><label>Zona horaria</label><input id="nexusEventTimezone" value="America/Mexico_City"></div><div><label>Prioridad (1–1000)</label><input id="nexusEventPriority" type="number" min="1" max="1000" value="100"></div><div><label>Estado</label><select id="nexusEventStatus"><option value="draft">Borrador</option><option value="scheduled" selected>Programado</option><option value="published">Publicado</option><option value="cancelled">Cancelado</option></select></div><div><label>URL HTTPS (opcional)</label><input id="nexusEventSource" type="url" placeholder="https://…"></div><div><label>Descripción</label><textarea id="nexusEventDescription" rows="3" maxlength="2000"></textarea></div><div class="actions"><button class="btn primary" onclick="nexusModuleCreateThemeEvent()">Guardar evento</button></div></div></div>');
 addView('nexusNotifications','Notificaciones Nexus','Avisos personales sobre fichajes, cartas, solicitudes y actividad de tus equipos.',
 '<div class="nexus-module-toolbar"><button class="btn" onclick="nexusModuleNotifications()">Actualizar</button><span id="nexusNotificationsStatus" class="muted">Consulta tus notificaciones.</span></div><div id="nexusNotificationsList"></div>');
 addView('nexusAdminAudit','Centro de auditoría','Supervisión operativa y deportiva de solo lectura. No modifica resultados, plantillas ni inscripciones.', '<div class="nexus-module-toolbar"><button class="btn primary" onclick="nexusModuleRunAdminAudit()">Ejecutar auditoría técnica</button><button class="btn" onclick="nexusModuleCompetitionHealth()">Revisar estado de competiciones</button><span id="nexusAdminAuditStatus" class="muted">Auditoría pendiente de ejecutar.</span></div><div id="nexusAdminAuditSummary" class="grid"></div><div class="card"><h2>Comprobaciones técnicas</h2><div id="nexusAdminAuditChecks">'+empty('Ejecuta la auditoría para revisar la conexión y los módulos críticos.')+'</div></div><div class="card"><h2>Estado deportivo de las competiciones</h2><p class="muted">Alertas informativas: jornadas sin fecha, partidos con reportes incompletos, inscripciones pendientes y plantillas por encima del límite.</p><div id="nexusCompetitionHealthSummary" class="grid"></div><div id="nexusCompetitionHealthDetails">'+empty('Pulsa “Revisar estado de competiciones” para consultar los datos actuales.')+'</div></div><p class="muted">Las alertas no sancionan, no cambian estados y no sustituyen una revisión humana.</p>');
 addView('nexusAdminTeams','Equipos registrados','Revisa los clubes y aprueba los que cumplan los requisitos.','<div id="nexusAdminTeamsList"></div>');
 addView('nexusAdminEntries','Inscripciones a ligas','Consulta las solicitudes de equipos para cada competición y confirma su participación.','<div id="nexusAdminEntriesList"></div>');
 addView('nexusAdminPlayers','Jugadores registrados','Directorio de cuentas de jugadores de NEXUS PRO LEAGUE.','<div id="nexusAdminPlayersList"></div>');
 addView('nexusControl','Panel de administración','', '<div class="empty">Este panel fue sustituido por las cuatro secciones de administración.</div>');
 const oldRender=renderAll;renderAll=function(){oldRender();nexusModuleRefresh().catch(e=>console.warn('NEXUS modules:',e));};
 const oldPerm=applyPermissions;applyPermissions=function(){oldPerm();const b=document.getElementById('nexusControlNav');if(b)b.style.display=admin()?'':'none';};
 const oldLogout=logout;logout=async function(){await oldLogout();const b=document.getElementById('nexusControlNav');if(b)b.style.display=admin()?'':'none';};
 window.nexusModuleRunAdminAudit=loadAdminAudit;window.nexusModuleCompetitionHealth=loadCompetitionHealth;window.nexusModuleNews=loadNews;window.nexusModulePublish=publishMedia;window.nexusModulePublishAnnouncement=publishAnnouncement;window.nexusModuleCards=loadCards;window.nexusModuleOpenPack=openPack;window.nexusModuleAdjustCredits=adjustCredits;window.nexusModuleSaveScout=saveScout;window.nexusModuleRequestScout=requestScout;window.nexusModuleRespondScout=respondScout;window.nexusModuleCalendar=loadCalendar;window.nexusModuleCreateThemeEvent=createThemeEvent;window.nexusModuleUpdateThemeEvent=updateThemeEventStatus;window.nexusModuleNotifications=loadNotifications;window.nexusModuleMarkRead=markRead;
 applyPermissions();nexusRefreshNavGroups();
 nexusModuleRefresh(true).catch(e=>console.warn('NEXUS initialization:',e));
 if(document.querySelector('#appShell main .view.active')?.id!=='nexusCalendar')loadCalendar().catch(e=>console.warn('NEXUS seasonal calendar:',e));
}
async function loadCompetitionHealth(){
 if(!admin())return;
 const summary=document.getElementById('nexusCompetitionHealthSummary'),details=document.getElementById('nexusCompetitionHealthDetails');
 if(!summary||!details)return;
 summary.innerHTML=card('Consulta','<h2>En curso</h2>','SOLO LECTURA');
 details.innerHTML=empty('Consultando competiciones, temporadas, partidos, reportes y plantillas…');
 const read=async(key,query)=>{
  try{const r=await query;if(r.error)throw r.error;return{key,rows:r.data||[],error:null,capped:(r.data||[]).length>=2000};}
  catch(e){return{key,rows:[],error:e.message||String(e),capped:false};}
 };
 const base=await Promise.all([
  read('competiciones',supabase.from('competitions').select('id,name,nexus_league_key').not('nexus_league_key','is',null).limit(2000)),
  read('integrantes',supabase.from('team_members').select('team_id,membership_role').limit(2000))
 ]);
 const compRows=base[0].rows.filter(x=>['liga_mexicana_nexus','nexus_premier_league','nexus_mundial'].includes(x.nexus_league_key));
 const compIds=compRows.map(x=>x.id);
 const seasonResult=compIds.length?await read('temporadas oficiales',supabase.from('nexus_league_seasons').select('competition_id,season_id').in('competition_id',compIds).limit(2000)):{key:'temporadas oficiales',rows:[],error:null,capped:false};
 const seasonRows=seasonResult.rows;
 const seasonIds=[...new Set(seasonRows.map(x=>x.season_id).filter(Boolean))];
 const [entryResult,fixtureResult,matchResult]=await Promise.all([
  compIds.length?read('inscripciones',supabase.from('competition_entries').select('id,competition_id,season_id,team_id,status').in('competition_id',compIds).limit(2000)):{key:'inscripciones',rows:[],error:null,capped:false},
  seasonIds.length?read('jornadas',supabase.from('league_fixtures').select('id,season_id,home_team_id,away_team_id,round_number,match_id,status').in('season_id',seasonIds).limit(2000)):{key:'jornadas',rows:[],error:null,capped:false},
  compIds.length?read('partidos',supabase.from('matches').select('id,competition_id,season_id,home_team_id,away_team_id,status,match_date').in('competition_id',compIds).limit(2000)):{key:'partidos',rows:[],error:null,capped:false}
 ]);
 const fixtureRows=fixtureResult.rows;
 const fixtureMatchIds=[...new Set(fixtureRows.map(x=>x.match_id).filter(Boolean))];
 const reportResult=fixtureMatchIds.length?await read('reportes',supabase.from('match_team_reports').select('match_id,team_id,status').in('match_id',fixtureMatchIds).limit(2000)):{key:'reportes',rows:[],error:null,capped:false};
 const results=[...base,{...seasonResult},{...entryResult},{...fixtureResult},{...matchResult},{...reportResult}];
 const errors=results.filter(x=>x.error);
 const entries=entryResult.rows;
 const pendingEntries=entries.filter(x=>String(x.status||'').toLowerCase()==='registered');
 const matches=new Map(matchResult.rows.map(x=>[x.id,x]));
 const missingMatch=fixtureRows.filter(f=>!f.match_id||!matches.has(f.match_id));
 const missingDate=fixtureRows.filter(f=>{const m=matches.get(f.match_id);return !!m&&!m.match_date;});
 const reportsByMatch=new Map();
 reportResult.rows.forEach(r=>{if(!reportsByMatch.has(r.match_id))reportsByMatch.set(r.match_id,new Map());reportsByMatch.get(r.match_id).set(r.team_id,r.status);});
 const incompleteReports=fixtureRows.filter(f=>{
  const m=matches.get(f.match_id);if(!m||String(m.status||'').toLowerCase()!=='finished')return false;
  const sent=reportsByMatch.get(m.id)||new Map();
  return [m.home_team_id,m.away_team_id].filter(Boolean).some(teamId=>sent.get(teamId)!=='confirmed');
 });
 const rosterCounts=new Map();
 base[1].rows.filter(x=>String(x.membership_role||'').toLowerCase()==='player'&&x.team_id).forEach(x=>rosterCounts.set(x.team_id,(rosterCounts.get(x.team_id)||0)+1));
 const oversized=[...rosterCounts.entries()].filter(([,n])=>n>18);
 const metrics=[
  ['Ligas oficiales',compRows.length],
  ['Inscripciones pendientes',pendingEntries.length],
  ['Jornadas sin partido asociado',missingMatch.length],
  ['Partidos sin fecha asignada',missingDate.length],
  ['Partidos finalizados con reportes por confirmar',incompleteReports.length],
  ['Plantillas por encima de 18 jugadores',oversized.length]
 ];
 summary.innerHTML=metrics.map(([label,n])=>card(label,'<h2>'+n+'</h2>',n?'REVISAR':'OK')).join('');
 const lines=[];
 if(pendingEntries.length)lines.push('<h3>Inscripciones pendientes</h3>'+pendingEntries.slice(0,30).map(x=>'<div class="player"><div><b>Inscripción '+esc(String(x.id).slice(0,8))+'</b><small>Estado: '+esc(x.status||'sin estado')+' · Temporada: '+esc(x.season_id||'sin temporada')+'</small></div></div>').join(''));
 if(missingMatch.length)lines.push('<h3>Jornadas sin partido asociado</h3>'+missingMatch.slice(0,30).map(x=>'<div class="player"><div><b>Jornada '+esc(x.round_number??'—')+'</b><small>Temporada: '+esc(x.season_id||'—')+'</small></div></div>').join(''));
 if(missingDate.length)lines.push('<h3>Partidos sin fecha asignada</h3>'+missingDate.slice(0,30).map(x=>'<div class="player"><div><b>Partido '+esc(String(x.match_id).slice(0,8))+'</b><small>Jornada '+esc(x.round_number??'—')+'</small></div></div>').join(''));
 if(incompleteReports.length)lines.push('<h3>Reportes por confirmar</h3>'+incompleteReports.slice(0,30).map(x=>{const m=matches.get(x.match_id),sent=reportsByMatch.get(m.id)||new Map();return '<div class="player"><div><b>Partido '+esc(String(m.id).slice(0,8))+'</b><small>Jornada '+esc(x.round_number??'—')+' · '+[m.home_team_id,m.away_team_id].filter(Boolean).filter(id=>sent.get(id)==='confirmed').length+'/2 reportes confirmados</small></div></div>';}).join(''));
 if(oversized.length)lines.push('<h3>Plantillas por encima del límite</h3>'+oversized.map(([teamId,n])=>'<div class="player"><div><b>Equipo '+esc(String(teamId).slice(0,8))+'</b><small>'+n+' jugadores registrados</small></div></div>').join(''));
 if(errors.length)lines.push('<h3>Fuentes no disponibles</h3>'+errors.map(x=>'<div class="player"><div><b>'+esc(x.key)+'</b><small>'+esc(x.error)+'</small></div><span class="pill">No verificado</span></div>').join(''));
 if(results.some(x=>x.capped))lines.push('<p class="muted">Aviso: al menos una consulta alcanzó el límite de 2,000 filas; los totales pueden estar incompletos.</p>');
 if(!lines.length)lines.push(empty('No se detectaron alertas en las fuentes consultadas.'));
 details.innerHTML=lines.join('');
}
async function loadAdminAudit(){
 if(!admin())return;
 const status=document.getElementById('nexusAdminAuditStatus'),summary=document.getElementById('nexusAdminAuditSummary'),checksEl=document.getElementById('nexusAdminAuditChecks');
 if(!status||!summary||!checksEl)return;
 status.textContent='Ejecutando comprobaciones de solo lectura…';
 summary.innerHTML=card('Auditoría','<h2>En curso</h2>','NEXUS');
 checksEl.innerHTML=empty('Consultando autenticación y módulos críticos…');
 const checks=[];
 const add=(name,ok,detail)=>checks.push({name,ok,detail});
 try{
  const auth=await supabase.auth.getUser();
  if(auth.error)throw auth.error;
  const currentUser=auth.data.user;
  add('Sesión autenticada',!!currentUser,currentUser?'La sesión de Supabase está activa.':'No existe una sesión autenticada.');
  if(!currentUser)throw new Error('No hay sesión autenticada.');
  const ownProfile=await supabase.from('profiles').select('id,role').eq('id',currentUser.id).maybeSingle();
  if(ownProfile.error)throw ownProfile.error;
  const isAdmin=ownProfile.data?.role==='admin';
  add('Rol administrativo',isAdmin,isAdmin?'El perfil autenticado tiene rol admin.':'El perfil autenticado no tiene rol admin.');
  if(!isAdmin)throw new Error('La cuenta autenticada no tiene rol de administrador.');
  const tables=[
   ['Perfiles','profiles'],['Equipos','teams'],['Integrantes de equipos','team_members'],
   ['Competiciones','competitions'],['Inscripciones','competition_entries'],
   ['Temporadas','seasons'],['Calendario de liga','league_fixtures'],
   ['Partidos y resultados','matches'],['Clasificación','league_standings'],
   ['Estadísticas individuales','player_match_stats'],['Solicitudes de DT','coach_applications'],
   ['Notificaciones','notifications']
  ];
  const results=await Promise.all(tables.map(async([label,table])=>{
   try{const r=await supabase.from(table).select('*',{count:'exact',head:true});if(r.error)throw r.error;return{label,table,ok:true,detail:'Tabla accesible · '+(r.count??'conteo no disponible')+' registros.'};}
   catch(e){return{label,table,ok:false,detail:e.message||String(e)};}
  }));
  results.forEach(r=>add(r.label,r.ok,r.detail));
  const okCount=checks.filter(x=>x.ok).length,failCount=checks.length-okCount;
  summary.innerHTML=[
   card('Comprobaciones correctas','<h2>'+okCount+'</h2>','LECTURA'),
   card('Alertas','<h2>'+failCount+'</h2>',failCount?'REVISAR':'SIN ALERTAS'),
   card('Tablas revisadas','<h2>'+tables.length+'</h2>','SUPABASE')
  ].join('');
  checksEl.innerHTML=checks.map(c=>'<div class="player"><div><b>'+esc(c.name)+'</b><small>'+esc(c.detail)+'</small></div><span class="pill">'+(c.ok?'Correcto':'Revisar')+'</span></div>').join('');
  status.textContent=failCount?'Auditoría finalizada · '+failCount+' comprobación(es) requieren revisión.':'Auditoría finalizada · todas las comprobaciones respondieron correctamente.';
 }catch(e){
  add('Ejecución de auditoría',false,e.message||String(e));
  summary.innerHTML=card('Auditoría incompleta','<h2>Revisar acceso</h2>','ATENCIÓN');
  checksEl.innerHTML=checks.map(c=>'<div class="player"><div><b>'+esc(c.name)+'</b><small>'+esc(c.detail)+'</small></div><span class="pill">'+(c.ok?'Correcto':'Revisar')+'</span></div>').join('');
  status.textContent='Auditoría incompleta · '+(e.message||'No se pudo completar.');
 }
}
async function loadNews(){
 const newsAdmin=document.getElementById('nexusNewsAdmin');if(newsAdmin)newsAdmin.style.display=admin()?'':'none';
 const announcementAdmin=document.getElementById('nexusAnnouncementAdmin');if(announcementAdmin)announcementAdmin.style.display=admin()?'':'none';
 msg('nexusNewsStatus','Consultando publicaciones…');
 try{
  const [n,g,m]=await Promise.all([supabase.from('competition_announcements').select('id,title,body,announcement_type,pinned,created_at,competition_id').eq('published',true).order('pinned',{ascending:false}).order('created_at',{ascending:false}).limit(30),supabase.from('nexus_newsroom_announcements').select('id,title,body,announcement_type,pinned,created_at').eq('published',true).order('pinned',{ascending:false}).order('created_at',{ascending:false}).limit(30),supabase.from('competition_media').select('id,media_type,provider,title,description,url,created_at').eq('published',true).order('created_at',{ascending:false}).limit(30)]);
  if(n.error)throw n.error;if(g.error)throw g.error;if(m.error)throw m.error;
  const ne=document.getElementById('nexusNewsList'),me=document.getElementById('nexusMediaList');
  const articles=(m.data||[]).filter(x=>x.media_type==='article'),mediaItems=(m.data||[]).filter(x=>x.media_type!=='article');
  const announcements=[...(g.data||[]),...(n.data||[])].sort((a,b)=>Number(b.pinned)-Number(a.pinned)||new Date(b.created_at)-new Date(a.created_at));
  const announcementHtml=announcements.map(x=>card(x.title,'<p>'+esc(x.body)+'</p><small class="muted">'+esc(x.announcement_type)+' · '+new Date(x.created_at).toLocaleDateString('es-MX')+'</small>',x.pinned?'FIJADO':'')).join('');
  const articleHtml=articles.map(x=>{const u=safeUrl(x.url);return card(x.title,'<p>'+esc(x.description||'')+'</p><small class="muted">ARTÍCULO · '+esc(x.provider)+'</small>'+(u?'<p><a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">Leer noticia</a></p>':''),'NEXUS NEWS');}).join('');
  if(ne)ne.innerHTML=announcementHtml+articleHtml||empty('Todavía no hay noticias publicadas.');
  if(me)me.innerHTML=mediaItems.map(x=>{const u=safeUrl(x.url);return card(x.title,'<p>'+esc(x.description||'')+'</p><small class="muted">'+esc(x.media_type)+' · '+esc(x.provider)+'</small>'+(u?'<p><a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">Abrir contenido</a></p>':''),x.media_type.replace('_',' ').toUpperCase());}).join('')||empty('No hay transmisiones, destacados o comunicados multimedia.');
  const a=document.getElementById('nexusNewsAdmin');if(a)a.style.display=admin()?'':'none';
  const aa=document.getElementById('nexusAnnouncementAdmin');if(aa)aa.style.display=admin()?'':'none';
  msg('nexusNewsStatus',announcements.length+' comunicados · '+(m.data||[]).length+' publicaciones multimedia.');
 }catch(e){msg('nexusNewsStatus','No se pudo cargar el Newsroom: '+(e.message||e),true);}
}
async function publishAnnouncement(){
 if(!admin())return alert('Solo administración puede publicar comunicados.');
 try{
  const u=await user();
  const title=document.getElementById('nexusAnnouncementTitle').value.trim();
  const body=document.getElementById('nexusAnnouncementBody').value.trim();
  const announcement_type=document.getElementById('nexusAnnouncementType').value;
  const pinned=document.getElementById('nexusAnnouncementPinned').checked;
  if(title.length<3)throw new Error('El título debe tener al menos 3 caracteres.');
  if(body.length<3)throw new Error('El comunicado debe tener contenido.');
  const r=await supabase.from('nexus_newsroom_announcements').insert({author_profile_id:u.id,title,body,announcement_type,pinned,published:true});
  if(r.error)throw r.error;
  ['nexusAnnouncementTitle','nexusAnnouncementBody'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('nexusAnnouncementPinned').checked=false;
  await loadNews();alert('Comunicado publicado en Nexus Newsroom.');
 }catch(e){alert('No se pudo publicar el comunicado: '+(e.message||e));}
}
async function publishMedia(){
 if(!admin())return alert('Solo administración puede publicar contenido.');
 try{
  const u=await user(),title=document.getElementById('nexusMediaTitle').value.trim(),url=safeUrl(document.getElementById('nexusMediaUrl').value.trim());
  const description=document.getElementById('nexusMediaDescription').value.trim()||null,media_type=document.getElementById('nexusMediaType').value,provider=document.getElementById('nexusMediaProvider').value;
  if(title.length<3)throw new Error('El título debe tener al menos 3 caracteres.');if(!url)throw new Error('La dirección debe ser una URL HTTPS válida.');
  const r=await supabase.from('competition_media').insert({created_by:u.id,media_type,provider,title,description,url,published:true});if(r.error)throw r.error;
  ['nexusMediaTitle','nexusMediaUrl','nexusMediaDescription'].forEach(id=>document.getElementById(id).value='');await loadNews();alert('Contenido publicado en Nexus Newsroom.');
 }catch(e){alert('No se pudo publicar: '+(e.message||e));}
}
async function loadCards(){
 const cardAdmin=document.getElementById('nexusCardAdmin');if(cardAdmin)cardAdmin.style.display=admin()?'':'none';
 msg('nexusCardsStatus','Cargando ediciones y cartas…');
 try{
  const [ed,pk,ca]=await Promise.all([supabase.from('nexus_card_editions').select('id,title,theme_key,description,status').in('status',['active','scheduled']).limit(60),supabase.from('nexus_card_packs').select('id,edition_id,name,description,price_credits,cards_per_pack,is_active').eq('is_active',true).limit(60),supabase.from('nexus_player_cards').select('id,profile_id,edition_id,card_code,edition_title_snapshot,theme_key_snapshot,card_type,rarity,overall,position,stats,is_active').eq('is_active',true).order('overall',{ascending:false}).limit(120)]);
  for(const r of [ed,pk,ca])if(r.error)throw r.error;
  const em=new Map((ed.data||[]).map(x=>[x.id,x])),activeEditionIds=new Set((ed.data||[]).filter(x=>x.status==='active').map(x=>x.id)),activePacks=(pk.data||[]).filter(x=>activeEditionIds.has(x.edition_id)),activeCards=(ca.data||[]).filter(x=>activeEditionIds.has(x.edition_id)),profiles=[...new Set(activeCards.map(x=>x.profile_id).filter(Boolean))];
  const d=profiles.length?await supabase.from('public_player_directory').select('*').in('id',profiles):{data:[],error:null};if(d.error)throw d.error;const names=new Map((d.data||[]).map(x=>[x.id,x]));
  const pe=document.getElementById('nexusPacksList'),ge=document.getElementById('nexusCardGallery');
  if(pe)pe.innerHTML=activePacks.map(x=>card(x.name,'<p>'+esc(x.description||em.get(x.edition_id)?.title||'Sobre Nexus')+'</p><small class="muted">'+(x.cards_per_pack===1?'1 sobre':'Paquete de '+x.cards_per_pack+' sobres')+' · '+x.price_credits+' Fichas Nexus · '+esc(em.get(x.edition_id)?.title||'Edición')+'</small><p><button class="btn primary" onclick="nexusModuleOpenPack(\''+x.id+'\')" '+(signed()?'':'disabled')+'>Abrir sobre</button></p>',em.get(x.edition_id)?.theme_key||'NEXUS')).join('')||empty('No hay sobres activos.');
  if(ge)ge.innerHTML=activeCards.map(x=>{const p=names.get(x.profile_id)||{},avatar=safeUrl(p.avatar_url),badge=safeUrl(p.team_badge_url);return '<article class="card nexus-player-card"><div class="nexus-card-top"><span class="eyebrow">'+esc(x.rarity)+' · '+esc(x.card_type)+'</span><strong class="nexus-card-rating">'+(x.overall||'—')+'</strong></div>'+(avatar?'<img class="nexus-card-avatar" src="'+esc(avatar)+'" alt="" loading="lazy">':'<div class="nexus-card-avatar-placeholder">NEXUS</div>')+'<h3>'+esc(p.gamertag||'Jugador NEXUS')+'</h3><div class="nexus-card-position">'+esc(x.position)+'</div><div class="nexus-card-footer">'+(badge?'<img src="'+esc(badge)+'" alt="" loading="lazy">':'')+'<span>'+(p.jersey_number?'#'+esc(p.jersey_number):'')+'</span></div><b>'+esc(x.card_code)+'</b><small class="muted">'+esc(x.edition_title_snapshot)+'</small></article>';}).join('')||empty('Las cartas aparecerán aquí cuando haya ediciones activas.');
  let balance=0,inv=[];
  if(signed()){const u=await user();const [w,i]=await Promise.all([supabase.from('nexus_card_wallets').select('balance').eq('profile_id',u.id).maybeSingle(),supabase.from('nexus_card_inventory').select('id,player_card_id,acquired_via,acquired_at,status').eq('owner_profile_id',u.id).eq('status','owned').order('acquired_at',{ascending:false}).limit(100)]);if(w.error)throw w.error;if(i.error)throw i.error;balance=w.data?.balance||0;inv=i.data||[];}
  document.getElementById('nexusCardBalance').textContent=signed()?Number(balance).toLocaleString('es-MX'):'Inicia sesión';document.getElementById('nexusCardOwned').textContent=signed()?inv.length:'—';document.getElementById('nexusCardEditionCount').textContent=(ed.data||[]).filter(x=>x.status==='active').length;  const ie=document.getElementById('nexusCardInventory'),cids=[...new Set(inv.map(x=>x.player_card_id))],mine=cids.length?await supabase.from('nexus_player_cards').select('id,card_code,card_type,rarity,overall,position,edition_title_snapshot').in('id',cids):{data:[],error:null};if(mine.error)throw mine.error;const mm=new Map((mine.data||[]).map(x=>[x.id,x]));
  if(ie)ie.innerHTML=signed()?inv.map(x=>{const c=mm.get(x.player_card_id);return '<div class="player"><div><b>'+esc(c?.card_code||'Carta')+'</b><small>'+esc(c?.edition_title_snapshot||'Edición')+' · '+esc(c?.rarity||'')+'</small></div><span class="pill">'+esc(c?.overall||'—')+' · '+esc(c?.position||'')+'</span></div>';}).join('')||empty('Todavía no tienes cartas.'):empty('Inicia sesión para consultar tu colección.');
  msg('nexusCardsStatus',activeCards.length+' cartas de ediciones activas · '+activePacks.length+' sobres disponibles.');
 }catch(e){msg('nexusCardsStatus','No se pudo cargar Cartas Nexus: '+(e.message||e),true);}
}
async function openPack(id){
 if(!signed())return alert('Inicia sesión para abrir sobres.');if(!confirm('¿Confirmas que deseas abrir este sobre? Se descontarán las Fichas Nexus correspondientes.'))return;
 try{const r=await supabase.rpc('nexus_open_card_pack',{p_pack_id:id});if(r.error)throw r.error;alert('¡Sobre abierto! Recibiste '+(Array.isArray(r.data)?r.data.length:0)+' carta(s).');await loadCards();}
 catch(e){alert('No se pudo abrir el sobre: '+(e.message||e));}
}
async function adjustCredits(){
 if(!admin())return alert('Solo administración puede ajustar Fichas Nexus.');
 try{const profileId=document.getElementById('nexusCreditProfile').value.trim(),delta=Number(document.getElementById('nexusCreditDelta').value),reason=document.getElementById('nexusCreditReason').value.trim();if(!profileId||!Number.isSafeInteger(delta)||delta===0||reason.length<3)throw new Error('Indica un UUID, un ajuste entero distinto de cero y un motivo válido.');const r=await supabase.rpc('nexus_admin_adjust_card_credits',{p_profile_id:profileId,p_delta:delta,p_reason:reason});if(r.error)throw r.error;alert('Ajuste aplicado. Nuevo saldo: '+r.data);document.getElementById('nexusCreditDelta').value='';document.getElementById('nexusCreditReason').value='';await loadCards();}
 catch(e){alert('No se pudo ajustar el saldo: '+(e.message||e));}
}
async function loadScouting(){
 const form=document.getElementById('nexusScoutOwnForm');if(form)form.style.display=signed()?'':'none';
 const de=document.getElementById('nexusScoutDirectory'),re=document.getElementById('nexusScoutRequests');
 try{
  const r=await supabase.from('scouting_profiles').select('id,profile_id,position,platform,availability,bio,status,updated_at').eq('status','active').order('updated_at',{ascending:false}).limit(100);if(r.error)throw r.error;
  const ids=[...new Set((r.data||[]).map(x=>x.profile_id))],p=ids.length?await supabase.from('public_player_directory').select('*').in('id',ids):{data:[],error:null};if(p.error)throw p.error;const nm=new Map((p.data||[]).map(x=>[x.id,x.gamertag]));
  if(de)de.innerHTML=(r.data||[]).map(x=>card(nm.get(x.profile_id)||'Jugador','<p>'+esc(x.position)+' · '+esc(x.platform)+' · '+esc(x.availability)+'</p><p>'+esc(x.bio||'')+'</p><button class="btn small" onclick="nexusModuleRequestScout(\''+x.id+'\')" '+(session?.role==='dt'?'':'disabled title="Solo un DT puede solicitar una prueba"')+'>Solicitar prueba</button>','SCOUTING')).join('')||empty('Todavía no hay jugadores disponibles en scouting.');
  if(signed()){
   const u=await user(),own=await supabase.from('scouting_profiles').select('*').eq('profile_id',u.id).maybeSingle();if(own.error)throw own.error;
   if(own.data){document.getElementById('nexusScoutPosition').value=own.data.position;document.getElementById('nexusScoutPlatform').value=own.data.platform;document.getElementById('nexusScoutAvailability').value=own.data.availability;document.getElementById('nexusScoutBio').value=own.data.bio||'';}
   const q=await supabase.from('scouting_requests').select('id,scouting_profile_id,message,status,response,created_at').order('created_at',{ascending:false}).limit(50);if(q.error)throw q.error;
   if(re)re.innerHTML=(q.data||[]).map(x=>{const canRespond=!!own.data&&x.scouting_profile_id===own.data.id&&x.status==='pending';return '<div class="player"><div><b>'+esc(x.status.toUpperCase())+'</b><small>'+esc(x.message)+'</small>'+(x.response?'<small>'+esc(x.response)+'</small>':'')+'</div><span class="pill">'+new Date(x.created_at).toLocaleDateString('es-MX')+'</span>'+(canRespond?'<div class="actions"><button class="btn small primary" onclick="nexusModuleRespondScout(\''+x.id+'\',true)">Aceptar</button><button class="btn small danger" onclick="nexusModuleRespondScout(\''+x.id+'\',false)">Rechazar</button></div>':'')+'</div>';}).join('')||empty('No hay solicitudes relacionadas con tu perfil.');
  }else if(re)re.innerHTML=empty('Inicia sesión para consultar tus solicitudes.');
 }catch(e){if(de)de.innerHTML=empty('No se pudo cargar scouting: '+(e.message||e));}
}
async function saveScout(){
 try{const u=await user(),payload={profile_id:u.id,position:document.getElementById('nexusScoutPosition').value,platform:document.getElementById('nexusScoutPlatform').value,availability:document.getElementById('nexusScoutAvailability').value,bio:document.getElementById('nexusScoutBio').value.trim()||null,status:'active',updated_at:new Date().toISOString()};const r=await supabase.from('scouting_profiles').upsert(payload,{onConflict:'profile_id'});if(r.error)throw r.error;msg('nexusScoutOwnStatus','Ficha guardada.');await loadScouting();}
 catch(e){msg('nexusScoutOwnStatus','No se pudo guardar: '+(e.message||e),true);}
}
async function requestScout(id){
 if(session?.role!=='dt')return alert('Solo un DT puede solicitar una prueba.');
 try{const u=await user(),t=await supabase.from('team_members').select('team_id,membership_role').eq('profile_id',u.id).in('membership_role',['head_coach','co_coach','coach','dt']);if(t.error)throw t.error;const teams=[...new Set((t.data||[]).map(x=>x.team_id))];if(!teams.length)throw new Error('Tu cuenta no tiene un equipo con permisos de DT.');
 let tid=teams[0];if(teams.length>1){const list=teams.map(x=>x+' — '+(db.teams.find(y=>y.id===x)?.name||'Equipo')).join('\\n');tid=prompt('Selecciona el ID del equipo:\\n'+list,tid);if(!tid)return;if(!teams.includes(tid))throw new Error('Equipo no válido.');}
 const message=prompt('Mensaje para el jugador (mínimo 5 caracteres):','Nos interesa invitarte a una prueba con nuestro equipo.');if(!message)return;if(message.trim().length<5)throw new Error('El mensaje debe tener al menos 5 caracteres.');const r=await supabase.from('scouting_requests').insert({scouting_profile_id:id,team_id:tid,requested_by:u.id,message:message.trim(),status:'pending'});if(r.error)throw r.error;alert('Solicitud enviada.');await loadScouting();}
 catch(e){alert('No se pudo enviar la solicitud: '+(e.message||e));}
}
async function respondScout(id,accepted){
 try{const r=await supabase.from('scouting_requests').update({status:accepted?'accepted':'rejected',response:accepted?'Solicitud aceptada por el jugador.':'Solicitud rechazada por el jugador.',updated_at:new Date().toISOString()}).eq('id',id).eq('status','pending').select('id').maybeSingle();if(r.error)throw r.error;if(!r.data)throw new Error('La solicitud ya no está pendiente o no tienes permisos para responderla.');alert(accepted?'Solicitud aceptada.':'Solicitud rechazada.');await loadScouting();}
 catch(e){alert('No se pudo responder: '+(e.message||e));}
}
async function loadCalendar(){
 const adminForm=document.getElementById('nexusCalendarAdmin');if(adminForm)adminForm.style.display=admin()?'':'none';
 msg('nexusCalendarStatus','Consultando jornadas, partidos y eventos…');
 try{
  const now=new Date().toISOString();
  const [c,e]=await Promise.all([
   supabase.from('competitions').select('id,name,nexus_league_key,competition_type,status,start_date,competition_scope,platform').not('nexus_league_key','is',null).order('start_date',{ascending:true}).limit(100),
   (admin()?supabase.from('nexus_theme_events').select('id,event_key,title,theme_key,starts_at,ends_at,timezone,description,status,source_url,priority').order('starts_at',{ascending:true}).limit(100):supabase.from('nexus_theme_events').select('id,event_key,title,theme_key,starts_at,ends_at,timezone,description,status,source_url,priority').eq('status','published').gt('ends_at',now).order('starts_at',{ascending:true}).limit(100))
  ]);
  if(c.error)throw c.error;if(e.error)throw e.error;
  const comps=c.data||[],compIds=comps.map(x=>x.id);let seasons=[],fixtures=[],matches=[];
  if(compIds.length){
   const sr=await supabase.from('nexus_league_seasons').select('id,season_id,season_label,status,starts_at,created_at,competition_id').in('competition_id',compIds).order('created_at',{ascending:false});
   if(sr.error)throw sr.error;seasons=sr.data||[];
   const seasonIds=[...new Set(seasons.map(x=>x.season_id).filter(Boolean))];
   if(seasonIds.length){
    const [fr,mr]=await Promise.all([
     supabase.from('league_fixtures').select('id,season_id,home_team_id,away_team_id,leg,round_number,match_id,status').in('season_id',seasonIds).order('round_number',{ascending:true}),
     supabase.from('matches').select('id,season_id,competition_id,match_number,home_team_id,away_team_id,home_goals,away_goals,status,match_date').in('season_id',seasonIds).order('match_date',{ascending:true})
    ]);
    if(fr.error)throw fr.error;if(mr.error)throw mr.error;fixtures=fr.data||[];matches=mr.data||[];
   }
  }
  const teamIds=[...new Set([...fixtures.flatMap(x=>[x.home_team_id,x.away_team_id]),...matches.flatMap(x=>[x.home_team_id,x.away_team_id])].filter(Boolean))];let teams=[];
  if(teamIds.length){const tr=await supabase.from('teams').select('id,name').in('id',teamIds);if(tr.error)throw tr.error;teams=tr.data||[];}
  const teamMap=new Map(teams.map(x=>[x.id,x.name])),compMap=new Map(comps.map(x=>[x.id,x])),seasonMap=new Map(seasons.map(x=>[x.season_id,x])),matchMap=new Map(matches.map(x=>[x.id,x]));
  const fixtureRows=fixtures.map(f=>({f,m:matchMap.get(f.match_id),season:seasonMap.get(f.season_id),comp:compMap.get(seasonMap.get(f.season_id)?.competition_id||matchMap.get(f.match_id)?.competition_id)})).sort((a,b)=>new Date(a.m?.match_date||'2999-01-01')-new Date(b.m?.match_date||'2999-01-01'));
  const dateLabel=v=>v?new Date(v).toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'}):'Fecha por confirmar';
  const upcoming=fixtureRows.filter(x=>!x.m||x.m.status!=='finished'),played=fixtureRows.filter(x=>x.m?.status==='finished');
  const renderFixture=x=>{const {f,m,season,comp}=x,home=teamMap.get(m?.home_team_id||f.home_team_id)||'Local',away=teamMap.get(m?.away_team_id||f.away_team_id)||'Visitante',score=m&&m.status==='finished'?'<b>'+m.home_goals+' – '+m.away_goals+'</b>':'<span class="pill gold">Por jugar</span>';return card((comp?.name||'Competición')+' · Jornada '+f.round_number,'<p><b>'+esc(home)+'</b> vs <b>'+esc(away)+'</b></p><div class="row"><small class="muted">'+esc(season?.season_label||'Temporada')+' · '+(f.leg===1?'Ida':'Vuelta')+'</small>'+score+'</div><small class="muted">'+esc(dateLabel(m?.match_date))+'</small>',comp?.nexus_league_key||'PARTIDO');};
  const ce=document.getElementById('nexusCompetitionCalendar'),te=document.getElementById('nexusThemeCalendar');
  if(ce)ce.innerHTML='<h3>Próximos encuentros</h3>'+(upcoming.map(renderFixture).join('')||empty('Todavía no hay jornadas programadas. Los partidos aparecerán aquí cuando se genere el calendario y tengan fecha.'))+'<h3 style="margin-top:22px">Resultados recientes</h3>'+(played.slice().reverse().slice(0,12).map(renderFixture).join('')||empty('Todavía no hay resultados confirmados.'));
  window.NEXUS_EVENT_CALENDAR=(e.data||[]).filter(x=>x.status==='published'&&x.theme_key).map(x=>{const z=x.timezone||'America/Mexico_City',fmt=v=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:z,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(v)),g=k=>p.find(y=>y.type===k)?.value||'00';return g('year')+'-'+g('month')+'-'+g('day');};return{type:String(x.theme_key).replace(/^npl-theme-/,''),start:fmt(x.starts_at),end:fmt(x.ends_at),priority:Number(x.priority)||0};}).filter(x=>x.type&&x.start&&x.end);
  if(typeof nexusApplySeasonalTheme==='function')nexusApplySeasonalTheme();
  if(te)te.innerHTML=(e.data||[]).map(x=>{const u=safeUrl(x.source_url),editor=admin()?'<div class="nexus-module-toolbar"><select id="nexusEventStatus-'+x.id+'"><option value="draft" '+(x.status==='draft'?'selected':'')+'>Borrador</option><option value="scheduled" '+(x.status==='scheduled'?'selected':'')+'>Programado</option><option value="published" '+(x.status==='published'?'selected':'')+'>Publicado</option><option value="cancelled" '+(x.status==='cancelled'?'selected':'')+'>Cancelado</option></select><button class="btn small" data-event-status="'+x.id+'">Guardar estado</button></div>':'';return card(x.title,'<p>'+esc(x.description||'')+'</p><small class="muted">'+esc(dateLabel(x.starts_at))+' — '+esc(dateLabel(x.ends_at))+'</small>'+(admin()?'<small class="muted">'+esc(x.status)+' · prioridad '+x.priority+'</small>':'')+(u?'<p><a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">Más información</a></p>':'')+editor,x.theme_key);}).join('')||empty(admin()?'No hay eventos temáticos registrados.':'No hay eventos temáticos publicados.');
  if(te)te.querySelectorAll('[data-event-status]').forEach(b=>b.addEventListener('click',()=>updateThemeEventStatus(b.dataset.eventStatus)));
  msg('nexusCalendarStatus',comps.length+' ligas · '+seasons.length+' temporadas · '+upcoming.length+' próximos partidos · '+played.length+' resultados · '+(e.data||[]).length+' eventos.');
 }catch(e){msg('nexusCalendarStatus','No se pudo cargar el calendario: '+(e.message||e),true);}
}
async function createThemeEvent(){
 if(!admin())return alert('Solo administración puede programar eventos.');
 try{
  const u=await user();
  const event_key=document.getElementById('nexusEventKey').value.trim();
  const title=document.getElementById('nexusEventTitle').value.trim();
  const theme_key=document.getElementById('nexusEventTheme').value.trim();
  const startRaw=document.getElementById('nexusEventStart').value;
  const endRaw=document.getElementById('nexusEventEnd').value;
  const timezone=document.getElementById('nexusEventTimezone').value.trim()||'America/Mexico_City';
  const priority=Number(document.getElementById('nexusEventPriority').value||100);
  const status=document.getElementById('nexusEventStatus').value;
  const source_url=safeUrl(document.getElementById('nexusEventSource').value.trim())||null;
  const description=document.getElementById('nexusEventDescription').value.trim()||null;
  if(!/^[a-z0-9][a-z0-9_-]{2,79}$/.test(event_key))throw new Error('La clave debe usar minúsculas, números, guiones o guion bajo.');
  if(title.length<3)throw new Error('El título debe tener al menos 3 caracteres.');
  if(!/^npl-theme-[a-z0-9-]{2,60}$/.test(theme_key))throw new Error('La clave visual debe comenzar con npl-theme-.');
  if(!startRaw||!endRaw)throw new Error('Indica fecha de inicio y fin.');
  const starts_at=new Date(startRaw),ends_at=new Date(endRaw);
  if(Number.isNaN(starts_at.getTime())||Number.isNaN(ends_at.getTime())||ends_at<=starts_at)throw new Error('La fecha de fin debe ser posterior al inicio.');
  try{new Intl.DateTimeFormat('es-MX',{timeZone:timezone}).format(starts_at);}catch(_){throw new Error('La zona horaria no es válida.');}
  if(!Number.isInteger(priority)||priority<1||priority>1000)throw new Error('La prioridad debe estar entre 1 y 1000.');
  if(document.getElementById('nexusEventSource').value.trim()&&!source_url)throw new Error('La URL debe ser HTTPS.');
  const r=await supabase.from('nexus_theme_events').insert({event_key,title,theme_key,starts_at:starts_at.toISOString(),ends_at:ends_at.toISOString(),timezone,priority,source_url,description,status,created_by:u.id});
  if(r.error)throw r.error;
  ['nexusEventKey','nexusEventTitle','nexusEventStart','nexusEventEnd','nexusEventSource','nexusEventDescription'].forEach(id=>document.getElementById(id).value='');
  await loadCalendar();alert('Evento guardado en Calendario Nexus.');
 }catch(e){alert('No se pudo guardar el evento: '+(e.message||e));}
}
async function updateThemeEventStatus(id){
 if(!admin())return;
 const status=document.getElementById('nexusEventStatus-'+id)?.value;
 if(!['draft','scheduled','published','cancelled'].includes(status))return alert('Estado de evento no válido.');
 try{const r=await supabase.from('nexus_theme_events').update({status,updated_at:new Date().toISOString()}).eq('id',id).select('id').maybeSingle();if(r.error)throw r.error;if(!r.data)throw new Error('No se pudo actualizar el evento.');await loadCalendar();}
 catch(e){alert('No se pudo actualizar el evento: '+(e.message||e));}
}
async function loadNotifications(){
 const el=document.getElementById('nexusNotificationsList');if(!signed()){if(el)el.innerHTML=empty('Inicia sesión para ver tus notificaciones.');return;}
 msg('nexusNotificationsStatus','Cargando notificaciones…');
 try{const u=await user(),r=await supabase.from('notifications').select('id,notification_type,title,body,href,read_at,created_at').eq('profile_id',u.id).order('created_at',{ascending:false}).limit(100);if(r.error)throw r.error;
 if(el)el.innerHTML=(r.data||[]).map(x=>'<div class="player '+(x.read_at?'':'nexus-notification-unread')+'"><div><b>'+esc(x.title)+'</b><small>'+esc(x.body)+'</small><small>'+new Date(x.created_at).toLocaleString('es-MX')+'</small></div>'+(x.read_at?'<span class="pill">Leída</span>':'<button class="btn small" onclick="nexusModuleMarkRead(\''+x.id+'\')">Marcar leída</button>')+'</div>').join('')||empty('No tienes notificaciones.');
 msg('nexusNotificationsStatus',(r.data||[]).filter(x=>!x.read_at).length+' sin leer.');
 }catch(e){msg('nexusNotificationsStatus','No se pudieron cargar las notificaciones: '+(e.message||e),true);}
}
async function markRead(id){try{const u=await user(),r=await supabase.from('notifications').update({read_at:new Date().toISOString()}).eq('id',id).eq('profile_id',u.id);if(r.error)throw r.error;await loadNotifications();}catch(e){alert('No se pudo actualizar: '+(e.message||e));}}
async function loadAdminTeams(){
 if(!admin())return;const el=document.getElementById('nexusAdminTeamsList');if(!el)return;el.innerHTML=empty('Cargando equipos…');
 try{const r=await supabase.from('teams').select('id,name,approval_status,created_at').order('created_at',{ascending:false});if(r.error)throw r.error;
 el.innerHTML=(r.data||[]).map(t=>'<div class="player"><div><b>'+esc(t.name)+'</b><small>Estado: '+esc(t.approval_status||'approved')+' · '+(t.created_at?new Date(t.created_at).toLocaleDateString('es-MX'):'')+'</small></div><div class="actions">'+(t.approval_status==='pending'?'<button class="btn primary small" data-approve-team="'+t.id+'">Aprobar</button><button class="btn danger small" data-reject-team="'+t.id+'">Rechazar</button>':'')+'</div></div>').join('')||empty('No hay equipos registrados.');
 el.querySelectorAll('[data-approve-team]').forEach(b=>b.addEventListener('click',async()=>{b.disabled=true;await window.approveCreatedTeam(b.dataset.approveTeam);await loadAdminTeams();}));
 el.querySelectorAll('[data-reject-team]').forEach(b=>b.addEventListener('click',async()=>{b.disabled=true;await window.rejectCreatedTeam(b.dataset.rejectTeam);await loadAdminTeams();}));
 }catch(e){el.innerHTML=empty('No se pudieron cargar los equipos: '+(e.message||e));}
}
async function loadAdminPlayers(){
 if(!admin())return;const el=document.getElementById('nexusAdminPlayersList');if(!el)return;el.innerHTML=empty('Cargando jugadores…');
 try{const r=await supabase.from('profiles').select('id,gamertag,platform,nationality,primary_position,created_at,role').eq('role','player').order('created_at',{ascending:false});if(r.error)throw r.error;
 el.innerHTML=(r.data||[]).map(p=>'<div class="player"><div><b>'+esc(p.gamertag||'Jugador sin gamertag')+'</b><small>'+esc(p.primary_position||'Posición sin definir')+' · '+esc(p.platform||'Plataforma sin definir')+' · '+esc(p.nationality||'País sin definir')+'</small></div></div>').join('')||empty('No hay jugadores registrados.');
 }catch(e){el.innerHTML=empty('No se pudieron cargar los jugadores: '+(e.message||e));}
}
async function loadAdminEntries(){
 if(!admin())return;const el=document.getElementById('nexusAdminEntriesList');if(!el)return;el.innerHTML=empty('Cargando inscripciones…');
 try{const [entries,teams,comps]=await Promise.all([supabase.from('competition_entries').select('*').order('created_at',{ascending:false}),supabase.from('teams').select('id,name'),supabase.from('competitions').select('id,name,nexus_league_key')]);for(const r of [entries,teams,comps])if(r.error)throw r.error;
 const tm=new Map((teams.data||[]).map(x=>[x.id,x.name])),cm=new Map((comps.data||[]).map(x=>[x.id,x.name]));
 el.innerHTML=(entries.data||[]).map(e=>'<div class="player"><div><b>'+esc(tm.get(e.team_id)||'Equipo')+'</b><small>'+esc(cm.get(e.competition_id)||'Liga')+' · Temporada '+esc(e.season_id||'')+' · Estado: '+esc(e.status||'pendiente')+'</small></div><div class="actions">'+(e.status==='registered'?'<button class="btn primary small" data-confirm-entry="'+e.id+'">Confirmar inscripción</button>':'')+'</div></div>').join('')||empty('Todavía no hay solicitudes de inscripción.');
 el.querySelectorAll('[data-confirm-entry]').forEach(b=>b.addEventListener('click',async()=>{b.disabled=true;try{const r=await supabase.rpc('nexus_set_league_entry_status',{p_entry_id:b.dataset.confirmEntry,p_status:'confirmed'});if(r.error)throw r.error;await loadAdminEntries();}catch(e){alert('No se pudo confirmar: '+(e.message||e));b.disabled=false;}}));
 }catch(e){el.innerHTML=empty('No se pudieron cargar las inscripciones: '+(e.message||e));}
}
async function loadControl(){
 if(!admin())return;
 const me=document.getElementById('nexusAdminMetrics'),pendingEl=document.getElementById('nexusAdminPendingTeams'),playersEl=document.getElementById('nexusAdminPlayers'),countEl=document.getElementById('nexusAdminPendingCount'),co=document.getElementById('nexusAdminCompetitions');
 if(me)me.innerHTML=card('Sincronizando','Consultando datos…');
 try{
  const [teamsRes,profilesRes,competitionsRes]=await Promise.all([
   supabase.from('teams').select('id,name,approval_status,created_at').order('created_at',{ascending:false}).limit(200),
   supabase.from('profiles').select('id,gamertag,role,platform,created_at').neq('role','admin').order('created_at',{ascending:false}).limit(200),
   supabase.from('competitions').select('id,name,competition_type,status,start_date,nexus_league_key').order('created_at',{ascending:false}).limit(30)
  ]);
  for(const r of [teamsRes,profilesRes,competitionsRes])if(r.error)throw r.error;
  const teams=teamsRes.data||[],players=profilesRes.data||[],competitions=competitionsRes.data||[];
  const pending=teams.filter(t=>t.approval_status==='pending'),approved=teams.filter(t=>t.approval_status==='approved');
  if(me)me.innerHTML=[
   card('Ligas oficiales','<h2>'+competitions.filter(c=>!!c.nexus_league_key).length+'</h2>','COMPETICIONES'),
   card('Equipos aprobados','<h2>'+approved.length+'</h2>','CLUBES'),
   card('Por aprobar','<h2>'+pending.length+'</h2>','PENDIENTES'),
   card('Jugadores registrados','<h2>'+players.filter(p=>p.role==='player').length+'</h2>','CUENTAS')
  ].join('');
  if(countEl)countEl.textContent=pending.length+' pendientes';
  if(pendingEl)pendingEl.innerHTML=pending.slice(0,12).map(t=>'<div class="player"><div><b>'+esc(t.name)+'</b><small>Enviado '+(t.created_at?new Date(t.created_at).toLocaleDateString('es-MX'):'')+'</small></div><div class="actions"><button class="btn primary small" data-admin-approve="'+t.id+'">Aprobar</button><button class="btn danger small" data-admin-reject="'+t.id+'">Rechazar</button></div></div>').join('')||empty('No hay equipos pendientes de aprobación.');
  if(playersEl)playersEl.innerHTML=players.filter(p=>p.role==='player').slice(0,12).map(p=>'<div class="player"><div><b>'+esc(p.gamertag||'Jugador sin gamertag')+'</b><small>'+esc(p.platform||'Plataforma sin definir')+'</small></div><span class="pill">Jugador</span></div>').join('')||empty('Todavía no hay jugadores registrados.');
  if(co)co.innerHTML=competitions.filter(c=>c.nexus_league_key).map(c=>'<div class="player"><div><b>'+esc(c.name)+'</b><small>'+esc(c.status||'Sin estado')+'</small></div><span class="pill">Liga Nexus</span></div>').join('')||empty('No se encontraron ligas oficiales.');

  if(pendingEl){
   pendingEl.querySelectorAll('[data-admin-approve]').forEach(b=>b.addEventListener('click',async()=>{b.disabled=true;try{await window.approveCreatedTeam(b.dataset.adminApprove);await loadControl();}finally{b.disabled=false;}}));
   pendingEl.querySelectorAll('[data-admin-reject]').forEach(b=>b.addEventListener('click',async()=>{b.disabled=true;try{await window.rejectCreatedTeam(b.dataset.adminReject);await loadControl();}finally{b.disabled=false;}}));
  }
 }catch(e){if(me)me.innerHTML=empty('No se pudo consultar el panel: '+(e.message||e));if(pendingEl)pendingEl.innerHTML=empty('No se pudieron cargar los equipos.');if(playersEl)playersEl.innerHTML=empty('No se pudieron cargar los jugadores.');}
}
async function nexusModuleRefresh(force){
 const id=document.querySelector('#appShell main .view.active')?.id;
 if(id==='nexusNewsroom')await loadNews();if(id==='nexusCards')await loadCards();if(id==='nexusScouting')await loadScouting();if(id==='nexusCalendar')await loadCalendar();if(id==='nexusNotifications')await loadNotifications();if(id==='nexusControl')await loadControl();
}
window.nexusSyncAdminNavigation=function(){
 const isAdmin=admin(),nav=document.getElementById('nav'),adminGroup=document.getElementById('nexusAdminNav');
 if(!nav||!adminGroup)return;
 adminGroup.style.display=isAdmin?'':'none';
 nav.querySelectorAll('.nav-group').forEach(group=>{
  if(group===adminGroup)return;
  const visible=[...group.querySelectorAll('button[data-view]')].some(b=>getComputedStyle(b).display!=='none');
  group.style.display=visible?'':'none';
 });
 adminGroup.querySelectorAll('button[data-view]').forEach(b=>b.style.display=isAdmin?'':'none');
};
// Apply role visibility immediately when dynamically loaded modules create navigation.
window.nexusSyncAdminNavigation();
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();
// nexus-leagues.js se carga una sola vez desde index.html.
})();