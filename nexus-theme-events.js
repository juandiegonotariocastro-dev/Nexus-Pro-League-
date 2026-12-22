/* NEXUS theme-event calendar: event themes override the automatic seasonal base theme. */
(function(){
  const $=id=>document.getElementById(id);
  const themeClass=s=>/^npl-theme-[a-z0-9-]{2,60}$/.test(String(s||''))?s:'';
  const escTheme=s=>typeof esc==='function'?esc(String(s??'')):String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let timer=null,busy=false,events=[];
  function baseTheme(){const key=document.documentElement.dataset.nplSeasonalTheme;return themeClass('npl-theme-'+(key||'road-to-glory'));}
  function applyTheme(event){
    const selected=event?themeClass(event.theme_key):baseTheme();
    if(!selected)return;
    [...document.body.classList].filter(c=>c.startsWith('npl-theme-')).forEach(c=>document.body.classList.remove(c));
    document.body.classList.add(selected);
    document.documentElement.dataset.nplActiveTheme=selected.replace('npl-theme-','');
    document.documentElement.dataset.nplThemeSource=event?'event':'seasonal';
    const label=$('nexusThemeActiveLabel');if(label)label.textContent=event?event.title:'Tema de temporada automático';
    window.dispatchEvent(new CustomEvent('nexus:themechange',{detail:{theme:selected,event:event||null}}));
  }
  async function refresh(){
    if(busy||typeof supabase==='undefined'||!supabase?.from)return;busy=true;
    try{
      const now=new Date().toISOString();
      const {data,error}=await supabase.from('nexus_theme_events').select('id,event_key,title,theme_key,starts_at,ends_at,priority,timezone,source_url,description,status').eq('status','published').lte('starts_at',now).gt('ends_at',now).order('priority',{ascending:false}).order('starts_at',{ascending:false}).limit(1);
      if(error)throw error;
      applyTheme(data?.[0]||null);
    }catch(e){console.warn('NEXUS theme calendar:',e);applyTheme(null);}
    finally{busy=false;}
  }
  function render(){
    const list=$('nexusThemeEventsPublicList');if(list){
      const now=Date.now(),upcoming=events.filter(e=>new Date(e.ends_at).getTime()>now);
      list.innerHTML=upcoming.map(e=>'<article class="card"><div class="eyebrow">'+(e.status==='published'?'PUBLICADO':'BORRADOR')+' · '+escTheme(e.theme_key)+'</div><h3>'+escTheme(e.title)+'</h3><p>'+escTheme(e.description||'')+'</p><small class="muted">'+new Date(e.starts_at).toLocaleString('es-MX',{timeZone:e.timezone||'America/Mexico_City'})+' — '+new Date(e.ends_at).toLocaleString('es-MX',{timeZone:e.timezone||'America/Mexico_City'})+'</small>'+(e.source_url?'<p><a href="'+escTheme(e.source_url)+'" target="_blank" rel="noopener noreferrer">Fuente oficial</a></p>':'')+(session?.role==='admin'?'<button class="btn small" data-theme-cancel="'+escTheme(e.id)+'">Cancelar evento</button>':'')+'</article>').join('')||'<div class="empty">No hay eventos temáticos programados.</div>';
      list.querySelectorAll('[data-theme-cancel]').forEach(btn=>btn.addEventListener('click',()=>cancelEvent(btn.dataset.themeCancel)));
    }
    const panel=$('nexusThemeAdminPanel');if(panel)panel.style.display=session?.role==='admin'?'':'none';
    const label=$('nexusThemeActiveLabel');if(label&&!label.textContent)label.textContent='Tema de temporada automático';
  }
  async function loadEvents(){
    const {data,error}=await supabase.from('nexus_theme_events').select('id,event_key,title,theme_key,starts_at,ends_at,priority,timezone,source_url,description,status').order('starts_at',{ascending:false}).limit(100);
    if(error){const el=$('nexusThemeEventsPublicList');if(el)el.innerHTML='<div class="empty">No se pudo cargar el calendario temático.</div>';return;}
    events=data||[];render();
  }
  async function createEvent(){
    if(session?.role!=='admin')return;
    const title=$('nexusThemeTitle').value.trim(),key=$('nexusThemeEventKey').value.trim(),theme=themeClass($('nexusThemeKey').value.trim()),start=$('nexusThemeStart').value,end=$('nexusThemeEnd').value,priority=Number($('nexusThemePriority').value),url=$('nexusThemeSource').value.trim(),description=$('nexusThemeDescription').value.trim();
    if(title.length<3||key.length<3||!theme||!start||!end||new Date(end)<=new Date(start))return alert('Completa el evento, el tema y un rango de fechas válido.');
    if(url&&!/^https:\/\//i.test(url))return alert('La fuente debe ser una URL HTTPS.');
    const auth=await window.supabase.auth.getUser();
    const {error}=await window.supabase.from('nexus_theme_events').insert({title,event_key:key,theme_key:theme,starts_at:new Date(start).toISOString(),ends_at:new Date(end).toISOString(),priority:Number.isInteger(priority)?priority:100,timezone:'America/Mexico_City',source_url:url||null,description:description||null,status:'published',created_by:auth.data?.user?.id});
    if(error)return alert(error.message);
    ['nexusThemeTitle','nexusThemeEventKey','nexusThemeStart','nexusThemeEnd','nexusThemeSource','nexusThemeDescription'].forEach(id=>$(id).value='');
    await loadEvents();await refresh();alert('Evento temático programado. NEXUS aplicará su tema automáticamente durante esas fechas.');
  }
  async function cancelEvent(id){
    if(session?.role!=='admin')return;
    if(!confirm('¿Cancelar este evento temático? NEXUS volverá al tema de temporada o al siguiente evento activo.'))return;
    const {error}=await window.supabase.from('nexus_theme_events').update({status:'cancelled',updated_at:new Date().toISOString()}).eq('id',id);
    if(error)return alert(error.message);await loadEvents();await refresh();
  }
  function bind(){
    const requested=new URLSearchParams(window.location.search).get('view');
    if(requested&&['inicio','draft','liga','relampagos','jugadores','equipos','mercado','perfilJugador','membresias','scouting','noticias','transmisiones','prensa','galeria','tematicas'].includes(requested))setTimeout(()=>window.show?.(requested),250);
    window.nexusThemeCancel=cancelEvent;window.nexusThemeRefresh=refresh;window.nexusThemeCreateEvent=createEvent;
    const active=$('nexusThemeActiveLabel');if(active)active.textContent='Tema de temporada automático';
    refresh();loadEvents();
    document.addEventListener('visibilitychange',()=>{if(!document.hidden){refresh();loadEvents();}});
    if(timer)clearInterval(timer);timer=setInterval(refresh,5*60*1000);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})();