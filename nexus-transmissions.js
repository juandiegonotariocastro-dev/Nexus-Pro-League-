/* NEXUS Live — registro de transmisiones por equipo y partido. */
(function(){
'use strict';
const supabase=window.nexusSupabase;
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl=v=>{try{const u=new URL(String(v||''));return u.protocol==='https:'?u.href:'';}catch(_){return'';}};
const dateLabel=v=>{if(!v)return'Fecha por confirmar';const d=new Date(v);return Number.isNaN(d.getTime())?'Fecha por confirmar':d.toLocaleString('es-MX',{dateStyle:'medium',timeStyle:'short'});};
const state={matches:[],teams:[],competitions:[],transmissions:[]};
const current=()=>typeof session!=='undefined'?session:null;
function ensure(){
 const view=$('transmisiones'),list=$('nexusLiveList');
 if(!view||!list||$('nexusMatchTransmissionSection'))return;
 const section=document.createElement('section');
 section.id='nexusMatchTransmissionSection';section.className='card';section.style.marginTop='18px';
 section.innerHTML='<h2>Transmisiones por partido</h2><p class="muted">Cada equipo puede registrar su propio enlace de Twitch o YouTube. Se mostrarán las transmisiones de ambos rivales en el partido correspondiente.</p><div id="nexusTransmissionSubmit"></div><div id="nexusMatchTransmissionList" class="grid"></div>';
 list.parentElement.insertBefore(section,list);
}
function teamName(id){return state.teams.find(t=>t.id===id)?.name||'Equipo';}
function render(){
 ensure();
 const form=$('nexusTransmissionSubmit'),s=current(),teamId=s?.team||null,canSubmit=['dt','admin'].includes(s?.role)&&!!teamId;
 if(form)form.innerHTML=canSubmit?
 '<div class="formgrid"><div class="wide"><label for="nexusTransmissionMatch">Partido de mi equipo</label><select id="nexusTransmissionMatch"><option value="">Selecciona un partido</option>'+state.matches.filter(m=>m.home_team_id===teamId||m.away_team_id===teamId).map(m=>'<option value="'+esc(m.id)+'">'+esc(teamName(m.home_team_id))+' vs '+esc(teamName(m.away_team_id))+' · '+dateLabel(m.match_date)+'</option>').join('')+'</select></div><div><label for="nexusTransmissionProvider">Plataforma</label><select id="nexusTransmissionProvider"><option value="twitch">Twitch</option><option value="youtube">YouTube</option></select></div><div><label for="nexusTransmissionUrl">Enlace de transmisión</label><input id="nexusTransmissionUrl" type="url" placeholder="https://twitch.tv/… o https://youtube.com/…"></div><div class="wide"><button class="btn primary" type="button" id="nexusTransmissionSubmitButton">Registrar transmisión</button><span id="nexusTransmissionStatus" class="muted"></span></div></div>'
 :'<p class="muted">'+(s?.id?'El registro está disponible para capitanes y representantes autorizados de cada equipo.':'Inicia sesión como capitán o representante para registrar la transmisión de tu equipo.')+'</p>';
 const submit=$('nexusTransmissionSubmitButton');if(submit)submit.addEventListener('click',save);
 const list=$('nexusMatchTransmissionList');if(!list)return;
 const grouped=new Map();
 state.transmissions.forEach(t=>{if(!grouped.has(t.match_id))grouped.set(t.match_id,[]);grouped.get(t.match_id).push(t);});
 list.innerHTML=[...grouped.entries()].map(([matchId,rows])=>{
   const m=state.matches.find(x=>x.id===matchId)||{};
   const comp=state.competitions.find(x=>x.id===m.competition_id)?.name||'NEXUS PRO LEAGUE';
   return '<article class="card"><div class="eyebrow">'+esc(comp)+'</div><h3>'+esc(teamName(m.home_team_id))+' vs '+esc(teamName(m.away_team_id))+'</h3><p class="muted">'+dateLabel(m.match_date)+'</p><div class="grid">'+rows.map(t=>'<div class="player"><div><b>'+esc(teamName(t.team_id))+'</b><small>'+esc(t.provider==='youtube'?'YouTube':'Twitch')+' · '+dateLabel(t.created_at)+'</small></div><a class="btn small primary" href="'+esc(safeUrl(t.url))+'" target="_blank" rel="noopener noreferrer">Ver transmisión</a></div>').join('')+'</div><small class="muted">'+rows.length+'/2 transmisiones registradas</small></article>';
 }).join('')||'<div class="empty">Todavía no hay transmisiones de partidos registradas.</div>';
}
async function load(){
 if(!supabase||!$('transmisiones'))return;
 ensure();
 try{
  const [m,t,c,r]=await Promise.all([
   supabase.from('matches').select('id,competition_id,home_team_id,away_team_id,match_date,status,match_number').order('match_date',{ascending:false}).limit(200),
   supabase.from('teams').select('id,name').order('name'),
   supabase.from('competitions').select('id,name').order('name'),
   supabase.from('match_transmissions').select('id,match_id,competition_id,team_id,provider,url,status,created_at').eq('status','published').order('created_at',{ascending:false}).limit(300)
  ]);
  for(const q of [m,t,c,r])if(q.error)throw q.error;
  state.matches=m.data||[];state.teams=t.data||[];state.competitions=c.data||[];state.transmissions=r.data||[];
  render();
 }catch(e){console.warn('NEXUS match transmissions:',e);const el=$('nexusMatchTransmissionList');if(el)el.innerHTML='<div class="empty">No se pudieron cargar las transmisiones. Intenta actualizar la sección.</div>';}
}
async function save(){
 const s=current(),auth=await supabase.auth.getUser(),userId=auth.data?.user?.id,teamId=s?.team;
 if(!userId||!['dt','admin'].includes(s?.role)||!teamId)return alert('Inicia sesión como capitán o representante autorizado.');
 const matchId=$('nexusTransmissionMatch')?.value,provider=$('nexusTransmissionProvider')?.value,url=safeUrl($('nexusTransmissionUrl')?.value.trim()),match=state.matches.find(x=>x.id===matchId);
 if(!match||![match.home_team_id,match.away_team_id].includes(teamId))return alert('Selecciona un partido de tu equipo.');
 if(!url)return alert('Introduce un enlace HTTPS válido.');
 const host=new URL(url).hostname.toLowerCase();
 if(provider==='twitch'&&!/(^|\.)twitch\.tv$/.test(host))return alert('El enlace debe pertenecer a Twitch.');
 if(provider==='youtube'&&!/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(host))return alert('El enlace debe pertenecer a YouTube.');
 const result=await supabase.from('match_transmissions').upsert({match_id:match.id,competition_id:match.competition_id,team_id:teamId,submitted_by:userId,provider,url,status:'published',updated_at:new Date().toISOString()},{onConflict:'match_id,team_id'});
 if(result.error)return alert('No se pudo registrar la transmisión: '+result.error.message);
 $('nexusTransmissionUrl').value='';await load();alert('Transmisión registrada correctamente.');
}
document.addEventListener('click',e=>{if(e.target.closest('#nav button[data-view="transmisiones"]'))setTimeout(load,0);});
document.addEventListener('DOMContentLoaded',load);
window.nexusMatchTransmissionsLoad=load;
setTimeout(load,0);
})();