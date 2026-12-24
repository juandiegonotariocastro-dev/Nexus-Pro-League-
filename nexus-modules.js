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
function addView(id,title,sub,html){const main=document.querySelector('#appShell main');if(!main||document.getElementById(id))return;const s=document.createElement('section');s.id=id;s.className='view';s.innerHTML='<h1>'+esc(title)+'</h1><p class="sub">'+esc(sub)+'</p>'+html;main.appendChild(s);}
function setup(){
 if(typeof supabase==='undefined'||typeof NEXUS_PUBLIC_VIEWS==='undefined')return;
 const nav=document.getElementById('nav');if(!nav)return;
 const style=document.createElement('style');style.id='nexus-modules-styles';style.textContent='.nexus-module-toolbar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:12px 0 18px}.nexus-module-card{min-width:0}.nexus-module-card-head{display:flex;justify-content:space-between;gap:10px;align-items:center}.nexus-module-error{color:#ff8795!important}.nexus-player-card{min-height:230px;border:1px solid rgba(220,184,105,.5);background:radial-gradient(circle at 85% 10%,rgba(70,133,190,.25),transparent 42%),linear-gradient(145deg,#15243b,#091321)!important;overflow:hidden}.nexus-card-top,.nexus-card-footer{display:flex;align-items:center;justify-content:space-between;gap:8px}.nexus-card-rating{font-size:30px;font-weight:900;color:#f5c45e}.nexus-card-avatar{display:block;width:100%;height:112px;object-fit:cover;object-position:center 25%;border-radius:8px;margin:8px 0;background:#0b1625}.nexus-card-avatar-placeholder{height:112px;display:grid;place-items:center;margin:8px 0;border-radius:8px;background:linear-gradient(135deg,#132d4b,#081321);color:#e9c46a;font-weight:900;letter-spacing:4px}.nexus-card-position{font-size:23px;font-weight:800;color:#55d7c7}.nexus-card-footer img{max-width:34px;max-height:34px;object-fit:contain}.nexus-notification-unread{border-left:3px solid #f5c45e!important;background:rgba(245,196,94,.07)!important}';document.head.appendChild(style);
 const group=document.createElement('div');group.id='nexusModulesNav';group.className='nav-group';group.dataset.group='nexus';
 group.innerHTML='<span class="nav-group-label">UNIVERSO NEXUS</span><button data-view="nexusNewsroom">Newsroom</button><button data-view="nexusCards">Cartas Nexus</button><button data-view="nexusScouting">Scouting</button><button data-view="nexusCalendar">Calendario</button><button data-view="nexusNotifications">Notificaciones</button>';
 nav.appendChild(group);group.querySelectorAll('button[data-view]').forEach(b=>b.addEventListener('click',()=>show(b.dataset.view)));
 ids.forEach(id=>{if(!NEXUS_PUBLIC_VIEWS.includes(id))NEXUS_PUBLIC_VIEWS.push(id);});
 const adminGroup=document.createElement('div');adminGroup.id='nexusAdminNav';adminGroup.className='nav-group';adminGroup.dataset.group='admin';adminGroup.innerHTML='<span class="nav-group-label">ADMINISTRACIÓN</span><button data-view="competiciones">Ligas</button><button data-view="nexusAdminEntries">Inscripciones</button><button data-view="nexusAdminTeams">Equipos</button><button data-view="nexusAdminPlayers">Jugadores</button>';nav.appendChild(adminGroup);adminGroup.querySelectorAll('button[data-view]').forEach(b=>b.addEventListener('click',()=>{show(b.dataset.view);if(b.dataset.view==='nexusAdminEntries')loadAdminEntries();if(b.dataset.view==='nexusAdminTeams')loadAdminTeams();if(b.dataset.view==='nexusAdminPlayers')loadAdminPlayers();if(b.dataset.view==='competiciones'&&typeof window.nexusLeaguesRefresh==='function')window.nexusLeaguesRefresh();}));
 addView('nexusNewsroom','Nexus Newsroom','Noticias oficiales, comunicados, transmisiones y contenido editorial de NEXUS.',
 '<div class="nexus-module-toolbar"><button class="btn" onclick="nexusModuleNews()">Actualizar</button><span id="nexusNewsStatus" class="muted">Cargando publicaciones…</span></div><div class="two"><div><h2>Nexus News</h2><div id="nexusNewsList"></div></div><div><h2>Nexus Live & Press Room</h2><div id="nexusMediaList"></div></div></div><div class="card" id="nexusNewsAdmin" style="display:none"><h2>Publicar contenido oficial</h2><p class="muted">Contenido alojado en NEXUS; no conecta cuentas de redes sociales.</p><div class="formgrid"><div><label>Título</label><input id="nexusMediaTitle" maxlength="160"></div><div><label>Tipo</label><select id="nexusMediaType"><option value="article">Noticia / artículo</option><option value="press_release">Comunicado / Press Room</option><option value="highlight">Resumen / destacado</option><option value="live_stream">Transmisión</option></select></div><div><label>URL HTTPS</label><input id="nexusMediaUrl" type="url" placeholder="https://…"></div><div><label>Descripción</label><input id="nexusMediaDescription" maxlength="3000"></div><div><label>Origen</label><select id="nexusMediaProvider"><option value="website">Sitio NEXUS</option><option value="other">Otro enlace web</option></select></div><div class="actions"><button class="btn primary" onclick="nexusModulePublish()">Publicar</button></div></div></div><div class="card" id="nexusAnnouncementAdmin" style="display:none"><h2>Publicar comunicado NEXUS</h2><p class="muted">Avisos generales oficiales, independientes de una liga específica.</p><div class="formgrid"><div><label>Título</label><input id="nexusAnnouncementTitle" maxlength="160"></div><div><label>Tipo</label><select id="nexusAnnouncementType"><option value="general">General</option><option value="official">Oficial</option><option value="press_release">Comunicado de prensa</option><option value="maintenance">Mantenimiento</option></select></div><div><label>Contenido</label><textarea id="nexusAnnouncementBody" rows="4" maxlength="10000"></textarea></div><div><label><input type="checkbox" id="nexusAnnouncementPinned"> Fijar comunicado</label></div><div class="actions"><button class="btn primary" onclick="nexusModulePublishAnnouncement()">Publicar comunicado</button></div></div></div>');
 addView('nexusCards','Cartas Nexus','Colección de futbolistas, ediciones temáticas, sobres y galería personal.',
 '<div class="grid"><div class="card"><div class="eyebrow">MI SALDO</div><h2 id="nexusCardBalance">—</h2><small class="muted">Fichas Nexus</small></div><div class="card"><div class="eyebrow">MI COLECCIÓN</div><h2 id="nexusCardOwned">—</h2><small class="muted">Cartas en tu galería</small></div><div class="card"><div class="eyebrow">EDICIONES ACTIVAS</div><h2 id="nexusCardEditionCount">—</h2></div></div><div class="nexus-module-toolbar"><button class="btn" onclick="nexusModuleCards()">Actualizar</button><span id="nexusCardsStatus" class="muted">Cargando cartas…</span></div><h2>Ediciones y sobres</h2><div id="nexusPacksList" class="grid"></div><h2>Galería de cartas</h2><div id="nexusCardGallery" class="grid"></div><h2>Mi inventario</h2><div id="nexusCardInventory"></div><div class="card" id="nexusCardAdmin" style="display:none"><h2>Administrar Fichas Nexus</h2><div class="formgrid"><div><label>ID de perfil</label><input id="nexusCreditProfile" placeholder="UUID del jugador"></div><div><label>Ajuste de Fichas (+ o -)</label><input id="nexusCreditDelta" type="number" step="1" placeholder="Ej. 500"></div><div class="wide"><label>Motivo</label><input id="nexusCreditReason" maxlength="200" placeholder="Motivo del ajuste"></div><div class="actions"><button class="btn primary" onclick="nexusModuleAdjustCredits()">Aplicar ajuste</button></div></div></div>');
 addView('nexusScouting','Nexus Scouting','Descubre talento, publica tu disponibilidad y recibe solicitudes de equipos.',
 '<div class="two"><div class="card" id="nexusScoutOwnForm"><h2>Mi ficha de scouting</h2><div class="formgrid"><div><label>Posición</label><select id="nexusScoutPosition"><option>PO</option><option>DFC</option><option>LI</option><option>LD</option><option>MCD</option><option>MC</option><option>MCO</option><option>MI</option><option>MD</option><option>DC</option></select></div><div><label>Plataforma</label><select id="nexusScoutPlatform"><option value="crossplay">Crossplay</option><option value="playstation">PlayStation</option><option value="xbox">Xbox</option><option value="pc">PC</option></select></div><div><label>Disponibilidad</label><select id="nexusScoutAvailability"><option value="available">Disponible</option><option value="weekends">Fines de semana</option><option value="evenings">Noches</option><option value="trial_only">Solo pruebas</option></select></div><div><label>Nivel / experiencia</label><input id="nexusScoutLevel" maxlength="120"></div><div class="wide"><label>Descripción</label><textarea id="nexusScoutBio" maxlength="1000" rows="3"></textarea></div><div class="actions"><button class="btn primary" onclick="nexusModuleSaveScout()">Guardar ficha</button><span id="nexusScoutOwnStatus" class="muted"></span></div></div></div><div><h2>Jugadores disponibles</h2><div id="nexusScoutDirectory"></div></div></div><div class="card"><h2>Solicitudes de scouting</h2><div id="nexusScoutRequests"></div></div>');
 addView('nexusCalendar','Calendario Nexus','Fechas de competiciones, jornadas y eventos temáticos oficiales.',
 '<div class="nexus-module-toolbar"><button class="btn" onclick="nexusModuleCalendar()">Actualizar</button><span id="nexusCalendarStatus" class="muted">Cargando agenda…</span></div><div class="two"><div><h2>Competiciones</h2><div id="nexusCompetitionCalendar"></div></div><div><h2>Eventos Nexus</h2><div id="nexusThemeCalendar"></div></div></div><div class="card" id="nexusCalendarAdmin" style="display:none"><h2>Crear evento temático</h2><p class="muted">Programa eventos oficiales; solo los publicados y vigentes aparecen al público.</p><div class="formgrid"><div><label>Clave del evento</label><input id="nexusEventKey" maxlength="80" placeholder="nexus-season-2027"></div><div><label>Título</label><input id="nexusEventTitle" maxlength="120"></div><div><label>Clave visual</label><input id="nexusEventTheme" maxlength="80" value="npl-theme-custom" placeholder="npl-theme-custom"></div><div><label>Inicio</label><input id="nexusEventStart" type="datetime-local" required></div><div><label>Fin</label><input id="nexusEventEnd" type="datetime-local" required></div><div><label>Zona horaria</label><input id="nexusEventTimezone" value="America/Mexico_City"></div><div><label>Prioridad (1–1000)</label><input id="nexusEventPriority" type="number" min="1" max="1000" value="100"></div><div><label>Estado</label><select id="nexusEventStatus"><option value="draft">Borrador</option><option value="scheduled" selected>Programado</option><option value="published">Publicado</option><option value="cancelled">Cancelado</option></select></div><div><label>URL HTTPS (opcional)</label><input id="nexusEventSource" type="url" placeholder="https://…"></div><div><label>Descripción</label><textarea id="nexusEventDescription" rows="3" maxlength="2000"></textarea></div><div class="actions"><button class="btn primary" onclick="nexusModuleCreateThemeEvent()">Guardar evento</button></div></div></div>');
 addView('nexusNotifications','Notificaciones Nexus','Avisos personales sobre fichajes, cartas, solicitudes y actividad de tus equipos.',
 '<div class="nexus-module-toolbar"><button class="btn" onclick="nexusModuleNotifications()">Actualizar</button><span id="nexusNotificationsStatus" class="muted">Consulta tus notificaciones.</span></div><div id="nexusNotificationsList"></div>');
 addView('nexusAdminTeams','Equipos registrados','Revisa los clubes y aprueba los que cumplan los requisitos.','<div id="nexusAdminTeamsList"></div>');
 addView('nexusAdminEntries','Inscripciones a ligas','Consulta las solicitudes de equipos para cada competición y confirma su participación.','<div id="nexusAdminEntriesList"></div>');
 addView('nexusAdminPlayers','Jugadores registrados','Directorio de cuentas de jugadores de NEXUS PRO LEAGUE.','<div id="nexusAdminPlayersList"></div>');
 addView('nexusControl','Panel de administración','', '<div class="empty">Este panel fue sustituido por las cuatro secciones de administración.</div>');
 const oldRender=renderAll;renderAll=function(){oldRender();nexusModuleRefresh().catch(e=>console.warn('NEXUS modules:',e));};
 const oldPerm=applyPermissions;applyPermissions=function(){oldPerm();const b=document.getElementById('nexusControlNav');if(b)b.style.display=admin()?'':'none';};
 const oldLogout=logout;logout=async function(){await oldLogout();const b=document.getElementById('nexusControlNav');if(b)b.style.display=admin()?'':'none';};
 window.nexusModuleNews=loadNews;window.nexusModulePublish=publishMedia;window.nexusModulePublishAnnouncement=publishAnnouncement;window.nexusModuleCards=loadCards;window.nexusModuleOpenPack=openPack;window.nexusModuleAdjustCredits=adjustCredits;window.nexusModuleSaveScout=saveScout;window.nexusModuleRequestScout=requestScout;window.nexusModuleRespondScout=respondScout;window.nexusModuleCalendar=loadCalendar;window.nexusModuleCreateThemeEvent=createThemeEvent;window.nexusModuleUpdateThemeEvent=updateThemeEventStatus;window.nexusModuleNotifications=loadNotifications;window.nexusModuleMarkRead=markRead;
 applyPermissions();nexusRefreshNavGroups();
 nexusModuleRefresh(true).catch(e=>console.warn('NEXUS initialization:',e));
 if(document.querySelector('#appShell main .view.active')?.id!=='nexusCalendar')loadCalendar().catch(e=>console.warn('NEXUS seasonal calendar:',e));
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
  const em=new Map((ed.data||[]).map(x=>[x.id,x])),profiles=[...new Set((ca.data||[]).map(x=>x.profile_id).filter(Boolean))];
  const d=profiles.length?await supabase.from('public_player_directory').select('*').in('id',profiles):{data:[],error:null};if(d.error)throw d.error;const names=new Map((d.data||[]).map(x=>[x.id,x]));
  const pe=document.getElementById('nexusPacksList'),ge=document.getElementById('nexusCardGallery');
  if(pe)pe.innerHTML=(pk.data||[]).map(x=>card(x.name,'<p>'+esc(x.description||em.get(x.edition_id)?.title||'Sobre Nexus')+'</p><small class="muted">'+(x.cards_per_pack===1?'1 sobre':'Paquete de '+x.cards_per_pack+' sobres')+' · '+x.price_credits+' Fichas Nexus · '+esc(em.get(x.edition_id)?.title||'Edición')+'</small><p><button class="btn primary" onclick="nexusModuleOpenPack(\''+x.id+'\')" '+(signed()?'':'disabled')+'>Abrir sobre</button></p>',em.get(x.edition_id)?.theme_key||'NEXUS')).join('')||empty('No hay sobres activos.');
  if(ge)ge.innerHTML=(ca.data||[]).map(x=>{const p=names.get(x.profile_id)||{},avatar=safeUrl(p.avatar_url),badge=safeUrl(p.team_badge_url);return '<article class="card nexus-player-card"><div class="nexus-card-top"><span class="eyebrow">'+esc(x.rarity)+' · '+esc(x.card_type)+'</span><strong class="nexus-card-rating">'+(x.overall||'—')+'</strong></div>'+(avatar?'<img class="nexus-card-avatar" src="'+esc(avatar)+'" alt="" loading="lazy">':'<div class="nexus-card-avatar-placeholder">NEXUS</div>')+'<h3>'+esc(p.gamertag||'Jugador NEXUS')+'</h3><div class="nexus-card-position">'+esc(x.position)+'</div><div class="nexus-card-footer">'+(badge?'<img src="'+esc(badge)+'" alt="" loading="lazy">':'')+'<span>'+(p.jersey_number?'#'+esc(p.jersey_number):'')+'</span></div><b>'+esc(x.card_code)+'</b><small class="muted">'+esc(x.edition_title_snapshot)+'</small></article>';}).join('')||empty('Las cartas aparecerán aquí cuando haya ediciones activas.');
  let balance=0,inv=[];
  if(signed()){const u=await user();const [w,i]=await Promise.all([supabase.from('nexus_card_wallets').select('balance').eq('profile_id',u.id).maybeSingle(),supabase.from('nexus_card_inventory').select('id,player_card_id,acquired_via,acquired_at,status').eq('owner_profile_id',u.id).eq('status','owned').order('acquired_at',{ascending:false}).limit(100)]);if(w.error)throw w.error;if(i.error)throw i.error;balance=w.data?.balance||0;inv=i.data||[];}
  document.getElementById('nexusCardBalance').textContent=signed()?Number(balance).toLocaleString('es-MX'):'Inicia sesión';document.getElementById('nexusCardOwned').textContent=signed()?inv.length:'—';document.getElementById('nexusCardEditionCount').textContent=(ed.data||[]).length;  const ie=document.getElementById('nexusCardInventory'),cids=[...new Set(inv.map(x=>x.player_card_id))],mine=cids.length?await supabase.from('nexus_player_cards').select('id,card_code,card_type,rarity,overall,position,edition_title_snapshot').in('id',cids):{data:[],error:null};if(mine.error)throw mine.error;const mm=new Map((mine.data||[]).map(x=>[x.id,x]));
  if(ie)ie.innerHTML=signed()?inv.map(x=>{const c=mm.get(x.player_card_id);return '<div class="player"><div><b>'+esc(c?.card_code||'Carta')+'</b><small>'+esc(c?.edition_title_snapshot||'Edición')+' · '+esc(c?.rarity||'')+'</small></div><span class="pill">'+esc(c?.overall||'—')+' · '+esc(c?.position||'')+'</span></div>';}).join('')||empty('Todavía no tienes cartas.'):empty('Inicia sesión para consultar tu colección.');
  msg('nexusCardsStatus',(ca.data||[]).length+' cartas en catálogo · '+(pk.data||[]).length+' sobres activos.');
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
  const r=await supabase.from('scouting_profiles').select('id,profile_id,position,platform,availability,level_note,bio,status,updated_at').eq('status','active').order('updated_at',{ascending:false}).limit(100);if(r.error)throw r.error;
  const ids=[...new Set((r.data||[]).map(x=>x.profile_id))],p=ids.length?await supabase.from('public_player_directory').select('*').in('id',ids):{data:[],error:null};if(p.error)throw p.error;const nm=new Map((p.data||[]).map(x=>[x.id,x.gamertag]));
  if(de)de.innerHTML=(r.data||[]).map(x=>card(nm.get(x.profile_id)||'Jugador','<p>'+esc(x.position)+' · '+esc(x.platform)+' · '+esc(x.availability)+'</p><p>'+esc(x.level_note||'')+'</p><p>'+esc(x.bio||'')+'</p><button class="btn small" onclick="nexusModuleRequestScout(\''+x.id+'\')" '+(session?.role==='dt'?'':'disabled title="Solo un DT puede solicitar una prueba"')+'>Solicitar prueba</button>','SCOUTING')).join('')||empty('Todavía no hay jugadores disponibles en scouting.');
  if(signed()){
   const u=await user(),own=await supabase.from('scouting_profiles').select('*').eq('profile_id',u.id).maybeSingle();if(own.error)throw own.error;
   if(own.data){document.getElementById('nexusScoutPosition').value=own.data.position;document.getElementById('nexusScoutPlatform').value=own.data.platform;document.getElementById('nexusScoutAvailability').value=own.data.availability;document.getElementById('nexusScoutLevel').value=own.data.level_note||'';document.getElementById('nexusScoutBio').value=own.data.bio||'';}
   const q=await supabase.from('scouting_requests').select('id,scouting_profile_id,message,status,response,created_at').order('created_at',{ascending:false}).limit(50);if(q.error)throw q.error;
   if(re)re.innerHTML=(q.data||[]).map(x=>{const canRespond=!!own.data&&x.scouting_profile_id===own.data.id&&x.status==='pending';return '<div class="player"><div><b>'+esc(x.status.toUpperCase())+'</b><small>'+esc(x.message)+'</small>'+(x.response?'<small>'+esc(x.response)+'</small>':'')+'</div><span class="pill">'+new Date(x.created_at).toLocaleDateString('es-MX')+'</span>'+(canRespond?'<div class="actions"><button class="btn small primary" onclick="nexusModuleRespondScout(\''+x.id+'\',true)">Aceptar</button><button class="btn small danger" onclick="nexusModuleRespondScout(\''+x.id+'\',false)">Rechazar</button></div>':'')+'</div>';}).join('')||empty('No hay solicitudes relacionadas con tu perfil.');
  }else if(re)re.innerHTML=empty('Inicia sesión para consultar tus solicitudes.');
 }catch(e){if(de)de.innerHTML=empty('No se pudo cargar scouting: '+(e.message||e));}
}
async function saveScout(){
 try{const u=await user(),payload={profile_id:u.id,position:document.getElementById('nexusScoutPosition').value,platform:document.getElementById('nexusScoutPlatform').value,availability:document.getElementById('nexusScoutAvailability').value,level_note:document.getElementById('nexusScoutLevel').value.trim()||null,bio:document.getElementById('nexusScoutBio').value.trim()||null,status:'active',updated_at:new Date().toISOString()};const r=await supabase.from('scouting_profiles').upsert(payload,{onConflict:'profile_id'});if(r.error)throw r.error;msg('nexusScoutOwnStatus','Ficha guardada.');await loadScouting();}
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
 msg('nexusCalendarStatus','Consultando agenda…');
 try{const now=new Date().toISOString();let eventQuery=supabase.from('nexus_theme_events').select('id,event_key,title,theme_key,starts_at,ends_at,timezone,description,status,source_url,priority').order('starts_at',{ascending:true}).limit(100);if(!admin())eventQuery=eventQuery.eq('status','published').gt('ends_at',now);const [c,e]=await Promise.all([supabase.from('competitions').select('id,name,competition_type,status,start_date,competition_scope,platform').order('start_date',{ascending:true}).limit(100),eventQuery]);if(c.error)throw c.error;if(e.error)throw e.error;
 const eventDate=(value,timezone)=>{
  const date=new Date(value);if(Number.isNaN(date.getTime()))return'';
  try{
   const parts=new Intl.DateTimeFormat('en-CA',{timeZone:timezone||'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
   const get=k=>parts.find(x=>x.type===k)?.value||'00';
   return get('year')+'-'+get('month')+'-'+get('day');
  }catch(_){return date.toISOString().slice(0,10);}
 };
 window.NEXUS_EVENT_CALENDAR=(e.data||[]).filter(x=>x.status==='published'&&x.theme_key).map(x=>({
  type:String(x.theme_key).replace(/^npl-theme-/,''),
  start:eventDate(x.starts_at,x.timezone),
  end:eventDate(x.ends_at,x.timezone),
  priority:Number(x.priority)||0
 })).filter(x=>x.type&&x.start&&x.end);
 if(typeof nexusApplySeasonalTheme==='function')nexusApplySeasonalTheme();
 const ce=document.getElementById('nexusCompetitionCalendar'),te=document.getElementById('nexusThemeCalendar');
 if(ce)ce.innerHTML=(c.data||[]).map(x=>card(x.name,'<p>'+esc(x.competition_type)+' · '+esc(x.competition_scope)+' · '+esc(x.platform)+'</p><small class="muted">'+(x.start_date?new Date(x.start_date).toLocaleString('es-MX'):'Fecha por confirmar')+' · '+esc(x.status)+'</small>','COMPETICIÓN')).join('')||empty('No hay competiciones programadas.');
 if(te)te.innerHTML=(e.data||[]).map(x=>{const u=safeUrl(x.source_url);const editor=admin()?'<div class="nexus-module-toolbar"><select id="nexusEventStatus-'+x.id+'"><option value="draft" '+(x.status==='draft'?'selected':'')+'>Borrador</option><option value="scheduled" '+(x.status==='scheduled'?'selected':'')+'>Programado</option><option value="published" '+(x.status==='published'?'selected':'')+'>Publicado</option><option value="cancelled" '+(x.status==='cancelled'?'selected':'')+'>Cancelado</option></select><button class="btn small" data-event-status="'+x.id+'">Guardar estado</button></div>':'';return card(x.title,'<p>'+esc(x.description||'')+'</p><small class="muted">'+new Date(x.starts_at).toLocaleString('es-MX',{timeZone:x.timezone||'America/Mexico_City'})+' — '+new Date(x.ends_at).toLocaleString('es-MX',{timeZone:x.timezone||'America/Mexico_City'})+'</small>'+(admin()?'<small class="muted">'+esc(x.status)+' · prioridad '+x.priority+'</small>':'')+(u?'<p><a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">Más información</a></p>':'')+editor,x.theme_key);}).join('')||empty(admin()?'No hay eventos temáticos registrados.':'No hay eventos temáticos publicados.');
 if(te)te.querySelectorAll('[data-event-status]').forEach(b=>b.addEventListener('click',()=>updateThemeEventStatus(b.dataset.eventStatus)));
 msg('nexusCalendarStatus',(c.data||[]).length+' competiciones · '+(e.data||[]).length+' eventos temáticos.');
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
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup,{once:true});else setup();
// nexus-leagues.js se carga una sola vez desde index.html.
})();

// NEXUS AI — interfaz integrada en la navegación principal.
(function(){
'use strict';
const AI_MODULES=[
 {id:'assistant',name:'AI Assistant',mark:'✦',desc:'Asistente para jugadores, DTs y administración.'},
 {id:'analytics',name:'AI Analytics',mark:'▥',desc:'Interpreta estadísticas y rendimiento cuando se conecten datos oficiales.'},
 {id:'scout',name:'AI Scout',mark:'⌖',desc:'Ayuda a evaluar perfiles y necesidades de plantilla.'},
 {id:'support',name:'AI Support',mark:'◈',desc:'Ayuda sobre perfiles, equipos, ligas y torneos.'}
];
const escAI=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function installNexusAI(){
 const nav=document.getElementById('nav'),main=document.querySelector('#appShell main');
 if(!nav||!main||document.getElementById('nexusAINav'))return;
 const group=document.createElement('div');group.id='nexusAINav';group.className='nav-group';group.dataset.group='ai';
 group.innerHTML='<span class="nav-group-label">INTELIGENCIA ARTIFICIAL</span><button type="button" data-view="nexusAI"><span class="nexus-ai-nav-mark">✦</span>NEXUS AI</button>';
 nav.appendChild(group);
 const section=document.createElement('section');section.id='nexusAI';section.className='view';
 section.innerHTML=`
 <div class="nexus-ai-hero">
  <div class="nexus-ai-brandmark" aria-label="Logotipo NEXUS AI"><span>✦</span><small>AI</small></div>
  <div><div class="eyebrow">INTELIGENCIA DE NEXUS PRO LEAGUE</div><h1>NEXUS AI</h1><p class="sub">Asistencia inteligente para jugadores, directores técnicos y administración.</p></div>
  <span class="nexus-ai-readonly">MODO SOLO LECTURA</span>
 </div>
 <div class="nexus-ai-modules" role="group" aria-label="Módulos de NEXUS AI">
  ${AI_MODULES.map(m=>'<button type="button" class="nexus-ai-module" data-ai-module="'+m.id+'" aria-pressed="'+(m.id==='assistant'?'true':'false')+'"><span class="nexus-ai-module-mark">'+m.mark+'</span><span><b>'+m.name+'</b><small>'+m.desc+'</small></span></button>').join('')}
 </div>
 <div class="nexus-ai-workspace">
  <div class="nexus-ai-chat-head"><div><b id="nexusAIActiveTitle">NEXUS AI Assistant</b><small id="nexusAIActiveHint">Pregunta sobre el funcionamiento de NEXUS.</small></div><span class="nexus-ai-status"><i></i> Asistente</span></div>
  <div id="nexusAITranscript" class="nexus-ai-transcript" aria-live="polite"><div class="nexus-ai-welcome"><span class="nexus-ai-welcome-mark">✦</span><div><b>Bienvenido a NEXUS AI</b><p>Estoy aquí para ayudarte con la plataforma. Selecciona un módulo y escribe tu pregunta.</p></div></div></div>
  <form id="nexusAIForm" class="nexus-ai-form"><textarea id="nexusAIMessage" rows="2" maxlength="4000" placeholder="Escribe tu pregunta para NEXUS AI…" required></textarea><button id="nexusAISend" class="btn primary" type="submit">Enviar <span>➤</span></button></form>
  <p class="nexus-ai-footnote">La IA no registra ni modifica resultados, clasificaciones, fichas, premios, sanciones o inscripciones. Analytics y Scout aún no consultan datos en vivo.</p>
 </div>`;
 main.appendChild(section);
 if(typeof NEXUS_PUBLIC_VIEWS!=='undefined'&&!NEXUS_PUBLIC_VIEWS.includes('nexusAI'))NEXUS_PUBLIC_VIEWS.push('nexusAI');
 const style=document.createElement('style');style.id='nexus-ai-ui-styles';style.textContent=`
 #nexusAINav .nexus-ai-nav-mark{display:inline-grid;place-items:center;width:19px;height:19px;border-radius:6px;background:linear-gradient(135deg,#e9c66f,#69d7e5);color:#071321;font-weight:1000}
 #nexusAI .nexus-ai-hero{display:flex;align-items:center;gap:16px;flex-wrap:wrap;padding:22px;margin-bottom:18px;border:1px solid rgba(104,178,220,.3);border-radius:18px;background:radial-gradient(circle at 12% 50%,rgba(46,169,210,.16),transparent 42%),linear-gradient(120deg,#101f35,#0a1424)}
 #nexusAI .nexus-ai-brandmark{width:64px;height:64px;flex:0 0 64px;display:grid;place-items:center;position:relative;border:1px solid #6acbdb;border-radius:18px;background:linear-gradient(145deg,#173a55,#0b1c31);box-shadow:0 0 25px #3bbad833;color:#8ce7ed}
 #nexusAI .nexus-ai-brandmark span{font-size:34px;line-height:1}#nexusAI .nexus-ai-brandmark small{position:absolute;right:5px;bottom:3px;font-size:9px;font-weight:1000;letter-spacing:1px;color:#f1cc76}
 #nexusAI .nexus-ai-hero h1{margin:0;font-size:clamp(25px,4vw,36px);letter-spacing:.08em;color:#eaf6ff}
 #nexusAI .nexus-ai-hero .sub{margin:4px 0 0;max-width:620px}
 #nexusAI .nexus-ai-readonly{margin-left:auto;padding:7px 10px;border:1px solid #4c8d91;border-radius:20px;color:#8ce7d2;font-size:10px;font-weight:900;letter-spacing:1px}
 #nexusAI .nexus-ai-modules{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:0 0 16px}
 #nexusAI .nexus-ai-module{display:flex;align-items:center;gap:11px;text-align:left;min-width:0;padding:13px;border:1px solid #2a4260;border-radius:13px;background:linear-gradient(145deg,#14243a,#0b1525);color:#eaf2ff;cursor:pointer}
 #nexusAI .nexus-ai-module[aria-pressed=true]{border-color:#67c9d2;background:linear-gradient(145deg,#17394a,#10243a);box-shadow:inset 0 0 0 1px #67c9d233}
 #nexusAI .nexus-ai-module-mark{display:grid;place-items:center;flex:0 0 38px;width:38px;height:38px;border-radius:11px;background:#203d56;color:#8ee1e5;font-size:21px;font-weight:900}
 #nexusAI .nexus-ai-module:nth-child(2) .nexus-ai-module-mark{color:#f2ca76}#nexusAI .nexus-ai-module:nth-child(3) .nexus-ai-module-mark{color:#a9a0ff}#nexusAI .nexus-ai-module:nth-child(4) .nexus-ai-module-mark{color:#75d9a9}
 #nexusAI .nexus-ai-module b,#nexusAI .nexus-ai-module small{display:block}#nexusAI .nexus-ai-module b{font-size:12px}#nexusAI .nexus-ai-module small{margin-top:4px;color:#9eafc5;font-size:10px;line-height:1.4}
 #nexusAI .nexus-ai-workspace{overflow:hidden;border:1px solid #2a4563;border-radius:16px;background:#0c1727}
 #nexusAI .nexus-ai-chat-head{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:15px 18px;border-bottom:1px solid #263b55;background:#111f32}
 #nexusAI .nexus-ai-chat-head b,#nexusAI .nexus-ai-chat-head small{display:block}#nexusAI .nexus-ai-chat-head small{margin-top:4px;color:#91a4bd;font-size:11px}
 #nexusAI .nexus-ai-status{display:flex;align-items:center;gap:7px;color:#91c9bc;font-size:11px}.nexus-ai-status i{width:7px;height:7px;border-radius:50%;background:#65d8a6;box-shadow:0 0 10px #65d8a6}
 #nexusAI .nexus-ai-transcript{display:flex;flex-direction:column;gap:12px;min-height:245px;max-height:520px;overflow:auto;padding:18px}
 #nexusAI .nexus-ai-welcome{display:flex;gap:12px;align-items:flex-start;max-width:720px;padding:15px;border:1px solid #263d59;border-radius:12px;background:#122137}
 #nexusAI .nexus-ai-welcome-mark{display:grid;place-items:center;flex:0 0 34px;width:34px;height:34px;border-radius:10px;background:#23465b;color:#8de3e5;font-size:22px}
 #nexusAI .nexus-ai-welcome p{margin:5px 0 0;color:#a9bad0;font-size:13px;line-height:1.55}
 #nexusAI .nexus-ai-message{max-width:min(88%,760px);padding:12px 14px;border-radius:13px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;line-height:1.6}
 #nexusAI .nexus-ai-message.user{align-self:flex-end;background:#173b55;border:1px solid #316783;color:#f1f8ff}
 #nexusAI .nexus-ai-message.assistant{align-self:flex-start;background:#142237;border:1px solid #2a405d;color:#e7f0ff}
 #nexusAI .nexus-ai-message.error{border-color:#a34e60;color:#ffc0c8}
 #nexusAI .nexus-ai-form{display:flex;gap:10px;align-items:flex-end;padding:14px 16px;border-top:1px solid #263b55;background:#101e30}
 #nexusAI .nexus-ai-form textarea{flex:1;min-width:0;resize:vertical;min-height:48px;max-height:150px;padding:12px;border:1px solid #344d69;border-radius:11px;background:#091525;color:#f2f6ff;font:inherit}
 #nexusAI .nexus-ai-form button{min-height:46px;white-space:nowrap}#nexusAI .nexus-ai-form button:disabled{opacity:.55;cursor:wait}
 #nexusAI .nexus-ai-footnote{margin:0;padding:0 16px 15px;color:#8498b2;font-size:10px;line-height:1.5;background:#101e30}
 @media(max-width:850px){#nexusAI .nexus-ai-modules{grid-template-columns:repeat(2,minmax(0,1fr))}}
 @media(max-width:520px){#nexusAI .nexus-ai-hero{padding:16px;gap:11px}#nexusAI .nexus-ai-brandmark{width:52px;height:52px;flex-basis:52px}#nexusAI .nexus-ai-readonly{margin-left:0}#nexusAI .nexus-ai-modules{grid-template-columns:1fr 1fr;gap:7px}#nexusAI .nexus-ai-module{padding:10px;gap:8px}#nexusAI .nexus-ai-module-mark{width:31px;height:31px;flex-basis:31px;font-size:17px}#nexusAI .nexus-ai-module b{font-size:11px}#nexusAI .nexus-ai-module small{font-size:9px}#nexusAI .nexus-ai-form{align-items:stretch;flex-direction:column}#nexusAI .nexus-ai-form button{align-self:flex-end}}
 `;document.head.appendChild(style);
 let selected='assistant',busy=false;
 const transcript=document.getElementById('nexusAITranscript'),form=document.getElementById('nexusAIForm'),input=document.getElementById('nexusAIMessage'),send=document.getElementById('nexusAISend');
 const addMessage=(role,text,isError=false)=>{const el=document.createElement('div');el.className='nexus-ai-message '+role+(isError?' error':'');el.textContent=text;transcript.appendChild(el);transcript.scrollTop=transcript.scrollHeight;return el;};
 const choose=m=>{selected=m;const info=AI_MODULES.find(x=>x.id===m);document.querySelectorAll('#nexusAI [data-ai-module]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.aiModule===m)));document.getElementById('nexusAIActiveTitle').textContent='NEXUS AI '+info.name;document.getElementById('nexusAIActiveHint').textContent=info.desc;};
 group.querySelector('button').addEventListener('click',()=>{if(typeof show==='function')show('nexusAI');});
 document.querySelectorAll('#nexusAI [data-ai-module]').forEach(b=>b.addEventListener('click',()=>choose(b.dataset.aiModule)));
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;
  const message=input.value.trim();if(!message)return;
  const auth=await window.nexusSupabase.auth.getSession();
  const accessToken=auth.data?.session?.access_token;
  if(auth.error||!accessToken){addMessage('assistant','Inicia sesión en NEXUS PRO LEAGUE para utilizar NEXUS AI.',true);return;}
  busy=true;send.disabled=true;send.textContent='Procesando…';addMessage('user',message);input.value='';
  const pending=addMessage('assistant','NEXUS AI está preparando tu respuesta…');
  try{
   const result=await window.nexusSupabase.functions.invoke('nexus-ai',{body:{module:selected,message}});
   if(result.error)throw result.error;
   const answer=result.data?.answer;
   if(!answer)throw new Error(result.data?.error||'NEXUS AI no devolvió una respuesta.');
   pending.textContent=answer;
  }catch(err){
   pending.classList.add('error');
   pending.textContent='No se pudo conectar con NEXUS AI. '+(err?.message||'La función todavía puede estar pendiente de despliegue en el entorno de pruebas.');
  }finally{busy=false;send.disabled=false;send.innerHTML='Enviar <span>➤</span>';transcript.scrollTop=transcript.scrollHeight;}
 });
 if(typeof applyPermissions==='function')applyPermissions();
 const navButton=group.querySelector('button');if(!['admin','dt','player'].includes(session?.role))navButton.style.display='none';
 const oldPermissions=applyPermissions;
 applyPermissions=function(){oldPermissions();navButton.style.display=['admin','dt','player'].includes(session?.role)?'':'none';};
 const oldLogout=logout;logout=async function(){await oldLogout();navButton.style.display='none';};
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',installNexusAI,{once:true});else installNexusAI();
})();
