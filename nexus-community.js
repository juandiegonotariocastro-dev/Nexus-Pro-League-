/* NEXUS Community Hub: scouting, newsroom, live broadcasts and press room. */
(function(){
  const viewIds=['scouting','noticias','transmisiones','prensa'];
  const $=id=>document.getElementById(id);
  const state={profiles:[],requests:[],media:[],announcements:[],competitions:[],directory:[],teams:[],userId:null,ownProfile:null,loaded:false,busy:false};
  const eh=value=>typeof esc==='function'?esc(String(value??'')):String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dateLabel=value=>{if(!value)return'Fecha por confirmar';const d=new Date(value);return Number.isNaN(d.getTime())?'Fecha por confirmar':d.toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short'});};
  const competitionName=id=>id?(state.competitions.find(x=>x.id===id)?.name||'Competición NEXUS'):'NEXUS PRO LEAGUE';
  const providerLabel=value=>({youtube:'YouTube',twitch:'Twitch',kick:'Kick',website:'Sitio web',other:'Otro'}[value]||value||'NEXUS');
  const safeUrl=value=>{try{const u=new URL(value);return u.protocol==='https:'?u.href:'';}catch(_){return'';}};
  function card(title,meta,body,action){return '<article class="card npl-community-card"><div class="eyebrow">'+eh(meta||'NEXUS PRO LEAGUE')+'</div><h3>'+eh(title)+'</h3>'+body+(action||'')+'</article>';}
  function renderScouting(){
    const list=$('nexusScoutingList');if(!list)return;
    const byId=new Map(state.directory.map(p=>[p.id,p]));
    const posFilter=$('nexusScoutPositionFilter')?.value||'',platformFilter=$('nexusScoutPlatformFilter')?.value||'',query=($('nexusScoutSearch')?.value||'').toLowerCase();
    list.innerHTML=state.profiles.filter(p=>{const player=byId.get(p.profile_id)||{};return (!posFilter||p.position===posFilter)&&(!platformFilter||p.platform===platformFilter)&&(!query||String(player.gamertag||'').toLowerCase().includes(query)||String(player.team_name||'').toLowerCase().includes(query));}).map(p=>{
      const player=byId.get(p.profile_id)||{};
      const team=player.team_name?'<span class="pill">'+eh(player.team_name)+'</span>':'';
      const action=session?.role==='dt'&&session.team?'<button class="btn primary small" onclick="nexusCommunityRequestTryout(\''+p.id+'\')">Solicitar prueba</button>':'';
      const availability={trial_only:'Solo pruebas',weekends:'Fines de semana',evenings:'Por las noches',available:'Disponible'}[p.availability]||'Disponible';
      const avatar=safeUrl(player.avatar_url);const photo=avatar?'<img class="npl-scout-avatar" src="'+eh(avatar)+'" alt="Avatar de '+eh(player.gamertag||'jugador')+'" loading="lazy">':'';
      return card(player.gamertag||'Jugador NEXUS',p.position+' · '+String(p.platform||'').toUpperCase()+' · '+availability,'<div class="npl-scout-player">'+photo+'<p>'+eh(p.bio||'Jugador disponible para ser observado por clubes NEXUS.')+'</p></div><p class="muted">'+eh(p.level_note||'Nivel por confirmar')+' '+team+'</p>',action);
    }).join('')||'<div class="empty">Todavía no hay perfiles de scouting activos. Los jugadores pueden publicar su ficha desde su cuenta.</div>';
    const form=$('nexusScoutingForm');if(form)form.style.display=state.userId&&['player','dt'].includes(session?.role)?'':'none';
    if(state.ownProfile){
      $('nexusScoutPosition').value=state.ownProfile.position||'MC';$('nexusScoutPlatform').value=state.ownProfile.platform||'crossplay';$('nexusScoutAvailability').value=state.ownProfile.availability||'available';$('nexusScoutLevel').value=state.ownProfile.level_note||'';$('nexusScoutBio').value=state.ownProfile.bio||'';
      $('nexusScoutStatus').textContent='Tu ficha está publicada. Puedes actualizarla o pausarla cuando quieras.';
    }else if($('nexusScoutStatus'))$('nexusScoutStatus').textContent='Completa tu ficha para aparecer en el directorio de scouting.';
    const requests=$('nexusScoutRequests');if(requests){
      const own=state.requests.filter(r=>r.scouting_profile_id===state.ownProfile?.id);
      const outgoing=session?.role==='dt'?state.requests.filter(r=>r.team_id===session.team):[];
      requests.innerHTML=(own.map(r=>'<div class="player"><div><b>'+eh(state.teams.find(t=>t.id===r.team_id)?.name||'Equipo NEXUS')+'</b><small>'+eh(r.message)+' · '+dateLabel(r.created_at)+'</small></div><div><span class="pill">'+eh(r.status)+'</span>'+(r.status==='pending'?' <button class="btn small primary" onclick="nexusCommunityRespond(\''+r.id+'\',\'accepted\')">Aceptar</button> <button class="btn small danger" onclick="nexusCommunityRespond(\''+r.id+'\',\'rejected\')">Rechazar</button>' :'')+'</div></div>').join('')+(outgoing.length?'<h3>Solicitudes enviadas por tu equipo</h3>'+outgoing.map(r=>'<div class="player"><div><b>'+eh(r.message)+'</b><small>'+dateLabel(r.created_at)+'</small></div><span class="pill">'+eh(r.status)+'</span></div>').join(''):'') )||'<p class="muted">No tienes solicitudes de prueba pendientes.</p>';
    }
  }
  function renderAnnouncements(){
    const list=$('nexusNewsList');if(!list)return;
    const announcements=state.announcements.map(a=>({title:a.title,body:a.body,date:a.created_at,meta:'COMUNICADO · '+competitionName(a.competition_id),url:''}));
    const articles=state.media.filter(x=>x.media_type==='article'||x.media_type==='highlight').map(x=>({title:x.title,body:x.description,date:x.created_at,meta:(x.media_type==='highlight'?'DESTACADO · ':'NOTICIA · ')+competitionName(x.competition_id),url:x.url,provider:x.provider}));
    const items=announcements.concat(articles).sort((a,b)=>new Date(b.date)-new Date(a.date));
    list.innerHTML=items.map(x=>card(x.title,x.meta,'<p>'+eh(x.body||'')+'</p><small class="muted">'+dateLabel(x.date)+'</small>',x.url?'<p><a class="btn small" href="'+eh(safeUrl(x.url))+'" target="_blank" rel="noopener noreferrer">Leer noticia · '+eh(providerLabel(x.provider))+'</a></p>':'')).join('')||'<div class="empty">Aún no hay noticias ni comunicados publicados.</div>';
  }
  function embedUrl(provider,value){
    const raw=safeUrl(value);if(!raw)return'';
    try{
      const u=new URL(raw);
      if(provider==='youtube'){
        let id=u.searchParams.get('v')||'';
        if(u.hostname==='youtu.be')id=u.pathname.split('/').filter(Boolean)[0]||'';
        if(!id&&['/live/','/embed/','/shorts/'].some(p=>u.pathname.includes(p)))id=u.pathname.split('/').filter(Boolean).pop()||'';
        return /^[A-Za-z0-9_-]{6,20}$/.test(id)?'https://www.youtube-nocookie.com/embed/'+id:'';
      }
      if(provider==='twitch'){
        const channel=u.pathname.split('/').filter(Boolean)[0]||'';
        if(!/^[A-Za-z0-9_]{3,30}$/.test(channel)||channel==='videos'||channel==='directory')return'';
        return 'https://player.twitch.tv/?channel='+encodeURIComponent(channel)+'&parent='+encodeURIComponent(location.hostname)+'&muted=true';
      }
      if(provider==='kick'){
        const channel=u.pathname.split('/').filter(Boolean)[0]||'';
        return /^[A-Za-z0-9_-]{2,40}$/.test(channel)?'https://player.kick.com/'+encodeURIComponent(channel):'';
      }
    }catch(_){}
    return'';
  }
  function renderMedia(type,target,empty){
    const list=$(target);if(!list)return;
    list.innerHTML=state.media.filter(x=>x.media_type===type).map(x=>{
      const url=safeUrl(x.url),embed=type==='live_stream'||type==='press_release'||type==='highlight'?embedUrl(x.provider,x.url):'',scheduled=x.scheduled_at?'<p class="muted">Programado: '+dateLabel(x.scheduled_at)+'</p>':'';
      const player=embed?'<div class="npl-media-embed"><iframe src="'+eh(embed)+'" title="'+eh(x.title)+'" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>':'';
      const link=url?'<a class="btn primary small" href="'+eh(url)+'" target="_blank" rel="noopener noreferrer">'+(type==='live_stream'?'Ver transmisión':'Abrir contenido')+' · '+eh(providerLabel(x.provider))+'</a>':'';
      return card(x.title,competitionName(x.competition_id)+' · '+providerLabel(x.provider),'<p>'+eh(x.description||'')+'</p>'+player+'<small class="muted">'+dateLabel(x.created_at)+'</small>'+scheduled,link);
    }).join('')||'<div class="empty">'+empty+'</div>';
  }
  function renderPublisher(){
    const panel=$('nexusMediaPublisher');if(!panel)return;
    panel.style.display=session?.role==='admin'?'':'none';
    const select=$('nexusMediaCompetition');if(select&&state.competitions.length){
      const current=select.value;select.innerHTML='<option value="">NEXUS PRO LEAGUE · Publicación general</option>'+state.competitions.map(c=>'<option value="'+eh(c.id)+'">'+eh(c.name)+'</option>').join('');
      if(state.competitions.some(c=>c.id===current))select.value=current;
    }
  }
  function render(){renderScouting();renderAnnouncements();renderMedia('live_stream','nexusLiveList','Todavía no hay transmisiones programadas.');renderMedia('press_release','nexusPressList','Todavía no hay ruedas de prensa ni comunicados audiovisuales publicados.');renderPublisher();}
  async function load(){
    if(state.busy)return;state.busy=true;
    try{
      const auth=await supabase.auth.getUser();state.userId=auth.data?.user?.id||null;
      const results=await Promise.all([
        supabase.from('scouting_profiles').select('id,profile_id,position,platform,availability,level_note,bio,status,updated_at,created_at').eq('status','active').order('updated_at',{ascending:false}),
        supabase.from('competition_media').select('id,competition_id,media_type,provider,title,description,url,scheduled_at,published,created_at').eq('published',true).order('created_at',{ascending:false}).limit(100),
        supabase.from('competition_announcements').select('id,competition_id,title,body,announcement_type,pinned,created_at').eq('published',true).order('pinned',{ascending:false}).order('created_at',{ascending:false}).limit(100),
        supabase.from('competitions').select('id,name').order('created_at',{ascending:false}).limit(100),
        supabase.from('teams').select('id,name').order('name',{ascending:true})
      ]);
      for(const r of results)if(r.error)throw r.error;
      state.profiles=results[0].data||[];state.media=results[1].data||[];state.announcements=results[2].data||[];state.competitions=results[3].data||[];state.teams=results[4].data||[];
      const ids=[...new Set(state.profiles.map(x=>x.profile_id))];
      if(ids.length){const directory=await supabase.from('public_player_directory').select('id,gamertag,primary_position,team_name,team_id,avatar_url').in('id',ids);if(!directory.error)state.directory=directory.data||[];}else state.directory=[];
      state.ownProfile=state.profiles.find(x=>x.profile_id===state.userId)||null;
      if(state.userId){const req=await supabase.from('scouting_requests').select('id,scouting_profile_id,team_id,requested_by,message,status,created_at,updated_at').order('created_at',{ascending:false}).limit(100);state.requests=req.error?[]:(req.data||[]);}else state.requests=[];
      state.loaded=true;render();
      const status=$('nexusCommunityStatus');if(status)status.textContent='Contenido actualizado · '+new Date().toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'});
    }catch(e){console.warn('NEXUS community hub:',e);const status=$('nexusCommunityStatus');if(status)status.textContent='No se pudo actualizar el contenido. Intenta nuevamente.';}
    finally{state.busy=false;}
  }
  async function saveProfile(){
    if(!state.userId||!['player','dt'].includes(session?.role))return alert('Inicia sesión con tu cuenta de jugador para publicar tu ficha.');
    const payload={profile_id:state.userId,position:$('nexusScoutPosition').value,platform:$('nexusScoutPlatform').value,availability:$('nexusScoutAvailability').value,level_note:$('nexusScoutLevel').value.trim()||null,bio:$('nexusScoutBio').value.trim()||null,status:'active',updated_at:new Date().toISOString()};
    if(payload.bio&&payload.bio.length>1000)return alert('La descripción no puede superar 1,000 caracteres.');
    const result=await supabase.from('scouting_profiles').upsert(payload,{onConflict:'profile_id'});
    if(result.error)return alert('No se pudo guardar tu ficha: '+result.error.message);
    await load();alert('Tu ficha de scouting está actualizada.');
  }
  async function pauseProfile(){
    if(!state.userId||!state.ownProfile)return;
    if(!confirm('¿Quieres pausar tu ficha? Dejará de aparecer en el directorio de scouting.'))return;
    const result=await supabase.from('scouting_profiles').update({status:'paused',updated_at:new Date().toISOString()}).eq('profile_id',state.userId);
    if(result.error)return alert('No se pudo pausar tu ficha: '+result.error.message);
    await load();alert('Tu ficha quedó pausada. Puedes volver a publicarla guardándola de nuevo.');
  }
  async function requestTryout(profileId){
    if(session?.role!=='dt'||!session.team||!state.userId)return alert('Solo un DT con equipo puede solicitar una prueba.');
    const message=prompt('Escribe un mensaje breve para invitar al jugador a una prueba:');
    if(!message||message.trim().length<5)return;if(message.trim().length>2000)return alert('El mensaje no puede superar 2,000 caracteres.');
    const result=await supabase.from('scouting_requests').insert({scouting_profile_id:profileId,team_id:session.team,requested_by:state.userId,message:message.trim(),status:'pending'});
    if(result.error)return alert('No se pudo enviar la solicitud: '+result.error.message);
    await load();alert('Solicitud de prueba enviada.');
  }
  async function respond(id,status){
    if(!['accepted','rejected'].includes(status))return;
    const result=await supabase.from('scouting_requests').update({status,updated_at:new Date().toISOString()}).eq('id',id);
    if(result.error)return alert('No se pudo actualizar la solicitud: '+result.error.message);
    await load();
  }
  async function publishMedia(){
    if(session?.role!=='admin')return alert('Solo administración puede publicar contenido.');
    const auth=await supabase.auth.getUser(),userId=auth.data?.user?.id;
    const competitionId=$('nexusMediaCompetition').value,type=$('nexusMediaType').value,provider=$('nexusMediaProvider').value,title=$('nexusMediaTitle').value.trim(),url=safeUrl($('nexusMediaUrl').value.trim()),description=$('nexusMediaDescription').value.trim(),scheduled=$('nexusMediaSchedule').value;
    if(!userId||title.length<3||!url)return alert('Escribe un título y proporciona una URL HTTPS válida.');
    const result=await supabase.from('competition_media').insert({competition_id:competitionId||null,created_by:userId,media_type:type,provider,title,description:description||null,url,scheduled_at:scheduled?new Date(scheduled).toISOString():null,published:true});
    if(result.error)return alert('No se pudo publicar: '+result.error.message);
    ['nexusMediaTitle','nexusMediaUrl','nexusMediaDescription','nexusMediaSchedule'].forEach(id=>$(id).value='');
    await load();alert('Contenido publicado en NEXUS.');
  }
  function openView(id){
    document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===id));
    document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===id));
    document.querySelectorAll('#nav button[data-view]').forEach(b=>{if(viewIds.includes(b.dataset.view))b.style.display='';});
    render();load();
  }
  const originalShow=window.show;
  window.show=function(id){if(viewIds.includes(id)){openView(id);return;}if(typeof originalShow==='function')return originalShow(id);};
  const originalRender=window.renderAll;
  if(typeof originalRender==='function')window.renderAll=function(){originalRender();render();};
  const originalPermissions=window.applyPermissions;
  if(typeof originalPermissions==='function')window.applyPermissions=function(){originalPermissions();document.querySelectorAll('#nav button[data-view]').forEach(b=>{if(viewIds.includes(b.dataset.view))b.style.display='';});if(typeof nexusRefreshNavGroups==='function')nexusRefreshNavGroups();};
  $('nexusScoutPositionFilter')?.addEventListener('change',renderScouting);$('nexusScoutPlatformFilter')?.addEventListener('change',renderScouting);$('nexusScoutSearch')?.addEventListener('input',renderScouting);
  window.nexusCommunitySaveProfile=saveProfile;window.nexusCommunityPauseProfile=pauseProfile;window.nexusCommunityRequestTryout=requestTryout;window.nexusCommunityRespond=respond;window.nexusCommunityPublishMedia=publishMedia;window.nexusCommunityLoad=load;
  document.querySelectorAll('#nav button[data-view]').forEach(b=>{if(viewIds.includes(b.dataset.view)){const use=b.querySelector('use');if(use)use.setAttribute('href','#npl-icon-'+({scouting:'players',noticias:'league',transmisiones:'cup',prensa:'league'}[b.dataset.view]));}});
  load();
})();