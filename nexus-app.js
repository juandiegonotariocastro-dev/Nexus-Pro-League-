
const $=id=>document.getElementById(id);
let db=JSON.parse(localStorage.getItem('draftpro_v1')||'null')||{teams:[],players:[],picks:[],moves:[],results:[],turn:0,round:1,started:false,settings:{duration:60,rounds:1,mode:'snake',timeout:'skip'},activity:[]};
let remaining=Number(db.settings.duration)||60, ticker=null;
let session=null;
const SUPABASE_URL='https://phokjrbkdtmkpwqxrjte.supabase.co';
const SUPABASE_KEY='sb_publishable_BtLK0F6EqqYxvasd6spxdw__N33rKvd';
window.nexusSupabase=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
if(db&&Object.prototype.hasOwnProperty.call(db,'accounts'))db.accounts=[];
let nexusRealtimeChannel=null,nexusRefreshTimer=null;
function nexusQueueRefresh(){if(nexusRefreshTimer)clearTimeout(nexusRefreshTimer);nexusRefreshTimer=setTimeout(async()=>{try{if(session?.role==='admin')await nexusLoadAdminData();else{await nexusLoadPublicData();if(session?.role==='dt')await nexusLoadMyTeamData();if(session?.role==='player'&&playerSessionId){const p=db.players.find(x=>x.id===playerSessionId);if(p){await nexusSyncPlayerMembership(playerSessionId,p);renderAll();}}}}catch(e){console.warn('NEXUS realtime refresh:',e.message||e);}},300);}
function nexusStartRealtime(){if(nexusRealtimeChannel)return;const tables=['teams','profiles','team_members','seasons','draft_picks','draft_team_order','draft_registrations','league_settings','league_fixtures','matches','match_team_lineups','match_team_reports','league_standings','competitions','nexus_league_seasons','nexus_newsroom_announcements','nexus_theme_events','competition_entries','competition_groups','competition_group_teams','competition_rounds','league_playoffs','playoff_matches','league_transfers','player_match_stats','team_of_week_selections','awards','player_memberships','team_extra_slots','coach_applications'];let ch=window.nexusSupabase.channel('nexus-pro-league-live');for(const table of tables)ch=ch.on('postgres_changes',{event:'*',schema:'public',table},()=>nexusQueueRefresh());nexusRealtimeChannel=ch.subscribe();}
nexusStartRealtime();
db.teams.forEach(t=>{t.extraSlots=Math.min(3,Number(t.extraSlots)||0)});db.players.forEach(p=>{p.membership=p.membership||'free'});db.accounts=db.accounts||[];db.playerAccounts=db.playerAccounts||[];db.dtRequests=db.dtRequests||[];db.withdrawals=db.withdrawals||[];db.leagueAwards=db.leagueAwards||[];db.teamOfWeeks=db.teamOfWeeks||[];db.matchStats=db.matchStats||[];db.settings.withdrawHours=db.settings.withdrawHours??24;db.settings.draftStartAt=db.settings.draftStartAt||'';db.settings.seasonStart=db.settings.seasonStart||'';db.settings.seasonEnd=db.settings.seasonEnd||'';db.settings.currentSeason=db.settings.currentSeason||'Temporada 1';db.subscriptions=db.subscriptions||[];db.slotPurchases=db.slotPurchases||[];
let nexusSeasonId=null;
let nexusCloudState='Conectando con Supabase…';
function nexusStatus(message){nexusCloudState=message;const el=document.querySelector('.header-auth .status');if(el)el.textContent='● '+message;}
function nexusMapTeam(row,index){return{id:row.id,name:row.name,coach:'',coDts:[],logo:row.badge_url||'',createdBy:row.created_by||null,approvalStatus:row.approval_status||'approved',extraSlots:0,order:index+1,played:0,w:0,d:0,l:0,gf:0,ga:0,pts:0};}
function nexusMapPlayer(row){return{id:row.id,name:row.gamertag,psn:row.ea_id||'',pos:row.primary_position||'MC',secondary:row.secondary_position||'',num:row.jersey_number??'—',avatarUrl:row.avatar_url||'',nationality:row.nationality||'',platform:row.platform||'Xbox',rating:'—',team:null,status:'available',membership:'free',source:'supabase',redCardBan:Number(row.red_card_ban)||0,redCardReason:row.red_card_reason||'',redCardDate:row.red_card_date||''};}
async function nexusLoadPublicData(){
  try{
    const [teamsRes,seasonsRes,orderRes,picksRes,fixturesRes,matchesRes,standingsRes,playersRes,leagueSeasonsRes]=await Promise.all([
      window.nexusSupabase.from('teams').select('*').order('created_at',{ascending:true}),
      window.nexusSupabase.from('seasons').select('id,name,status,created_at').order('created_at',{ascending:false}),
      window.nexusSupabase.from('draft_team_order').select('season_id,team_id,draw_position').order('draw_position',{ascending:true}),
      window.nexusSupabase.from('draft_picks').select('*').order('pick_number',{ascending:true}),
      window.nexusSupabase.from('league_fixtures').select('*').order('round_number',{ascending:true}),
      window.nexusSupabase.from('matches').select('*'),
      window.nexusSupabase.from('league_standings').select('*'),
      window.nexusSupabase.from('public_player_directory').select('*').order('gamertag',{ascending:true}),
      window.nexusSupabase.from('nexus_league_seasons').select('season_id')
    ]);
    for(const r of [teamsRes,seasonsRes,orderRes,picksRes,fixturesRes,matchesRes,standingsRes,playersRes,leagueSeasonsRes])if(r.error)throw r.error;
    db.teams=(teamsRes.data||[]).filter(t=>(t.approval_status||'approved')==='approved').map(nexusMapTeam);
    db.players=(playersRes.data||[]).map(row=>{const p=nexusMapPlayer(row);if(row.team_id&&db.teams.some(t=>t.id===row.team_id)){p.team=row.team_id;if(row.membership_role==='player')p.status='picked';if(row.membership_role==='head_coach'||row.membership_role==='co_coach'){p.isHeadCoach=true;p.coachTeamId=row.team_id;}}return p;});
    const leagueSeasonIds=new Set((leagueSeasonsRes.data||[]).map(x=>x.season_id));
    const draftSeasons=(seasonsRes.data||[]).filter(x=>!leagueSeasonIds.has(x.id));
    const active=draftSeasons.find(x=>x.status==='active')||draftSeasons[0]||null;
    nexusSeasonId=active?.id||null;
    if(active){
      nexusSeasonId=active.id;db.settings.currentSeason=active.name;
      const official=(orderRes.data||[]).filter(x=>x.season_id===active.id);if(official.length)official.forEach(x=>{const t=db.teams.find(y=>y.id===x.team_id);if(t)t.order=x.draw_position;});
      db.picks=(picksRes.data||[]).filter(x=>x.season_id===active.id).map(x=>({id:x.id,team:x.team_id,player:x.player_id,number:x.pick_number}));
      const ms=(matchesRes.data||[]).filter(x=>x.season_id===active.id),byMatch=new Map(ms.map(x=>[x.id,x]));
      db.fixtures=(fixturesRes.data||[]).filter(x=>x.season_id===active.id).map(f=>({...f,match:byMatch.get(f.match_id)||null}));
      db.results=db.fixtures.filter(f=>f.match?.status==='finished').map(f=>({home:db.teams.find(t=>t.id===f.home_team_id)?.name||'Equipo',away:db.teams.find(t=>t.id===f.away_team_id)?.name||'Equipo',hg:f.match.home_goals,ag:f.match.away_goals,date:'Jornada '+f.round_number}));
      for(const row of (standingsRes.data||[]).filter(x=>x.season_id===active.id)){const t=db.teams.find(y=>y.id===row.team_id);if(t)Object.assign(t,{played:row.played,w:row.won,d:row.drawn,l:row.lost,gf:row.goals_for,ga:row.goals_against,pts:row.points,position:row.position});}
    }else{db.picks=[];db.fixtures=[];db.results=[];db.turn=0;}
    await nexusLoadSeasonSettings(nexusSeasonId);
    await nexusLoadLeagueExtras();
    nexusStatus('DATOS PÚBLICOS DE SUPABASE');
    localStorage.setItem('draftpro_v1',JSON.stringify(db));
    renderAll();
  }catch(err){console.error('NEXUS public sync:',err);nexusStatus('ERROR DE CONEXIÓN');}
}
async function nexusLoadAdminData(){
  nexusStatus('SINCRONIZANDO DATOS…');
  try{
    const [teamsRes,profilesRes,membersRes,seasonsRes,picksRes,orderRes,coachAppsRes,draftRegsRes,fixturesRes,matchesRes,standingsRes,leagueSeasonsRes]=await Promise.all([
      window.nexusSupabase.from('teams').select('*').order('created_at',{ascending:true}),
      window.nexusSupabase.from('profiles').select('*'),
      window.nexusSupabase.from('team_members').select('*'),
      window.nexusSupabase.from('seasons').select('*').order('created_at',{ascending:false}),
      window.nexusSupabase.from('draft_picks').select('*').order('pick_number',{ascending:true}),
      window.nexusSupabase.from('draft_team_order').select('*').order('draw_position',{ascending:true}),
      window.nexusSupabase.from('coach_applications').select('*').order('created_at',{ascending:false}),
      window.nexusSupabase.from('draft_registrations').select('*'),
      window.nexusSupabase.from('league_fixtures').select('*').order('round_number',{ascending:true}),
      window.nexusSupabase.from('matches').select('*'),
      window.nexusSupabase.from('league_standings').select('*'),
      window.nexusSupabase.from('nexus_league_seasons').select('season_id')
    ]);
    for(const r of [teamsRes,profilesRes,membersRes,seasonsRes,picksRes,orderRes,coachAppsRes,draftRegsRes,fixturesRes,matchesRes,standingsRes,leagueSeasonsRes])if(r.error)throw r.error;
    const profiles=(profilesRes.data||[]).filter(p=>p.role!=='admin');
    const byId=new Map(profiles.map(p=>[p.id,p]));
    const members=membersRes.data||[];
    db.teams=(teamsRes.data||[]).map((t,i)=>{
      const team=nexusMapTeam(t,i);
      const linked=members.filter(m=>m.team_id===t.id).map(m=>({m,p:byId.get(m.profile_id)})).filter(x=>x.p);
      const coaches=linked.filter(x=>/coach|dt/i.test(x.m.membership_role||''));
      const players=linked.filter(x=>!/coach|dt/i.test(x.m.membership_role||''));
      team.coach=coaches[0]?.p.gamertag||'';team.coDts=coaches.slice(1).map(x=>x.p.gamertag);
      team._memberProfiles=players.map(x=>x.p.id);
      return team;
    });
    const leagueSeasonIds=new Set((leagueSeasonsRes.data||[]).map(x=>x.season_id));
    const draftSeasons=(seasonsRes.data||[]).filter(x=>!leagueSeasonIds.has(x.id));
    const season=draftSeasons.find(x=>x.status==='active')||draftSeasons[0]||null;
    nexusSeasonId=season?.id||null;
    if(season){nexusSeasonId=season.id;db.settings.currentSeason=season.name;const official=(orderRes.data||[]).filter(x=>x.season_id===season.id);if(official.length)official.forEach(x=>{const t=db.teams.find(y=>y.id===x.team_id);if(t)t.order=x.draw_position;});}
    const seasonFixtures=nexusSeasonId?(fixturesRes.data||[]).filter(x=>x.season_id===nexusSeasonId):[];
    const seasonMatches=nexusSeasonId?(matchesRes.data||[]).filter(x=>x.season_id===nexusSeasonId):[];
    const matchById=new Map(seasonMatches.map(x=>[x.id,x]));
    db.fixtures=seasonFixtures.map(f=>({...f,match:matchById.get(f.match_id)||null}));
    db.results=db.fixtures.filter(f=>f.match?.status==='finished').map(f=>({home:db.teams.find(t=>t.id===f.home_team_id)?.name||'Equipo',away:db.teams.find(t=>t.id===f.away_team_id)?.name||'Equipo',hg:f.match.home_goals,ag:f.match.away_goals,date:'Jornada '+f.round_number,fixtureId:f.id,matchId:f.match_id}));
    for(const row of (standingsRes.data||[]).filter(x=>nexusSeasonId&&x.season_id===nexusSeasonId)){const t=db.teams.find(y=>y.id===row.team_id);if(t)Object.assign(t,{played:row.played,w:row.won,d:row.drawn,l:row.lost,gf:row.goals_for,ga:row.goals_against,pts:row.points,position:row.position});}
    const registeredIds=new Set(nexusSeasonId?(draftRegsRes.data||[]).filter(x=>x.season_id===nexusSeasonId&&x.status==='registered').map(x=>x.profile_id):[]);
    const rosterIds=new Set(members.filter(m=>m.membership_role==='player').map(m=>m.profile_id));
    const coachIds=new Set(members.filter(m=>/head_coach|co_coach|coach|dt/i.test(m.membership_role||'')).map(m=>m.profile_id));
    db.players=profiles.filter(p=>p.role==='player'&&(registeredIds.has(p.id)||rosterIds.has(p.id)||coachIds.has(p.id))).map(nexusMapPlayer);
    for(const m of members){const player=db.players.find(p=>p.id===m.profile_id);if(!player)continue;
      if(db.teams.some(t=>t.id===m.team_id)){player.team=m.team_id;if(m.membership_role==='player')player.status='picked';}
      if(/head_coach|co_coach|coach|dt/i.test(m.membership_role||'')){player.isHeadCoach=true;player.coachTeamId=m.team_id;}
    }
    db.picks=nexusSeasonId?(picksRes.data||[]).filter(p=>p.season_id===nexusSeasonId).map(p=>({id:p.id,team:p.team_id,player:p.player_id,number:p.pick_number})):[];
    db.turn=db.picks.length;
    db.picks.forEach(p=>{const player=db.players.find(x=>x.id===p.player);if(player){player.team=p.team;player.status='picked';}});
    await nexusLoadSeasonSettings(nexusSeasonId);
    await nexusLoadLeagueExtras();
    const slotsActive=await window.nexusSupabase.from('team_extra_slots').select('team_id,quantity').eq('status','active');if(!slotsActive.error)for(const x of (slotsActive.data||[])){const t=db.teams.find(y=>y.id===x.team_id);if(t){t.extraSlots=Math.min(3,Number(x.quantity)||0);t.extraSlotSeason=db.settings.currentSeason;}}
    const premiumActive=await window.nexusSupabase.from('player_memberships').select('profile_id,starts_at,ends_at').eq('status','active');if(!premiumActive.error){const now=Date.now();for(const x of (premiumActive.data||[])){const starts=x.starts_at?new Date(x.starts_at).getTime():0,ends=x.ends_at?new Date(x.ends_at).getTime():Infinity;if(starts<=now&&ends>now){const p=db.players.find(y=>y.id===x.profile_id);if(p)p.membership='premium';}}}
    db.accounts=[];db.playerAccounts=[];db.dtRequests=(coachAppsRes.data||[]).map(a=>({id:a.id,user:byId.get(a.profile_id)?.gamertag||'Jugador',team:a.team_id,status:a.status,profileId:a.profile_id,requestedRole:a.requested_membership_role}));
    nexusStatus('SUPABASE CONECTADO · DATOS SINCRONIZADOS');
    localStorage.setItem('draftpro_v1',JSON.stringify(db));renderAll();
  }catch(err){console.error('NEXUS admin sync:',err);nexusStatus('ERROR AL SINCRONIZAR');alert('El acceso fue validado, pero no se pudieron cargar todos los datos de Supabase: '+(err.message||err));}
}
async function nexusGetActiveSeasonId(){if(nexusSeasonId)return nexusSeasonId;const [s,l]=await Promise.all([window.nexusSupabase.from('seasons').select('id,created_at').eq('status','active').order('created_at',{ascending:false}).limit(30),window.nexusSupabase.from('nexus_league_seasons').select('season_id')]);if(s.error)throw s.error;if(l.error)throw l.error;const leagueIds=new Set((l.data||[]).map(x=>x.season_id));const draft=(s.data||[]).find(x=>!leagueIds.has(x.id));if(draft){nexusSeasonId=draft.id;return draft.id;}if(session?.role==='admin')return await nexusEnsureSeason(db.settings.currentSeason);return null;}
function nexusToLocalDateTime(value){if(!value)return'';const d=new Date(value);if(Number.isNaN(d.getTime()))return'';const pad=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'T'+pad(d.getHours())+':'+pad(d.getMinutes());}
async function nexusLoadSeasonSettings(seasonId){if(!seasonId)return;const {data,error}=await window.nexusSupabase.from('league_settings').select('*').eq('season_id',seasonId).maybeSingle();if(error)throw error;if(!data)return;Object.assign(db.settings,{withdrawHours:data.withdraw_window_hours,draftStartAt:nexusToLocalDateTime(data.draft_start_at),seasonStart:nexusToLocalDateTime(data.season_start),seasonEnd:nexusToLocalDateTime(data.season_end),duration:data.draft_duration_seconds,rounds:data.draft_rounds,mode:data.draft_mode,timeout:data.draft_timeout_mode});db.started=!!data.draft_started;db.turn=Number(data.draft_current_turn)||0;const base=Math.max(0,Number(data.draft_remaining_seconds)||0);const elapsed=db.started&&data.draft_turn_started_at?Math.floor((Date.now()-new Date(data.draft_turn_started_at).getTime())/1000):0;remaining=Math.max(0,base-elapsed);if(db.started&&remaining>0)startClock();else if(!db.started)clearInterval(ticker);}
async function nexusPersistDraftState(){if(session?.role!=='admin')return;const seasonId=await nexusEnsureSeason(db.settings.currentSeason);if(!seasonId)return;const payload={season_id:seasonId,draft_started:!!db.started,draft_current_turn:Math.max(0,Number(db.turn)||0),draft_remaining_seconds:Math.max(0,Number(remaining)||0),draft_turn_started_at:new Date().toISOString()};const {error}=await window.nexusSupabase.from('league_settings').upsert(payload,{onConflict:'season_id'});if(error)throw error;}
async function nexusEnsureSeason(name){
  if(session?.role!=='admin')return null;
  const clean=(name||'Temporada 1').trim();
  const [found,league]=await Promise.all([window.nexusSupabase.from('seasons').select('id,name,status,created_at').eq('name',clean).order('created_at',{ascending:false}).limit(30),window.nexusSupabase.from('nexus_league_seasons').select('season_id')]);
  if(found.error)throw found.error;if(league.error)throw league.error;
  const leagueIds=new Set((league.data||[]).map(x=>x.season_id));
  const existing=(found.data||[]).find(x=>!leagueIds.has(x.id));
  if(existing){nexusSeasonId=existing.id;return existing.id;}
  const created=await window.nexusSupabase.from('seasons').insert({name:clean,status:'active'}).select('id,name,status').single();
  if(created.error)throw created.error;
  nexusSeasonId=created.data.id;return created.data.id;
}

function save(){localStorage.setItem('draftpro_v1',JSON.stringify(db));renderAll()}
function log(s){db.activity.unshift(new Date().toLocaleTimeString()+' · '+s);db.activity=db.activity.slice(0,8)}

function switchAccess(){
  const type=$('accessType').value;
  $('loginNameLabel').textContent='Correo electrónico';
  $('accessUser').type='email';
  $('accessUser').placeholder='tu@correo.com';
  $('registerDTButton').style.display=type==='dt'?'':'none';
  $('dtRegisterFields').style.display='none';
  $('loginFields').style.display=type==='admin'?'none':'';
  const passwordLoginButton=$('nexusPasswordLoginButton');
  if(passwordLoginButton)passwordLoginButton.style.display=type==='admin'?'none':'';
  const googlePanel=$('nexusGoogleAccess');
  if(googlePanel)googlePanel.style.display=type==='admin'?'grid':'none';
  fillDTRequestTeams();
}
function fillDTRequestTeams(){
  const el=$('dtRequestTeam'); if(!el)return;
  el.innerHTML=ordered().map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('')||'<option value="">No hay equipos registrados todavía</option>';
}
function toggleDTRegister(){
  $('dtRegisterFields').style.display=$('dtRegisterFields').style.display==='none'?'':'none';
  $('loginFields').style.display=$('dtRegisterFields').style.display==='none'?'':'none';
}
async function requestDT(){const gamertag=$('dtRequestName').value.trim(),email=$('dtRequestEmail').value.trim(),password=$('dtRequestPass').value,teamId=$('dtRequestTeam').value;if(!gamertag||!email||!password||!teamId)return alert('Completa gamertag, correo, contraseña y equipo.');try{const auth=await window.nexusSupabase.auth.signInWithPassword({email,password});if(auth.error||!auth.data.user)return alert('No se pudo validar tu cuenta de jugador: '+(auth.error?.message||''));const profile=await window.nexusSupabase.from('profiles').select('id,gamertag,role').eq('id',auth.data.user.id).single();if(profile.error)throw profile.error;if(profile.data.gamertag.toLowerCase()!==gamertag.toLowerCase())throw new Error('El gamertag no coincide con tu perfil.');const existing=await window.nexusSupabase.from('coach_applications').select('id,status').eq('profile_id',profile.data.id).eq('status','pending').maybeSingle();if(existing.error)throw existing.error;if(existing.data)throw new Error('Ya tienes una solicitud pendiente.');const saved=await window.nexusSupabase.from('coach_applications').insert({profile_id:profile.data.id,team_id:teamId,requested_membership_role:'head_coach',status:'pending'});if(saved.error)throw saved.error;await window.nexusSupabase.auth.signOut();$('dtRequestPass').value='';alert('Solicitud enviada a NEXUS. Quedará pendiente hasta que administración la apruebe.');}catch(err){console.error('NEXUS DT request:',err);alert('No se pudo enviar la solicitud: '+(err.message||err));}}
async function loginByRole(){
  const type=$('accessType').value,user=$('accessUser').value.trim(),pass=$('accessPass').value;
  if(!user||!pass)return alert('Completa usuario y contraseña.');
  if(type==='admin'){
    const {data,error}=await window.nexusSupabase.auth.signInWithPassword({email:user,password:pass});
    if(error||!data.user)return alert('No se pudo iniciar sesión. Revisa el correo y la contraseña de administrador.');
    const {data:profile,error:profileError}=await window.nexusSupabase.from('profiles').select('role').eq('id',data.user.id).single();
    if(profileError||profile?.role!=='admin'){await window.nexusSupabase.auth.signOut();return alert('Esta cuenta no tiene permisos de administrador.');}
    session={role:'admin',user:data.user.email};
    $('loginGate').style.display='none';$('appShell').classList.remove('hidden');
    $('accessPass').value='';applyPermissions();
    await nexusLoadAdminData();show('competiciones');
    return;
  }
  if(type==='dt'){
    const {data,error}=await window.nexusSupabase.auth.signInWithPassword({email:user,password:pass});
    if(error||!data.user)return alert('Correo o contraseña incorrectos.');
    const profile=await window.nexusSupabase.from('profiles').select('*').eq('id',data.user.id).single();
    if(profile.error||!profile.data){await window.nexusSupabase.auth.signOut();return alert('No se encontró tu perfil de jugador.');}
    const membership=await window.nexusSupabase.from('team_members').select('team_id,membership_role').eq('profile_id',data.user.id).in('membership_role',['head_coach','co_coach']).limit(1).maybeSingle();
    if(membership.error||!membership.data){await window.nexusSupabase.auth.signOut();return alert('No tienes un equipo asignado como DT.');}
    const player=nexusMapPlayer(profile.data);await nexusSyncPlayerMembership(profile.data.id,player);db.players=db.players.filter(p=>p.id!==player.id);db.players.push(player);session={role:'dt',user:profile.data.gamertag,team:membership.data.team_id};playerSessionId=player.id;await nexusLoadPublicData();await nexusLoadMyTeamData();enterApp('miEquipo');return;
  }
  const {data,error}=await window.nexusSupabase.auth.signInWithPassword({email:user,password:pass});
  if(error||!data.user)return alert('Correo o contraseña incorrectos.');
  let profileResult=await window.nexusSupabase.from('profiles').select('*').eq('id',data.user.id).maybeSingle();
  if(profileResult.error)return alert('No se pudo consultar el perfil: '+profileResult.error.message);
  if(!profileResult.data){
    const meta=data.user.user_metadata||{};
    if(!meta.gamertag){
      await window.nexusSupabase.auth.signOut();
      return alert('Esta cuenta todavía no tiene datos de registro de jugador. Vuelve a crear tu cuenta desde “Crear cuenta” o contacta con administración.');
    }
    const created=await window.nexusSupabase.from('profiles').insert({
      id:data.user.id,
      gamertag:String(meta.gamertag).trim(),
      ea_id:meta.ea_id||null,
      primary_position:meta.primary_position||null,
      secondary_position:meta.secondary_position||null,
      jersey_number:meta.jersey_number??null,
      role:'player',
      coach_approved:false
    }).select('*').single();
    if(created.error){
      // Si otro inicio de sesión creó el perfil al mismo tiempo, recupera ese registro.
      const retry=await window.nexusSupabase.from('profiles').select('*').eq('id',data.user.id).maybeSingle();
      if(retry.error||!retry.data)return alert('Tu cuenta está autenticada, pero no se pudo completar el perfil: '+(created.error.message||'Error desconocido')+'. Inténtalo de nuevo o contacta con administración.');
      profileResult={data:retry.data,error:null};
    }else profileResult={data:created.data,error:null};
  }
  if(profileResult.data.role!=='player'){
    await window.nexusSupabase.auth.signOut();
    return alert('Esta cuenta no está registrada con el rol de jugador. Usa el acceso correspondiente o contacta con administración.');
  }
    const player=nexusMapPlayer(profileResult.data);await nexusSyncPlayerMembership(profileResult.data.id,player);db.players=db.players.filter(p=>p.id!==player.id);db.players.push(player);
  playerSessionId=player.id;session=player.isHeadCoach?{role:'dt',user:player.name,team:player.coachTeamId}:{role:'player',user:player.name};if(player.isHeadCoach){await nexusLoadPublicData();await nexusLoadMyTeamData();}enterApp('inicio');renderPlayerProfile();
}
async function nexusRequestAdminEmailVerification(){
  const email='juandiegonotariocastro@gmail.com';
  try{
    const {error}=await window.nexusSupabase.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:window.location.origin+window.location.pathname}});
    if(error)throw error;
    alert('Enviamos un enlace de verificación a '+email+'. Ábrelo desde este dispositivo para validar tu cuenta administradora. No se creará una cuenta nueva.');
  }catch(err){console.error('NEXUS admin email verification:',err);alert('No se pudo enviar el enlace: '+(err.message||err)+'. Revisa que esta URL esté permitida en Supabase Auth > URL Configuration.');}
}
async function nexusSignInWithGoogle(){
  try{
    const {error}=await window.nexusSupabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:window.location.origin+window.location.pathname}});
    if(error)throw error;
  }catch(err){console.error('NEXUS Google sign-in:',err);alert('No se pudo iniciar sesión con Google: '+(err.message||err));}
}
function nexusInstallGoogleAccessButtons(){
  const box=document.querySelector('#loginGate .loginbox');
  if(!box||document.getElementById('nexusGoogleAccess'))return;
  const panel=document.createElement('div');panel.id='nexusGoogleAccess';panel.style.cssText='display:none;gap:10px;margin:18px 0;padding-top:14px;border-top:1px solid #304158';
  panel.innerHTML='<button class="btn primary" id="nexusContinueGoogle" type="button">Continuar con Google</button><button class="btn" id="nexusVerifyAdminEmail" type="button">Verificación inicial por correo</button><small style="color:#aab8cb;text-align:center">Usa el correo solo una vez para vincular Google a la cuenta administradora existente.</small>';
  box.appendChild(panel);
  document.getElementById('nexusContinueGoogle').addEventListener('click',nexusSignInWithGoogle);
  document.getElementById('nexusVerifyAdminEmail').addEventListener('click',nexusRequestAdminEmailVerification);
  switchAccess();
}
async function nexusLinkGoogleIdentity(){
  if(session?.role!=='admin')return alert('Solo la cuenta administradora puede vincular Google.');
  try{
    const {data:{user},error:userError}=await window.nexusSupabase.auth.getUser();
    if(userError||!user)throw new Error('Inicia sesión primero con tu cuenta administradora.');
    const {data:profile,error:profileError}=await window.nexusSupabase.from('profiles').select('role').eq('id',user.id).single();
    if(profileError||profile?.role!=='admin')throw new Error('La sesión actual no tiene permisos de administrador.');
    if((user.identities||[]).some(identity=>identity.provider==='google'))return alert('Google ya está vinculado a esta cuenta administradora.');
    const {error}=await window.nexusSupabase.auth.linkIdentity({provider:'google',options:{redirectTo:window.location.origin+window.location.pathname}});
    if(error)throw error;
  }catch(err){console.error('NEXUS Google identity link:',err);alert('No se pudo iniciar la vinculación de Google: '+(err.message||err));}
}
let nexusAuthRestoreInFlight=false;
let nexusAuthRestoredUserId=null;
async function nexusRestoreAdminAfterOAuth(){
  if(nexusAuthRestoreInFlight)return;
  nexusAuthRestoreInFlight=true;
  const callbackPresent=window.location.search.includes('code=')||window.location.hash.includes('access_token=');
  try{
    const {data:{session:authSession},error:sessionError}=await window.nexusSupabase.auth.getSession();
    if(sessionError||!authSession?.user)return;
    if(nexusAuthRestoredUserId===authSession.user.id&&session?.role==='admin'){
      if(callbackPresent)history.replaceState({},document.title,window.location.pathname);
      return;
    }
    const {data:profile,error}=await window.nexusSupabase.from('profiles').select('role').eq('id',authSession.user.id).maybeSingle();
    if(error)throw error;
    if(profile?.role!=='admin'){
      if(callbackPresent){
        await window.nexusSupabase.auth.signOut();
        session={role:'visitor',user:'Visitante'};
        playerSessionId=null;
        history.replaceState({},document.title,window.location.pathname);
        $('loginGate').style.display='grid';
        $('appShell').classList.remove('hidden');
        switchAccess();
        alert('Esta cuenta de Google no está vinculada a la cuenta administradora autorizada. Se cerró la sesión por seguridad.');
      }
      return;
    }
    session={role:'admin',user:authSession.user.email};
    nexusAuthRestoredUserId=authSession.user.id;
    $('loginGate').style.display='none';$('appShell').classList.remove('hidden');
    applyPermissions();await nexusLoadAdminData();show('competiciones');
    const googleLinked=(authSession.user.identities||[]).some(identity=>identity.provider==='google');
    if(callbackPresent){
      history.replaceState({},document.title,window.location.pathname);
      if(googleLinked)alert('Acceso confirmado. Google está vinculado a la misma cuenta administradora.');
    }
  }catch(err){console.warn('NEXUS OAuth session restore:',err);}
  finally{nexusAuthRestoreInFlight=false;}
}
function enterApp(view){
  $('loginGate').style.display='none';$('appShell').classList.remove('hidden');
  applyPermissions();show(view);
}
function nexusOpenLoginModal(event){if(event){event.preventDefault();event.stopPropagation();}const gate=$('loginGate');if(!gate)return false;$('accessType').value='player';switchAccess();gate.style.display='grid';return false;}
function closeLogin(){$('loginGate').style.display='none'}
async function logout(){
  if(session&&session.role!=='visitor'){
    const {error}=await window.nexusSupabase.auth.signOut();
    if(error){alert('No se pudo cerrar la sesión: '+error.message);return;}
  }
  session={role:'visitor',user:'Visitante'};
  playerSessionId=null;
  $('appShell').classList.remove('hidden');
  $('loginGate').style.display='none';
  $('accessPass').value='';
  $('accessUser').value='';
  const headerStatus=document.querySelector('.header-auth .status');
  if(headerStatus)headerStatus.textContent='● PLATAFORMA PÚBLICA';
  applyPermissions();
  show('inicio');
}
function nexusRenderHeaderAccount(){
  const authHeader=document.querySelector('.header-auth');
  if(!authHeader)return;
  if(!document.getElementById('nexusHeaderAccountStyles')){
    const style=document.createElement('style');
    style.id='nexusHeaderAccountStyles';
    style.textContent='.nexus-header-account{display:flex;align-items:center;gap:10px;margin-left:4px}.nexus-account-indicator{display:flex;align-items:center;gap:9px;min-height:42px;padding:5px 11px;border:1px solid #315778;border-radius:24px;background:linear-gradient(145deg,#10243a,#091525);color:#eaf3ff;font-weight:750;font-size:13px;white-space:nowrap}.nexus-account-avatar{width:34px;height:34px;display:block;object-fit:cover;border-radius:50%;border:2px solid #d7b45f;background:#17263a}.nexus-account-fallback{width:34px;height:34px;display:grid;place-items:center;border-radius:50%;border:2px solid #d7b45f;background:#17263a;color:#f5c45e;font-size:16px}.nexus-header-logout{width:42px;height:42px;display:grid;place-items:center;padding:0;border:1px solid #315778;border-radius:50%;background:#101c2d;color:#ff8795;cursor:pointer}.nexus-header-logout svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}@media(max-width:520px){.nexus-header-account{gap:6px}.nexus-account-indicator{font-size:11px;padding:4px 8px;min-height:38px}.nexus-account-avatar,.nexus-account-fallback{width:30px;height:30px}.nexus-header-logout{width:38px;height:38px}}';
    document.head.appendChild(style);
  }
  const role=session?.role||'visitor';
  const active=['admin','player','dt'].includes(role);
  const clock=authHeader.querySelector('.nexus-live-clock');
  const status=authHeader.querySelector('.status');
  if(clock)clock.style.display=active?'none':'';
  if(status)status.style.display=active?'none':'';
  authHeader.querySelectorAll(':scope > button').forEach(button=>{
    if(button.id==='nexusHeaderLogout')return;
    button.style.display=active?'none':'';
  });
  let account=document.getElementById('nexusHeaderAccount');
  if(!active){account?.remove();return;}
  if(!account){
    account=document.createElement('div');
    account.id='nexusHeaderAccount';
    account.className='nexus-header-account';
    authHeader.appendChild(account);
  }
  account.replaceChildren();
  const indicator=document.createElement('div');
  indicator.className='nexus-account-indicator';
  if(role==='admin'){
    indicator.textContent='Cuenta de administrador';
  }else{
    const player=db.players.find(p=>p.id===playerSessionId);
    const avatar=player?.avatarUrl||'';
    if(avatar){
      const img=document.createElement('img');
      img.className='nexus-account-avatar';
      img.src=avatar;
      img.alt='Foto de perfil';
      img.referrerPolicy='no-referrer';
      img.onerror=()=>{img.replaceWith(makeFallback());};
      indicator.appendChild(img);
    }else indicator.appendChild(makeFallback());

  }
  function makeFallback(){
    const fallback=document.createElement('span');
    fallback.className='nexus-account-fallback';
    fallback.setAttribute('aria-label','Sin foto de perfil');
    fallback.textContent='●';
    return fallback;
  }
  const logoutButton=document.createElement('button');
  logoutButton.id='nexusHeaderLogout';
  logoutButton.type='button';
  logoutButton.className='nexus-header-logout';
  logoutButton.title='Cerrar sesión';
  logoutButton.setAttribute('aria-label','Cerrar sesión');
  logoutButton.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/></svg>';
  logoutButton.addEventListener('click',logout);
  account.append(indicator,logoutButton);
}
function applyPermissions(){
  const role=session?.role;
  const oldAdminView=document.getElementById('nexusControl');if(oldAdminView)oldAdminView.style.display='none';
  document.getElementById('nexusGoogleLinkButton')?.remove();
  nexusRenderHeaderAccount();
  if(!document.getElementById('miEquipo')){
    const sec=document.createElement('section');sec.id='miEquipo';sec.className='view';
    sec.innerHTML='<h1>Mi equipo</h1><p class="sub">Panel privado del director técnico.</p><div id="myTeamPanel"></div>';
    document.querySelector('main').appendChild(sec);
  }
  let teamButton=document.getElementById('navMyTeam');
  if(!teamButton){
    teamButton=document.createElement('button');teamButton.id='navMyTeam';teamButton.dataset.view='miEquipo';
    teamButton.textContent='Mi equipo · Panel DT';teamButton.onclick=()=>show('miEquipo');
    document.querySelector('#nav .nav-group[data-group="manage"]').appendChild(teamButton);
  }
  teamButton.style.display=role==='dt'?'':'none';
  document.querySelectorAll('nav button[data-view]').forEach(b=>{
    const id=b.dataset.view;
    const adminOnlyViews=['jugadores','relampagos','nexusAdminEntries','nexusAdminTeams','nexusAdminPlayers','nexusControl'];
    const allowed=role==='admin'||(!adminOnlyViews.includes(id)&&(!role||role==='visitor'||NEXUS_PUBLIC_VIEWS.includes(id)||(role==='dt'&&['miEquipo','bajas'].includes(id))));
    b.style.display=allowed?'':'none';
  });
  const approval=$('dtApprovalCard');if(approval)approval.style.display='none';
  renderDTRequests();
  if(role==='dt')renderMyTeam();
  nexusDecorateInterface();
  nexusRefreshNavGroups();
  if(typeof window.nexusSyncAdminNavigation==='function')window.nexusSyncAdminNavigation();
}
function renderDTRequests(){
  const el=$('dtRequestsList');if(!el)return;
  el.innerHTML=db.dtRequests.filter(r=>r.status==='pending').map(r=>`<div class="player"><div><b>${esc(r.user)}</b><small>${esc(db.teams.find(t=>t.id===r.team)?.name||'Equipo no encontrado')} · Solicitud pendiente</small></div><div class="actions"><button class="btn gold small" onclick="approveDT('${r.id}')">Aprobar DT</button><button class="btn danger small" onclick="rejectDT('${r.id}')">Rechazar</button></div></div>`).join('')||'<div class="empty">No hay solicitudes pendientes.</div>';
}
async function approveDT(id){
  if(session?.role!=='admin')return alert('Solo el administrador puede aprobar DT.');
  const r=db.dtRequests.find(x=>x.id===id&&x.status==='pending');if(!r)return;
  if(!r.team||!r.profileId)return alert('La solicitud no tiene un perfil o equipo válido.');
  try{
    const role=r.requestedRole==='co_coach'?'co_coach':'head_coach';
    const upd=await window.nexusSupabase.from('coach_applications').update({status:'approved',reviewed_by:(await window.nexusSupabase.auth.getUser()).data.user.id,reviewed_at:new Date().toISOString()}).eq('id',id);
    if(upd.error)throw upd.error;
    const prior=await window.nexusSupabase.from('team_members').select('id').eq('team_id',r.team).eq('profile_id',r.profileId).maybeSingle();
    if(prior.error)throw prior.error;
    const linked=prior.data?await window.nexusSupabase.from('team_members').update({membership_role:role}).eq('id',prior.data.id):await window.nexusSupabase.from('team_members').insert({team_id:r.team,profile_id:r.profileId,membership_role:role});
    if(linked.error)throw linked.error;
    r.status='approved';log('DT aprobado: '+r.user);await nexusLoadAdminData();alert('DT aprobado y vinculado al equipo en Supabase.');
  }catch(err){console.error('NEXUS approve DT:',err);alert('No se pudo aprobar el DT: '+(err.message||err));}
}
async function rejectDT(id){
  if(session?.role!=='admin')return alert('Solo el administrador puede rechazar solicitudes.');
  const r=db.dtRequests.find(x=>x.id===id);if(!r)return;
  const upd=await window.nexusSupabase.from('coach_applications').update({status:'rejected',reviewed_by:(await window.nexusSupabase.auth.getUser()).data.user.id,reviewed_at:new Date().toISOString()}).eq('id',id);
  if(upd.error)return alert('No se pudo rechazar la solicitud: '+upd.error.message);
  r.status='rejected';log('Solicitud DT rechazada: '+r.user);await nexusLoadAdminData();
}
function playerIsSuspended(p){return Number(p?.redCardBan||0)>0;}
function suspensionLabel(p){return playerIsSuspended(p)?`<span class=\"pill danger\">SANCIONADO · ${Number(p.redCardBan)} partido(s)</span>`:'';}
async function clearPlayerSuspension(playerId){const p=db.players.find(x=>x.id===playerId);if(!p)return;if(session?.role==='dt'&&p.team!==session.team)return alert('Solo puedes gestionar sanciones de tu equipo.');try{const {error}=await window.nexusSupabase.rpc('nexus_clear_player_suspension',{p_player_id:playerId});if(error)throw error;p.redCardBan=0;p.redCardReason='';p.redCardDate='';log('Sanción cumplida: '+p.name);save();renderMyTeam();renderAll();}catch(e){alert('No se pudo actualizar la sanción: '+(e.message||e));}}
function renderMyTeam(){let t=db.teams.find(x=>x.id===session?.team);if(!t){$('myTeamPanel').innerHTML='<div class="empty">Equipo no encontrado.</div>';return;}const roster=db.players.filter(p=>p.team===t.id);$('myTeamPanel').innerHTML=`<div class="card"><div class="teamhead">${t.logo?`<img class="teamlogo" src="${t.logo}" alt="Escudo ${esc(t.name)}">`:''}<div><h2>${esc(t.name)}</h2><b>${esc(t.coach)}</b> <span class="role-dt">DT PRINCIPAL</span><div class="team-meta">${(t.coDts||[]).map(c=>`<span class="role-codt">${esc(c)} · CO-DT</span>`).join('')||'<small class="muted">Sin co-DT registrados</small>'}</div></div></div><h2 style="margin-top:18px">Plantilla · ${teamRosterCount(t.id)} / ${teamCapacity(t)}</h2><div class="notice">NEXUS EXTRA SLOTS: ${t.extraSlotSeason===db.settings.currentSeason?Math.min(3,Number(t.extraSlots)||0):0} de 3 plazas activas en ${esc(db.settings.currentSeason)} · $49 MXN por plaza. Las plazas duran esta temporada.</div><button class="btn gold" onclick="buyExtraSlots()">Comprar plazas adicionales</button>${roster.map(p=>`<div class="player"><div><b>${esc(p.name)}</b><small>${p.pos} · #${p.num}</small>${suspensionLabel(p)}${playerIsSuspended(p)?`<small class="muted">No puede jugar hasta cumplir la sanción. ${esc(p.redCardReason||'Expulsión por tarjeta roja')}</small>`:''}</div>${playerIsSuspended(p)?`<button class="btn small gold" onclick="clearPlayerSuspension('${p.id}')">Marcar sanción cumplida</button>`:''}</div>`).join('')||'<div class="empty">Tu plantilla todavía está vacía.</div>'}</div><div class="card"><h2>Partidos y reportes oficiales</h2><p class="muted">Cada DT guarda su formación, titulares, suplentes y estadísticas. El resultado solo se publica cuando ambos DT confirman los reportes.</p><div id="dtMatchReportsPanel">Cargando partidos...</div></div><div class="card"><h2>Estado del draft</h2><p>${current()?.id===t.id?'¡Es tu turno!':'Turno actual: '+esc(current()?.name||'Sin definir')}</p></div>`;renderDTMatchReports();}
async function renderDTMatchReports(){
 const el=$('dtMatchReportsPanel');
 if(!el||session?.role!=='dt'||!session.team)return;
 el.innerHTML='<p class="muted">Consultando partidos...</p>';
 try{
  const teamId=session.team;
  const q=await window.nexusSupabase.from('matches').select('*').or('home_team_id.eq.'+teamId+',away_team_id.eq.'+teamId).order('match_date',{ascending:true,nullsFirst:false});
  if(q.error)throw q.error;
  let matches=q.data||[];
  if(matches.length){
   const compIds=[...new Set(matches.map(x=>x.competition_id).filter(Boolean))];
   if(compIds.length){
    const cq=await window.nexusSupabase.from('competitions').select('id,competition_type').in('id',compIds);
    if(cq.error)throw cq.error;
    const relampIds=new Set((cq.data||[]).filter(c=>['night_session','midnight_session'].includes(c.competition_type)).map(c=>c.id));
    matches=matches.filter(m=>!relampIds.has(m.competition_id));
   }
  }
  if(!matches.length){el.innerHTML='<div class="empty">No hay partidos de Liga pendientes de reporte. Los resultados de Relámpagos los registra exclusivamente administración.</div>';return;}
  const ids=matches.map(x=>x.id);
  const playoffMatchIds=matches.map(x=>x.playoff_match_id).filter(Boolean);
  const [pair,playoffQ]=await Promise.all([
    Promise.all([window.nexusSupabase.from('match_team_lineups').select('*').in('match_id',ids),window.nexusSupabase.from('match_team_reports').select('*').in('match_id',ids)]),
    playoffMatchIds.length?window.nexusSupabase.from('playoff_matches').select('id,playoff_id,match_number').in('id',playoffMatchIds):Promise.resolve({data:[],error:null})
  ]);
  if(pair[0].error)throw pair[0].error;
  if(pair[1].error)throw pair[1].error;
  if(playoffQ.error)throw playoffQ.error;
  const playoffGames=playoffQ.data||[],playoffIds=[...new Set(playoffGames.map(x=>x.playoff_id))];
  const playoffTiesQ=playoffIds.length?await window.nexusSupabase.from('league_playoffs').select('id,round_name').in('id',playoffIds):{data:[],error:null};
  if(playoffTiesQ.error)throw playoffTiesQ.error;
  const playoffTies=playoffTiesQ.data||[];
  const lineups=pair[0].data||[],reports=pair[1].data||[],roster=db.players.filter(p=>p.team===teamId);
  for(const report of reports){
   for(const file of (Array.isArray(report.evidence_files)?report.evidence_files:[])){
    if(file.path){
     const signed=await window.nexusSupabase.storage.from('match-evidence').createSignedUrl(file.path,300);
     if(!signed.error)file.signedUrl=signed.data.signedUrl;
    }
   }
  }
  const positions=['PO','DFC','LI','LD','MCD','MC','MCO','MI','MD','DC'];
  el.innerHTML=matches.map(m=>{
   const home=m.home_team_id===teamId,oppId=home?m.away_team_id:m.home_team_id;
   const opp=db.teams.find(t=>t.id===oppId),lineup=lineups.find(x=>x.match_id===m.id&&x.team_id===teamId);
   const own=reports.find(x=>x.match_id===m.id&&x.team_id===teamId),rival=reports.find(x=>x.match_id===m.id&&x.team_id===oppId);
   const saved=Array.isArray(lineup?.slots)?lineup.slots:[],stats=Array.isArray(own?.player_stats)?own.player_stats:[];
   const playoffGame=playoffGames.find(x=>x.id===m.playoff_match_id);
   const playoffTie=playoffGame?playoffTies.find(x=>x.id===playoffGame.playoff_id):null;
   const matchLabel=playoffGame?'Playoffs · '+(playoffTie?.round_name==='quarterfinal'?'Cuartos de final':playoffTie?.round_name==='semifinal'?'Semifinal':'Final BO3')+' · Partido '+playoffGame.match_number:'Partido oficial';
   const locked=m.status==='finished'||own?.status==='confirmed';
   const rows=roster.map((p,i)=>{
    const sl=saved.find(x=>x.player_id===p.id)||{},st=stats.find(x=>x.player_id===p.id)||{};
    const suspended=playerIsSuspended(p),kind=suspended?'none':(sl.slot_type||(i<11?'starter':'none')),pos=sl.position_code||p.pos||'MC';
    const kindOptions=[['none','No convocado'],['starter','Titular'],['substitute','Suplente']].map(x=>'<option value="'+x[0]+'" '+(kind===x[0]?'selected':'')+'>'+x[1]+'</option>').join('');
    const posOptions=positions.map(x=>'<option value="'+x+'" '+(pos===x?'selected':'')+'>'+x+'</option>').join('');
    return '<div class="player"><b>'+esc(p.name)+'</b>'+(suspended?'<small class="pill danger">SANCIONADO</small>':'')+'<select id="ml-slot-'+m.id+'-'+p.id+'" '+(locked?'disabled':'')+'>'+kindOptions+'</select><select id="ml-pos-'+m.id+'-'+p.id+'" '+(locked?'disabled':'')+'>'+posOptions+'</select><label><input id="ml-played-'+m.id+'-'+p.id+'" type="checkbox" style="width:auto" '+((sl.played!==undefined?sl.played:kind==='starter')?'checked':'')+' '+(locked?'disabled':'')+'> Jugó</label><label>Goles <input id="ml-goals-'+m.id+'-'+p.id+'" type="number" min="0" value="'+(Number(st.goals)||0)+'" '+(locked?'disabled':'')+'></label><label>Asist. <input id="ml-assists-'+m.id+'-'+p.id+'" type="number" min="0" value="'+(Number(st.assists)||0)+'" '+(locked?'disabled':'')+'></label><label>Rojas <input id="ml-red-'+m.id+'-'+p.id+'" type="number" min="0" value="'+(Number(st.red_cards)||0)+'" '+(locked?'disabled':'')+'></label><label><input id="ml-mvp-'+m.id+'-'+p.id+'" type="checkbox" style="width:auto" '+(st.mvp?'checked':'')+' '+(locked?'disabled':'')+'> MVP</label></div>';
   }).join('');
   const date=m.match_date?new Intl.DateTimeFormat('es-MX',{timeZone:'America/Mexico_City',dateStyle:'medium',timeStyle:'short'}).format(new Date(m.match_date)):'Fecha pendiente';
   const status='Tu reporte: '+(own?own.status:'pendiente')+' | Rival: '+(rival?rival.status:'pendiente');
   const confirm=(m.status!=='finished'&&own&&own.status!=='disputed'&&rival&&rival.status==='submitted')?'<button class="btn gold" data-match="'+m.id+'" onclick="confirmDTMatchReport(this.dataset.match)">Confirmar reporte rival</button>':'';
   const buttons=!locked?'<button class="btn" data-match="'+m.id+'" onclick="saveDTMatchLineup(this.dataset.match)">Guardar alineación</button><button class="btn primary" data-match="'+m.id+'" onclick="submitDTMatchReport(this.dataset.match)" '+(!lineup?'disabled':'')+'>Enviar mi reporte</button>':(m.status==='finished'?'<span class="pill">Resultado confirmado</span>':'<span class="pill">Tu reporte confirmado · esperando al rival</span>');
   const score=m.status==='finished'?'<p><b>Resultado oficial: '+m.home_goals+' - '+m.away_goals+'</b></p>':'';
   return '<details class="card"><summary><b>'+esc(opp?.name||'Rival')+'</b> · '+esc(matchLabel)+' · '+date+' · '+(m.status==='finished'?'CONFIRMADO':'PENDIENTE')+'</summary><div>'+score+'<p class="muted">'+status+'</p>'+(own?.evidence_files?.length?'<div><b>Pruebas de tu equipo:</b> '+own.evidence_files.map(x=>'<a href="'+esc(x.signedUrl||'')+'" target="_blank" rel="noopener">'+esc(x.name||'Ver evidencia')+'</a>').join(' · ')+'</div>':'')+(rival?.evidence_files?.length?'<div><b>Pruebas del rival:</b> '+rival.evidence_files.map(x=>'<a href="'+esc(x.url)+'" target="_blank" rel="noopener">'+esc(x.name||'Ver evidencia')+'</a>').join(' · ')+'</div>':'')+'<label>Formación <input id="ml-form-'+m.id+'" value="'+esc(lineup?.formation_name||'4-3-3')+'" '+(locked?'disabled':'')+'></label><label>Goles de mi equipo <input id="mr-for-'+m.id+'" type="number" min="0" value="'+(own?.goals_for??0)+'" '+(locked?'disabled':'')+'></label><label>Goles recibidos <input id="mr-against-'+m.id+'" type="number" min="0" value="'+(own?.goals_against??0)+'" '+(locked?'disabled':'')+'></label><label>Pruebas del partido (capturas o PDF, máximo 8 archivos de 15 MB) <input id="mr-files-'+m.id+'" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple '+(locked?'disabled':'')+'></label><h3>Convocatoria y estadísticas</h3>'+rows+buttons+confirm+((!locked&&own&&rival?.status==='submitted')?'<button class="btn danger" data-match="'+m.id+'" onclick="disputeDTMatchReport(this.dataset.match)">Marcar discrepancia</button>':'')+(own?.status==='disputed'?'<div class="notice">Tu acta fue disputada. Corrige el marcador o las estadísticas y vuelve a enviarla.</div>':(rival?.status==='disputed'?'<div class="notice">El acta rival está disputada. El DT que la envió debe corregirla antes de la confirmación.</div>':''))+'</div></details>';
  }).join('');
 }catch(e){console.error(e);el.innerHTML='<div class="notice">No se pudieron cargar los partidos: '+esc(e.message||e)+'</div>';}
}
async function saveDTMatchLineup(matchId){
 if(session?.role!=='dt'||!session.team)return alert('Solo un DT puede guardar alineaciones.');
 const formation=$('ml-form-'+matchId)?.value.trim();if(!formation)return alert('Escribe la formación.');
 const slots=db.players.filter(p=>p.team===session.team).map(p=>({player_id:p.id,position_code:$('ml-pos-'+matchId+'-'+p.id)?.value||p.pos||'MC',slot_type:$('ml-slot-'+matchId+'-'+p.id)?.value||'none',played:!!$('ml-played-'+matchId+'-'+p.id)?.checked})).filter(x=>x.slot_type!=='none');
 if(slots.filter(x=>x.slot_type==='starter').length!==11)return alert('Debes seleccionar exactamente 11 titulares. Puedes añadir suplentes además del once inicial.');
 if(!slots.length)return alert('Selecciona al menos un titular o suplente.');
 try{const r=await window.nexusSupabase.rpc('nexus_save_match_lineup',{p_match_id:matchId,p_formation_name:formation,p_slots:slots});if(r.error)throw r.error;alert('Alineación guardada.');await renderDTMatchReports();}catch(e){alert('No se pudo guardar la alineación: '+(e.message||e));}
}
async function submitDTMatchReport(matchId){
 if(session?.role!=='dt'||!session.team)return alert('Solo un DT puede enviar reportes.');
 const gf=Number($('mr-for-'+matchId)?.value),ga=Number($('mr-against-'+matchId)?.value);
 if(!Number.isInteger(gf)||!Number.isInteger(ga)||gf<0||ga<0)return alert('Marcador inválido.');
 const stats=db.players.filter(p=>p.team===session.team).map(p=>{const kind=$('ml-slot-'+matchId+'-'+p.id)?.value||'none';if(kind==='none'||!$('ml-played-'+matchId+'-'+p.id)?.checked)return null;return{player_id:p.id,goals:Number($('ml-goals-'+matchId+'-'+p.id)?.value)||0,assists:Number($('ml-assists-'+matchId+'-'+p.id)?.value)||0,red_cards:Number($('ml-red-'+matchId+'-'+p.id)?.value)||0,mvp:!!$('ml-mvp-'+matchId+'-'+p.id)?.checked};}).filter(Boolean);
 try{const r=await window.nexusSupabase.rpc('nexus_submit_team_match_report',{p_match_id:matchId,p_goals_for:gf,p_goals_against:ga,p_player_stats:stats});if(r.error)throw r.error;
 const input=$('mr-files-'+matchId),files=Array.from(input?.files||[]);
 if(files.length>8)throw new Error('Puedes adjuntar hasta 8 evidencias.');
 const evidence=[];
 for(const file of files){
  if(!['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type)||file.size>15*1024*1024)throw new Error('Archivo no permitido o mayor de 15 MB: '+file.name);
  const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
  const path=playerSessionId+'/'+matchId+'/'+Date.now()+'-'+crypto.randomUUID()+'-'+safeName;
  const up=await window.nexusSupabase.storage.from('match-evidence').upload(path,file,{contentType:file.type,upsert:false});
  if(up.error)throw up.error;
  evidence.push({path,name:file.name,type:file.type,size:file.size});
 }
 if(evidence.length){const attached=await window.nexusSupabase.rpc('nexus_attach_match_evidence',{p_match_id:matchId,p_files:evidence});if(attached.error)throw attached.error;}
 alert('Reporte enviado'+(evidence.length?' con '+evidence.length+' evidencias':'')+'. Falta la revisión y confirmación del DT rival.');await renderDTMatchReports();}catch(e){alert('No se pudo enviar el reporte: '+(e.message||e));}
}
async function confirmDTMatchReport(matchId){
 if(session?.role!=='dt'||!session.team)return alert('Solo el DT rival puede confirmar.');
 try{const r=await window.nexusSupabase.rpc('nexus_confirm_opponent_match_report',{p_match_id:matchId});if(r.error)throw r.error;if(r.data?.status==='confirmed'){alert('Resultado confirmado por ambos DT; se actualizaron estadísticas y clasificación.');await nexusLoadPublicData();}else{alert('Confirmación guardada. Falta que el otro DT confirme tu reporte.');await renderDTMatchReports();}}catch(e){alert('No se pudo confirmar: '+(e.message||e));}
}
async function disputeDTMatchReport(matchId){
 if(session?.role!=='dt'||!session.team)return alert('Solo los DT participantes pueden disputar un acta.');
 const reason=prompt('Describe la discrepancia que encontraste en el reporte rival:');
 if(reason===null)return;if(!reason.trim())return alert('Escribe el motivo de la discrepancia.');
 try{const r=await window.nexusSupabase.rpc('nexus_dispute_opponent_match_report',{p_match_id:matchId,p_reason:reason.trim()});if(r.error)throw r.error;alert(r.data?.message||'Acta marcada con discrepancia.');await renderDTMatchReports();}catch(e){alert('No se pudo disputar el acta: '+(e.message||e));}
}
function submitDTStats(){alert('Las estadísticas oficiales solo se registran mediante el acta del partido y la confirmación del DT contrario.');}
function refreshTeamOfWeek(round,season){const players=buildAutomaticTeam(round,season),key=w=>w.round===round&&w.season===season,old=db.teamOfWeeks.find(key);if(players.length<11)return;const week={id:old?.id||crypto.randomUUID(),round,season,players,statCount:db.matchStats.filter(x=>x.round===round&&x.season===season).length,date:new Date().toISOString(),automatic:true};if(old)Object.assign(old,week);else db.teamOfWeeks.push(week);log('Equipo de la Semana actualizado · '+round);}
const NEXUS_PUBLIC_VIEWS=['inicio','competiciones','relampagos','jugadores','explorarJugadores','rankingJugadores','perfilPublicoJugador','equipos','mercado','perfilJugador','membresias'];

function nexusBrandLogoSource(){
  return document.querySelector('.home-crest')?.currentSrc||document.querySelector('.home-crest')?.src||'/favicon.svg';
}
function nexusAddBrandCrest(heading,kind){
  if(!heading||heading.querySelector(':scope > .npl-brand-crest'))return;
  const img=document.createElement('img');
  img.className='npl-brand-crest'+(kind?' '+kind:'');
  img.src=nexusBrandLogoSource();
  img.alt='';
  img.setAttribute('aria-hidden','true');
  img.decoding='async';
  heading.prepend(img);
}
function nexusApplySeasonalTheme(){
  try{
    const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const get=k=>parts.find(x=>x.type===k)?.value||'00';
    const today=get('year')+'-'+get('month')+'-'+get('day'),month=Number(get('month')),day=Number(get('day'));
    const monthly={
      1:day<=7?'newyear':'winter',2:'rivalry',3:'spring',4:'road-to-glory',5:'finals',6:'summer-cup',
      7:'summer-cup',8:'new-season',9:day>=10&&day<=20?'mexico':'independence',
      10:'legends',11:'road-to-finals',12:day>=27?'newyear':'christmas'
    };
    let theme=monthly[month]||'classic';
    // El calendario de eventos especiales puede suministrar fechas oficiales futuras.
    // Cada elemento debe tener {type,start,end}; las fechas se expresan como YYYY-MM-DD.
    const events=Array.isArray(window.NEXUS_EVENT_CALENDAR)?window.NEXUS_EVENT_CALENDAR:[];
    const active=events.filter(e=>e&&e.type&&e.start&&e.end&&today>=e.start&&today<=e.end)
      .sort((a,b)=>(Number(b.priority)||0)-(Number(a.priority)||0))[0];
    if(active&&['newyear','winter','valentines','spring','champions-road','champions-final','summer-cup','new-season','halloween','legends','christmas','womens-world-cup','world-cup'].includes(active.type))theme=active.type;
    document.body.classList.remove(...[...document.body.classList].filter(x=>x.startsWith('npl-theme-')));
    document.body.classList.add('npl-theme-'+theme);
    document.body.dataset.nplTheme=theme;
    let layer=document.getElementById('nexusSeasonalAtmosphere');
    if(!layer){layer=document.createElement('div');layer.id='nexusSeasonalAtmosphere';layer.setAttribute('aria-hidden','true');document.body.appendChild(layer);}
    layer.dataset.theme=theme;
  }catch(e){console.warn('NEXUS seasonal theme:',e);}
}
function nexusDecorateInterface(){
  const icons={inicio:'home',competiciones:'league',liga:'league',relampagos:'cup',jugadores:'players',explorarJugadores:'players',rankingJugadores:'league',perfilPublicoJugador:'profile',equipos:'teams',mercado:'market',perfilJugador:'profile',membresias:'membership',ajustes:'settings',miEquipo:'team-panel',bajas:'market'};
  document.querySelectorAll('#nav button[data-view]').forEach(button=>{
    const id=button.dataset.view,icon=icons[id]||'teams';
    if(button.querySelector('.npl-nav-icon'))return;
    const label=button.textContent.trim();
    button.innerHTML='<svg class="npl-nav-icon" aria-hidden="true"><use href="#npl-icon-'+icon+'"></use></svg><span>'+label+'</span>';
  });
  document.querySelectorAll('main .view h1').forEach(heading=>nexusAddBrandCrest(heading,'npl-module-crest'));
  document.querySelectorAll('main .view .card > h2,main .view .home-feature h3,main .view .card > .row > h3').forEach(heading=>nexusAddBrandCrest(heading,'npl-card-crest'));
  nexusApplySeasonalTheme();
}
function nexusRefreshNavGroups(){
  const isAdmin=session?.role==='admin';
  document.querySelectorAll('#nav .nav-group').forEach(group=>{
    if(group.id==='nexusAdminNav'){group.style.display=isAdmin?'':'none';return;}
    if(isAdmin){group.style.display='none';return;}
    const visible=[...group.querySelectorAll('button[data-view]')].some(button=>getComputedStyle(button).display!=='none');
    group.style.display=visible?'':'none';
  });
}

function nexusOpenCompetitionHub(){
  // Visitors and players get the public competition directory; only admins enter the internal league console.
  return show(session?.role==='admin'?'liga':'competiciones');
}
function nexusOpenDraft(){return show('competiciones');}
function nexusOpenPlayerDirectory(){return show('explorarJugadores');}
function nexusOpenAdminPlayers(){
  if(session?.role==='admin')return show('jugadores');
  alert('La administración del registro de jugadores es exclusiva del administrador. Puedes consultar el directorio público.');
  return show('explorarJugadores');
}

function show(id){
  if(id==='draft')id='competiciones';
  const target=document.getElementById(id);
  const role=session?.role;
  let allowed=true;
  const adminOnlyViews=['jugadores','relampagos','nexusAdminEntries','nexusAdminTeams','nexusAdminPlayers','nexusControl'];
  if(role!=='admin'&&adminOnlyViews.includes(id))allowed=false;
  if((role==='visitor'||role==='player')&&!NEXUS_PUBLIC_VIEWS.includes(id))allowed=false;
  if(role==='dt'&&!NEXUS_PUBLIC_VIEWS.includes(id)&&!['miEquipo','bajas'].includes(id))allowed=false;
  if(!target||!target.classList.contains('view')){
    console.warn('NEXUS navigation: destination not found:',id);
    return false;
  }
  if(!allowed){
    console.warn('NEXUS navigation: access denied for current role:',id);
    return false;
  }
  document.querySelectorAll('main .view').forEach(v=>v.classList.toggle('active',v===target));
  if(id==='explorarJugadores')nexusLoadPlayerDirectory();
  if(id==='rankingJugadores')nexusLoadGlobalRanking();
  if(id==='perfilPublicoJugador')nexusRenderPublicPlayerProfile();
  if(id==='perfilJugador'){
    const authStage=target.querySelector('.auth-stage');
    const profilePanel=$('playerProfilePanel');
    const hasPlayerProfile=!!playerSessionId&&['player','dt'].includes(role);
    if(authStage)authStage.style.display=hasPlayerProfile?'none':'';
    if(profilePanel)profilePanel.style.display=hasPlayerProfile?'block':'none';
    if(hasPlayerProfile)renderPlayerProfile();
    else if(role==='visitor')showPlayerAuth('register');
  }
  document.querySelectorAll('#nav button[data-view]').forEach(b=>{
    const active=b.dataset.view===id;
    b.classList.toggle('active',active);
    if(active)b.setAttribute('aria-current','page');
    else b.removeAttribute('aria-current');
  });
  try{renderAll();}catch(error){console.error('NEXUS: error rendering view',id,error);}
  const main=document.querySelector('#appShell main');
  if(main)main.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  const navButton=document.querySelector('#nav button[data-view="'+CSS.escape(id)+'"]');
  if(navButton&&window.matchMedia('(max-width: 760px)').matches)navButton.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'});
  return true;
}
document.querySelectorAll('#nav button[data-view]').forEach(b=>{
  b.type='button';
  b.addEventListener('click',()=>show(b.dataset.view));
});
nexusDecorateInterface();
nexusRefreshNavGroups();
document.querySelectorAll('#nav button[data-view]').forEach(b=>{
  if(b.dataset.view==='inicio')b.setAttribute('aria-current','page');
});
function nexusUpdateMexicoClock(){
  const el=$('nexusMexicoClock');if(!el)return;
  try{el.textContent=new Intl.DateTimeFormat('es-MX',{timeZone:'America/Mexico_City',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date());}
  catch(e){el.textContent='--:--:--';console.warn('No se pudo actualizar el reloj de CDMX:',e);}
}
nexusUpdateMexicoClock();
setInterval(nexusUpdateMexicoClock,1000);
setInterval(()=>{if($('marketStatus'))$('marketStatus').textContent=marketStatusText();},30000);
function publicRegister(){alert('Para que tu inscripción quede guardada y sea visible en todos los dispositivos, crea tu cuenta segura desde Perfil jugador. La inscripción local ya no se acepta.');show('perfilJugador')}

let playerSessionId = null;
async function nexusEnsurePlayerDraftRegistration(profileId){
  if(!profileId)return;
  const [seasons,league]=await Promise.all([window.nexusSupabase.from('seasons').select('id,created_at').eq('status','active').order('created_at',{ascending:false}).limit(30),window.nexusSupabase.from('nexus_league_seasons').select('season_id')]);
  if(seasons.error)throw seasons.error;if(league.error)throw league.error;
  const leagueIds=new Set((league.data||[]).map(x=>x.season_id));const season=(seasons.data||[]).find(x=>!leagueIds.has(x.id));
  if(!season)return;
  const existing=await window.nexusSupabase.from('draft_registrations').select('id').eq('season_id',season.id).eq('profile_id',profileId).maybeSingle();
  if(existing.error)throw existing.error;
  if(!existing.data){const inserted=await window.nexusSupabase.from('draft_registrations').insert({season_id:season.id,profile_id:profileId,status:'registered'});if(inserted.error)throw inserted.error;}
}
async function nexusSyncPlayerMembership(profileId,player){if(!profileId||!player)return;try{const [teamRes,premiumRes]=await Promise.all([window.nexusSupabase.from('team_members').select('team_id,membership_role').eq('profile_id',profileId),window.nexusSupabase.from('player_memberships').select('status,ends_at').eq('profile_id',profileId).eq('status','active').order('created_at',{ascending:false}).limit(1).maybeSingle()]);if(teamRes.error)throw teamRes.error;if(premiumRes.error)throw premiumRes.error;const memberships=teamRes.data||[],playerMembership=memberships.find(x=>x.membership_role==='player'),coachMembership=memberships.find(x=>x.membership_role==='head_coach'||x.membership_role==='co_coach');player.team=playerMembership?.team_id||coachMembership?.team_id||null;player.isHeadCoach=!!coachMembership;player.coachTeamId=coachMembership?.team_id||null;if(playerMembership)player.status='picked';player.membership=premiumRes.data&&(!premiumRes.data.ends_at||new Date(premiumRes.data.ends_at)>new Date())?'premium':'free';}catch(e){console.warn('No se pudo sincronizar membresía del jugador:',e.message||e);}}
function showPlayerAuth(mode){
  const register=mode!=='login';
  const registerScreen=$('playerRegisterScreen'),loginScreen=$('playerLoginScreen');
  if(!registerScreen||!loginScreen)return;
  registerScreen.hidden=!register;
  loginScreen.hidden=register;
  $('playerAuthTitle').textContent=register?'Crea tu cuenta':'Bienvenido de nuevo';
  $('playerAuthSubtitle').textContent=register?'Regístrate como jugador para inscribirte y competir.':'Inicia sesión para entrar a tu perfil y continuar compitiendo.';
  const focusId=register?'playerRegName':'playerLoginName';
  setTimeout(()=>$(focusId)?.focus(),0);
}
async function registerPlayerAccount(){
  const name=$('playerRegName').value.trim(),email=$('playerRegEmail').value.trim(),eaId=$('playerRegId').value.trim();
  const pass=$('playerRegPass').value,pass2=$('playerRegPass2').value;
  if(!name||!email||!pass||!pass2)return alert('Completa gamertag, correo y contraseña.');
  if(pass.length<6)return alert('La contraseña debe tener al menos 6 caracteres.');
  if(pass!==pass2)return alert('Las contraseñas no coinciden.');
  const metadata={gamertag:name,ea_id:eaId||null,primary_position:$('playerRegPos').value,secondary_position:$('playerRegSec').value,jersey_number:$('playerRegNum').value?Number($('playerRegNum').value):null};
  const {data,error}=await window.nexusSupabase.auth.signUp({email,password:pass,options:{data:metadata}});
  if(error)return alert('No se pudo crear la cuenta: '+error.message);
  if(data.session&&data.user){
    const profile={id:data.user.id,gamertag:name,ea_id:eaId||null,primary_position:metadata.primary_position,secondary_position:metadata.secondary_position,jersey_number:metadata.jersey_number,role:'player',coach_approved:false};
    const saved=await window.nexusSupabase.from('profiles').upsert(profile,{onConflict:'id'}).select('*').single();
    if(saved.error)return alert('La cuenta se creó, pero no se pudo guardar el perfil: '+saved.error.message);
        const player=nexusMapPlayer(saved.data);await nexusSyncPlayerMembership(saved.data.id,player);db.players=db.players.filter(p=>p.id!==player.id);db.players.push(player);playerSessionId=player.id;session={role:'player',user:player.name};
    ['playerRegName','playerRegEmail','playerRegId','playerRegPass','playerRegPass2','playerRegNum'].forEach(id=>$(id).value='');save();enterApp('inicio');renderPlayerProfile();
    alert('Cuenta y perfil creados en Supabase.');
  }else{
    show('inicio');
    alert('La cuenta se creó. Revisa tu correo y confirma la dirección. Después inicia sesión con tu correo y contraseña para terminar de crear tu perfil.');
  }
}
async function loginPlayerAccount(){
  const email=$('playerLoginName').value.trim(),pass=$('playerLoginPass').value;
  if(!email||!pass)return alert('Escribe tu correo y contraseña.');
  const {data,error}=await window.nexusSupabase.auth.signInWithPassword({email,password:pass});
  if(error||!data.user)return alert('Correo o contraseña incorrectos: '+(error?.message||''));
  let result=await window.nexusSupabase.from('profiles').select('*').eq('id',data.user.id).maybeSingle();
  if(result.error)return alert('No se pudo consultar tu perfil: '+result.error.message);
  if(!result.data){
    const meta=data.user.user_metadata||{};
    if(!meta.gamertag)return alert('Tu cuenta no tiene un gamertag registrado. Contacta con administración.');
    result=await window.nexusSupabase.from('profiles').insert({id:data.user.id,gamertag:meta.gamertag,ea_id:meta.ea_id||null,primary_position:meta.primary_position||null,secondary_position:meta.secondary_position||null,jersey_number:meta.jersey_number??null,role:'player',coach_approved:false}).select('*').single();
    if(result.error)return alert('No se pudo completar tu perfil: '+result.error.message);
  }
    const player=nexusMapPlayer(result.data);await nexusSyncPlayerMembership(result.data.id,player);db.players=db.players.filter(p=>p.id!==player.id);db.players.push(player);playerSessionId=player.id;session=player.isHeadCoach?{role:'dt',user:player.name,team:player.coachTeamId}:{role:'player',user:player.name};$('playerLoginPass').value='';if(player.isHeadCoach)await nexusLoadMyTeamData();enterApp('inicio');renderPlayerProfile();
}

let nexusViewedPlayerId=null;
window.nexusPublicDirectoryRows=[];
function nexusOpenPublicPlayer(id){nexusViewedPlayerId=id;show('perfilPublicoJugador');}
async function nexusLoadOwnGlobalRank(profileId){
 const el=$('nexusMyGlobalRank');if(!el)return;
 try{
  const [players,stats]=await Promise.all([window.nexusSupabase.from('public_player_directory').select('id').limit(500),window.nexusSupabase.from('player_match_stats').select('player_id,goals,assists,mvp,clean_sheets_gk,clean_sheets_def').limit(10000)]);
  if(players.error)throw players.error;if(stats.error)throw stats.error;
  const scores=new Map();(stats.data||[]).forEach(s=>{const v=scores.get(s.player_id)||0;scores.set(s.player_id,v+(Number(s.goals)||0)*5+(Number(s.assists)||0)*3+(s.mvp?8:0)+((Number(s.clean_sheets_gk)||0)+(Number(s.clean_sheets_def)||0))*4);});
  const ordered=(players.data||[]).map(p=>({id:p.id,points:scores.get(p.id)||0})).sort((a,b)=>b.points-a.points);let rank=0,last=null;ordered.forEach((p,i)=>{if(p.points!==last)rank=i+1;last=p.points;if(p.id===profileId)el.textContent='#'+rank;});if(!ordered.some(p=>p.id===profileId))el.textContent='—';
 }catch(e){el.textContent='—';console.warn('NEXUS global rank:',e.message||e);}
}

async function nexusLoadPlayerDirectory(){
 const box=$('nexusPlayerDirectoryList');if(!box)return;
 box.innerHTML='<div class="empty">Cargando jugadores registrados…</div>';
 try{
  const r=await window.nexusSupabase.from('public_player_directory').select('id,gamertag,primary_position,secondary_position,jersey_number,team_id,team_name,team_badge_url,membership_role,avatar_url').order('gamertag',{ascending:true}).limit(500);
  if(r.error)throw r.error;window.nexusPublicDirectoryRows=r.data||[];nexusRenderPlayerDirectory();
 }catch(e){box.innerHTML='<div class="empty">No se pudo cargar el directorio: '+esc(e.message||e)+'</div>';}
}
function nexusRenderPlayerDirectory(){
 const box=$('nexusPlayerDirectoryList');if(!box)return;
 const q=($('nexusPlayerDirectorySearch')?.value||'').trim().toLocaleLowerCase('es-MX');
 const pos=$('nexusPlayerDirectoryPosition')?.value||'';
 const rows=(window.nexusPublicDirectoryRows||[]).filter(p=>(!q||[p.gamertag,p.team_name,p.primary_position,p.secondary_position].some(v=>String(v||'').toLocaleLowerCase('es-MX').includes(q)))&&(!pos||p.primary_position===pos));
 box.innerHTML=rows.map(p=>'<article class="nexus-directory-card"><div class="nexus-directory-avatar">'+(p.avatar_url?'<img src="'+esc(p.avatar_url)+'" alt="Foto de '+esc(p.gamertag)+'">':'⚽')+'</div><div class="nexus-directory-info"><b>'+esc(p.gamertag)+'</b><small>'+esc(p.primary_position||'Posición por definir')+(p.secondary_position?' · '+esc(p.secondary_position):'')+'</small><small>'+esc(p.team_name||'Agente libre')+'</small></div><button class="btn small" type="button" onclick="nexusOpenPublicPlayer(\''+p.id+'\')">Ver perfil</button></article>').join('')||'<div class="empty">No hay jugadores que coincidan con tu búsqueda.</div>';
 const status=$('nexusPlayerDirectoryStatus');if(status)status.textContent=rows.length+' jugadores encontrados';
}
async function nexusLoadGlobalRanking(){
 const box=$('nexusGlobalRankingList');if(!box)return;
 box.innerHTML='<div class="empty">Calculando clasificación con estadísticas oficiales…</div>';
 try{
  const [players,stats]=await Promise.all([
   window.nexusSupabase.from('public_player_directory').select('id,gamertag,primary_position,team_name,avatar_url').order('gamertag',{ascending:true}).limit(500),
   window.nexusSupabase.from('player_match_stats').select('player_id,goals,assists,mvp,clean_sheets_gk,clean_sheets_def').limit(10000)
  ]);
  if(players.error)throw players.error;if(stats.error)throw stats.error;
  const totals=new Map();
  (stats.data||[]).forEach(s=>{const t=totals.get(s.player_id)||{points:0,goals:0,assists:0,mvp:0,clean:0,matches:0};const goals=Number(s.goals)||0,assists=Number(s.assists)||0,clean=(Number(s.clean_sheets_gk)||0)+(Number(s.clean_sheets_def)||0);t.goals+=goals;t.assists+=assists;t.mvp+=s.mvp?1:0;t.clean+=clean;t.matches++;t.points+=goals*5+assists*3+(s.mvp?8:0)+clean*4;totals.set(s.player_id,t);});
  const rows=(players.data||[]).map(p=>({...p,...(totals.get(p.id)||{points:0,goals:0,assists:0,mvp:0,clean:0,matches:0})})).sort((a,b)=>b.points-a.points||a.gamertag.localeCompare(b.gamertag,'es'));
  let rank=0,last=null;
  box.innerHTML=rows.map((p,i)=>{if(p.points!==last)rank=i+1;last=p.points;return '<div class="nexus-ranking-row"><strong class="nexus-ranking-position">#'+rank+'</strong><div class="nexus-directory-avatar small">'+(p.avatar_url?'<img src="'+esc(p.avatar_url)+'" alt="">':'⚽')+'</div><div class="nexus-directory-info"><b><button class="nexus-text-link" type="button" onclick="nexusOpenPublicPlayer(\''+p.id+'\')">'+esc(p.gamertag)+'</button></b><small>'+esc(p.primary_position||'—')+' · '+esc(p.team_name||'Agente libre')+'</small><small>'+p.matches+' partidos · '+p.goals+' G · '+p.assists+' A</small></div><strong class="nexus-ranking-points">'+p.points.toLocaleString('es-MX')+' pts</strong></div>';}).join('')||'<div class="empty">Todavía no hay jugadores registrados.</div>';
  const note=$('nexusRankingNote');if(note)note.textContent='Clasificación global acumulada · '+rows.length+' jugadores · puntos calculados con goles (5), asistencias (3), MVP (8) y porterías imbatidas (4). Los jugadores sin estadísticas oficiales aparecen con 0 puntos.';
 }catch(e){box.innerHTML='<div class="empty">No se pudo generar el ranking: '+esc(e.message||e)+'</div>';}
}
async function nexusRenderPublicPlayerProfile(){
 const box=$('nexusPublicPlayerProfile');if(!box||!nexusViewedPlayerId)return;
 box.innerHTML='<div class="empty">Cargando perfil del jugador…</div>';
 try{
  const [pr,st,followers,following]=await Promise.all([
   window.nexusSupabase.from('public_player_directory').select('id,gamertag,primary_position,secondary_position,jersey_number,team_name,avatar_url').eq('id',nexusViewedPlayerId).maybeSingle(),
   window.nexusSupabase.from('player_match_stats').select('goals,assists,mvp,clean_sheets_gk,clean_sheets_def').eq('player_id',nexusViewedPlayerId).limit(10000),
   window.nexusSupabase.from('player_follows').select('follower_id',{count:'exact',head:true}).eq('followed_id',nexusViewedPlayerId),
   window.nexusSupabase.from('player_follows').select('followed_id',{count:'exact',head:true}).eq('follower_id',nexusViewedPlayerId)
  ]);
  if(pr.error)throw pr.error;if(st.error)throw st.error;if(followers.error)throw followers.error;if(following.error)throw following.error;if(!pr.data)throw new Error('Este perfil no está disponible.');
  const p=pr.data,me=playerSessionId,own=!!me&&me===p.id;let isFollowing=false;
  if(me&&!own){const rel=await window.nexusSupabase.from('player_follows').select('follower_id').eq('follower_id',me).eq('followed_id',p.id).maybeSingle();if(rel.error)throw rel.error;isFollowing=!!rel.data;}
  const totals=(st.data||[]).reduce((a,x)=>({matches:a.matches+1,goals:a.goals+(Number(x.goals)||0),assists:a.assists+(Number(x.assists)||0),mvp:a.mvp+(x.mvp?1:0),clean:a.clean+(Number(x.clean_sheets_gk)||0)+(Number(x.clean_sheets_def)||0)}),{matches:0,goals:0,assists:0,mvp:0,clean:0});
  const points=totals.goals*5+totals.assists*3+totals.mvp*8+totals.clean*4;
  const followButton=!me?'<p class="muted">Inicia sesión como jugador para seguir este perfil.</p>':own?'<span class="pill">Este es tu perfil</span>':'<button class="btn '+(isFollowing?'':'primary')+'" type="button" onclick="nexusToggleFollow(\''+p.id+'\','+(isFollowing?'false':'true')+')">'+(isFollowing?'Dejar de seguir':'Seguir jugador')+'</button>';
  box.innerHTML='<section class="nexus-player-hero"><div class="nexus-player-identity"><div class="nexus-player-photo-wrap">'+(p.avatar_url?'<img class="nexus-player-photo" src="'+esc(p.avatar_url)+'" alt="Foto de '+esc(p.gamertag)+'">':'<span class="nexus-player-photo-fallback">⚽</span>')+'</div><div class="nexus-player-nameblock"><div class="nexus-player-kicker">NEXUS PLAYER PROFILE · '+esc(p.primary_position||'—')+'</div><h2>'+esc(p.gamertag)+'</h2><div class="nexus-player-meta"><span>'+esc(p.secondary_position||'Sin segunda posición')+'</span><span>🛡️ '+esc(p.team_name||'Agente libre')+'</span><span>'+(p.jersey_number?'#'+p.jersey_number:'Dorsal por definir')+'</span></div></div></div><div class="actions">'+followButton+'<button class="btn" type="button" onclick="show(\'explorarJugadores\')">Volver a jugadores</button></div></section><section class="nexus-social-stats"><div><strong>'+points+'</strong><span>Puntos</span></div><div><strong>'+totals.matches+'</strong><span>Partidos</span></div><div><strong>'+(followers.count||0)+'</strong><span>Seguidores</span></div><div><strong>'+(following.count||0)+'</strong><span>Siguiendo</span></div></section><section class="nexus-career-card"><h3>Estadísticas oficiales</h3><div class="nexus-career-grid"><div><strong>'+totals.goals+'</strong><span>Goles</span></div><div><strong>'+totals.assists+'</strong><span>Asistencias</span></div><div><strong>'+totals.mvp+'</strong><span>MVP</span></div><div><strong>'+totals.clean+'</strong><span>Porterías imbatidas</span></div></div></section>';
 }catch(e){box.innerHTML='<div class="empty">No se pudo abrir el perfil: '+esc(e.message||e)+'</div>';}
}
async function nexusToggleFollow(targetId,follow){
 if(!playerSessionId)return alert('Inicia sesión como jugador para seguir a otros perfiles.');
 if(targetId===playerSessionId)return;
 try{
  const r=follow?await window.nexusSupabase.from('player_follows').insert({follower_id:playerSessionId,followed_id:targetId}):await window.nexusSupabase.from('player_follows').delete().eq('follower_id',playerSessionId).eq('followed_id',targetId);
  if(r.error)throw r.error;await nexusRenderPublicPlayerProfile();
  if($('perfilJugador')?.classList.contains('active'))await nexusLoadPlayerSocialCounts(playerSessionId);
  alert(follow?'Ahora sigues a este jugador.':'Has dejado de seguir a este jugador.');
 }catch(e){alert('No se pudo actualizar el seguimiento: '+(e.message||e));}
}

function nexusToggleProfileEdit(){
  const editor=$('nexusProfileEdit');
  if(!editor||!playerSessionId)return;
  const opening=editor.style.display!=='block';
  editor.hidden=false;
  editor.style.display=opening?'block':'none';
  if(opening)editor.scrollIntoView({behavior:'smooth',block:'start'});
}
function nexusCountryFlag(country){
  const key=String(country||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  const countries={mexico:'MX','estados unidos':'US',eeuu:'US',usa:'US',canada:'CA',argentina:'AR',brasil:'BR',brazil:'BR',uruguay:'UY',chile:'CL',colombia:'CO',peru:'PE',ecuador:'EC',paraguay:'PY',bolivia:'BO',venezuela:'VE','costa rica':'CR',panama:'PA',guatemala:'GT',honduras:'HN','el salvador':'SV',nicaragua:'NI',cuba:'CU','republica dominicana':'DO',jamaica:'JM',haiti:'HT',espana:'ES',francia:'FR',alemania:'DE',italia:'IT',portugal:'PT',inglaterra:'GB','reino unido':'GB','paises bajos':'NL',holanda:'NL',belgica:'BE',suiza:'CH',austria:'AT',croacia:'HR',serbia:'RS',polonia:'PL',ucrania:'UA',rusia:'RU',turquia:'TR',grecia:'GR',dinamarca:'DK',suecia:'SE',noruega:'NO',finlandia:'FI',marruecos:'MA',senegal:'SN',nigeria:'NG',camerun:'CM',ghana:'GH','costa de marfil':'CI',egipto:'EG',japon:'JP','corea del sur':'KR',china:'CN',australia:'AU','nueva zelanda':'NZ'};
  const code=countries[key];
  return code?String.fromCodePoint(...[...code].map(ch=>127397+ch.charCodeAt(0))):'🌎';
}
function renderPlayerProfile(){
  const panel=$('playerProfilePanel');if(!panel)return;
  const p=db.players.find(x=>x.id===playerSessionId);
  if(!playerSessionId){panel.style.display='none';return;}
  if(!p){panel.style.display='block';panel.innerHTML='<h2>Perfil no disponible</h2><p class="muted">Tu perfil no está disponible en este momento.</p>';return;}
  panel.style.display='block';
  const honors=(db.leagueAwards||[]).filter(a=>a.type==='player'&&(a.personId===p.id||(!a.personId&&String(a.person||a.name).toLowerCase()===p.name.toLowerCase())));
  const stats=(db.matchStats||[]).filter(x=>x.playerId===p.id);
  const totals=stats.reduce((t,x)=>({matches:t.matches+1,goals:t.goals+(Number(x.goals)||0),assists:t.assists+(Number(x.assists)||0),mvp:t.mvp+(x.mvp?1:0),clean:t.clean+(Number(x.cleanSheets)||0)}),{matches:0,goals:0,assists:0,mvp:0,clean:0});
  const points=totals.goals*5+totals.assists*3+totals.mvp*8+totals.clean*4;
  const scores=db.players.map(player=>{const rows=(db.matchStats||[]).filter(x=>x.playerId===player.id);return{id:player.id,points:rows.reduce((n,x)=>n+(Number(x.goals)||0)*5+(Number(x.assists)||0)*3+(x.mvp?8:0)+(Number(x.cleanSheets)||0)*4,0)}}).sort((a,b)=>b.points-a.points);
  const rank='—';
  const premium=p.membership==='premium',teamName=db.teams.find(t=>t.id===p.team)?.name||'Agente libre';
  const trophyMarkup=honors.length?honors.slice().reverse().map(a=>'<article class="nexus-career-trophy"><span>🏆</span><div><b>'+esc(a.award)+'</b><small>'+esc(a.season||'Temporada sin indicar')+(a.detail?' · '+esc(a.detail):'')+'</small>'+(a.teamName?'<small>'+esc(a.teamName)+'</small>':'')+'</div></article>').join(''):'<div class="empty">Tu vitrina se llenará con campeonatos, premios y reconocimientos oficiales.</div>';
  panel.innerHTML=`
  <section class="nexus-player-hero">
    <div class="nexus-player-identity">
      <div class="nexus-player-photo-wrap"><img class="nexus-player-photo" src="${esc(p.avatarUrl||'')}" alt="Foto de ${esc(p.name)}" onerror="this.style.display='none'"><span class="nexus-player-photo-fallback" ${p.avatarUrl?'hidden':''}>⚽</span><label class="nexus-photo-edit" for="playerAvatarFile" title="Cambiar foto">✎</label><input id="playerAvatarFile" type="file" accept="image/png,image/jpeg,image/webp" hidden onchange="uploadPlayerAvatar()"></div>
      <div class="nexus-player-nameblock"><div class="nexus-player-kicker">NEXUS PLAYER CARD · ${esc(p.pos)} ${p.num!=='—'?'· #'+esc(p.num):''}</div><h2>${esc(p.name)}</h2><div class="nexus-player-meta"><span>${nexusCountryFlag(p.nationality)} ${esc(p.nationality||'Nacionalidad por definir')}</span><span>🎮 ${esc(p.platform||'Clubes Pro')}</span><span>🛡️ ${esc(teamName)}</span></div><div class="nexus-player-badges"><span class="pill ${p.status==='picked'?'gold':''}">${p.status==='picked'?'Fichado':p.status==='free'?'Agente libre':'Disponible'}</span><span class="pill ${premium?'gold':''}">${premium?'NEXUS PREMIUM':'NEXUS FREE'}</span></div></div>
    </div>
    <button class="btn small nexus-edit-toggle" type="button" onclick="nexusToggleProfileEdit()">Editar perfil</button>
  </section>
  <section class="nexus-social-stats">
    <div><strong>${points.toLocaleString('es-MX')}</strong><span>Puntos de clasificación</span></div>
    <div><strong id="nexusMyGlobalRank">—</strong><span>Ranking global</span><small><button class="nexus-text-link" type="button" onclick="show(&quot;rankingJugadores&quot;)">Ver clasificación</button></small></div>
    <div><strong id="nexusFollowerCount">—</strong><span>Seguidores</span></div>
    <div><strong id="nexusFollowingCount">—</strong><span>Siguiendo</span></div>
  </section>
  <section class="nexus-career-card"><div class="nexus-section-heading"><div><span class="nexus-player-kicker">TRAYECTORIA COMPETITIVA</span><h3>Carrera</h3></div><span class="nexus-season-tag">${esc(db.settings.currentSeason||'NEXUS')}</span></div>
    <div class="nexus-career-tabs"><span class="active">Clubes Pro</span><span>Estadísticas</span><span>Palmarés</span></div>
    <div class="nexus-career-grid">
      <div><strong>${honors.filter(a=>/campe|título|champion/i.test(a.award||'')).length}</strong><span>Títulos</span></div>
      <div><strong>${totals.matches}</strong><span>Partidos</span></div>
      <div><strong>${totals.goals}</strong><span>Goles</span></div>
      <div><strong>${totals.assists}</strong><span>Asistencias</span></div>
      <div><strong>${totals.mvp}</strong><span>MVP</span></div>
      <div><strong>${totals.clean}</strong><span>Porterías imbatidas</span></div>
    </div>
  </section>
  <section class="nexus-profile-section"><div class="nexus-section-heading"><div><span class="nexus-player-kicker">HISTORIAL Y DISTINCIONES</span><h3>Vitrina de trofeos</h3></div><span class="trophy-count">${honors.length} reconocimientos</span></div><div class="nexus-trophy-grid">${trophyMarkup}</div></section>
  <section class="nexus-profile-section" id="nexusProfileEdit" hidden><div class="nexus-section-heading"><div><span class="nexus-player-kicker">PERSONALIZA TU IDENTIDAD</span><h3>Datos del jugador</h3></div></div>
    <div class="formgrid">
      <div class="wide"><label>Gamertag</label><input id="myPlayerName" value="${esc(p.name)}" maxlength="60"></div>
      <div class="wide"><label>Nacionalidad (país)</label><input id="myPlayerNationality" value="${esc(p.nationality||'')}" maxlength="80" placeholder="Ej. México"></div>
      <div><label>Plataforma</label><select id="myPlayerPlatform"><option ${(p.platform||'Xbox')==='Xbox'?'selected':''}>Xbox</option><option ${p.platform==='PlayStation'?'selected':''}>PlayStation</option><option ${p.platform==='PC'?'selected':''}>PC</option></select></div>
      <div><label>ID de jugador / EA ID</label><input id="myPlayerId" value="${esc(p.psn||'')}"></div>
      <div><label>Posición principal</label><select id="myPlayerPos">${['PO','DFC','LI','LD','MCD','MC','MCO','MI','MD','DC'].map(v=>'<option '+(p.pos===v?'selected':'')+'>'+v+'</option>').join('')}</select></div>
      <div><label>Posición secundaria</label><select id="myPlayerSec"><option value="">Ninguna</option>${['PO','DFC','LI','LD','MCD','MC','MCO','MI','MD','DC'].map(v=>'<option '+(p.secondary===v?'selected':'')+'>'+v+'</option>').join('')}</select></div>
      <div><label>Dorsal preferido</label><input id="myPlayerNum" type="number" min="0" max="99" value="${esc(p.num==='—'?'':p.num)}"></div>
      <div class="wide"><button class="btn primary" type="button" onclick="savePlayerProfile()">Guardar cambios</button></div>
    </div>
  </section>
  ${p.isHeadCoach?'<div class="notice">También eres DT principal de '+esc(db.teams.find(t=>t.id===p.coachTeamId)?.name||'tu equipo')+'.</div>':!p.team?'<section class="nexus-profile-section"><div class="eyebrow">CREA TU CLUB</div><h3>Conviértete en DT</h3><p class="muted">Crea tu equipo para asumir el cargo de DT principal.</p><div class="formgrid"><div class="wide"><label>Nombre del equipo</label><input id="selfTeamName" maxlength="60" placeholder="Nombre de tu club"></div><div class="wide"><label>Escudo del equipo (opcional)</label><input id="selfTeamBadge" type="file" accept="image/png,image/jpeg,image/webp"></div><div class="wide"><button class="btn primary" onclick="createTeamFromPlayer()">Crear equipo y convertirme en DT</button></div></div></section>':''}
  <section class="nexus-profile-section"><div class="nexus-section-heading"><h3>Membresía</h3></div><p>${premium?'Tienes NEXUS PREMIUM activo.':'Tienes NEXUS FREE.'}</p>${premium?'<button class="btn" onclick="cancelPremiumMembership()">Cancelar Premium</button>':'<button class="btn primary" onclick="requestPremiumMembership()">Pasar a Premium · $99 MXN/mes</button>'}${p.status==='picked'?' <button class="btn danger" onclick="requestTeamExit()">Solicitar salida del equipo</button>':''} <button class="btn" onclick="playerLogout()">Cerrar sesión</button></section>`;
  nexusLoadPlayerSocialCounts(p.id);
  nexusLoadOwnGlobalRank(p.id);
}
async function nexusLoadPlayerSocialCounts(profileId){
  try{
    const [followers,following]=await Promise.all([
      window.nexusSupabase.from('player_follows').select('follower_id',{count:'exact',head:true}).eq('followed_id',profileId),
      window.nexusSupabase.from('player_follows').select('followed_id',{count:'exact',head:true}).eq('follower_id',profileId)
    ]);
    if(followers.error||following.error)throw followers.error||following.error;
    const f=$('nexusFollowerCount'),g=$('nexusFollowingCount');
    if(f)f.textContent=String(followers.count||0);if(g)g.textContent=String(following.count||0);
  }catch(e){const f=$('nexusFollowerCount'),g=$('nexusFollowingCount');if(f)f.textContent='0';if(g)g.textContent='0';console.info('NEXUS social counts pending migration:',e.message||e);}
}
async function uploadPlayerAvatar(){
  const p=db.players.find(x=>x.id===playerSessionId),file=$('playerAvatarFile')?.files?.[0];
  if(!p||!file)return alert('Selecciona primero una imagen.');
  if(!['image/png','image/jpeg','image/webp'].includes(file.type))return alert('Usa una imagen PNG, JPG o WEBP.');
  if(file.size>3*1024*1024)return alert('La foto debe pesar máximo 3 MB.');
  const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
  const path=playerSessionId+'/'+crypto.randomUUID()+'.'+ext;
  try{
    const up=await window.nexusSupabase.storage.from('player-avatars').upload(path,file,{upsert:false,contentType:file.type,cacheControl:'3600'});
    if(up.error)throw up.error;
    const url=window.nexusSupabase.storage.from('player-avatars').getPublicUrl(path).data.publicUrl;
    const saved=await window.nexusSupabase.rpc('set_player_avatar_url',{p_avatar_url:url});
    if(saved.error)throw saved.error;
    p.avatarUrl=saved.data;renderPlayerProfile();nexusRenderHeaderAccount();
    alert('Foto de perfil actualizada.');
  }catch(e){console.error('NEXUS avatar:',e);alert('No se pudo guardar la foto: '+(e.message||e));}
}
async function savePlayerProfile(){
  const p=db.players.find(x=>x.id===playerSessionId);if(!p)return;
  const name=$('myPlayerName').value.trim(),psn=$('myPlayerId').value.trim();
  const nationality=$('myPlayerNationality').value.trim(),platform=$('myPlayerPlatform').value;
  const primary=$('myPlayerPos').value,secondary=$('myPlayerSec').value;
  const rawNumber=$('myPlayerNum').value.trim();
  const jerseyNumber=rawNumber===''?null:Number(rawNumber);
  if(!name)return alert('El gamertag es obligatorio.');
  if(name.length>60)return alert('El gamertag no puede superar 60 caracteres.');
  if(rawNumber!==''&&(!Number.isInteger(jerseyNumber)||jerseyNumber<0||jerseyNumber>99))return alert('El dorsal debe ser un número entero entre 0 y 99.');
  if(db.players.some(x=>x.id!==p.id&&(x.name.toLowerCase()===name.toLowerCase()||(psn&&String(x.psn||'').toLowerCase()===psn.toLowerCase()))))return alert('Ese gamertag o ID ya está en uso.');
  try{
    const saved=await window.nexusSupabase.from('profiles').update({
      gamertag:name,
      ea_id:psn||null,
      nationality:nationality||null,
      platform:platform||'Xbox',
      primary_position:primary,
      secondary_position:secondary||null,
      jersey_number:jerseyNumber
    }).eq('id',p.id).select('id').maybeSingle();
    if(saved.error)throw saved.error;
    if(!saved.data)throw new Error('No se pudo guardar el perfil. Verifica que sigues conectado con tu cuenta.');
    p.name=name;p.psn=psn;p.nationality=nationality;p.platform=platform;p.pos=primary;p.secondary=secondary;p.num=jerseyNumber??'—';
    if(session&&['player','dt'].includes(session.role))session.user=name;
    log('Perfil actualizado en Supabase: '+name);save();renderPlayerProfile();
    if(session?.role==='dt')renderMyTeam();
    alert('Tu perfil fue guardado correctamente en tu cuenta NEXUS.');
  }catch(e){
    console.error('NEXUS profile update:',e);
    alert('No se pudieron guardar los cambios: '+(e.message||e));
  }
}
async function withdrawFromProfile(){const p=db.players.find(x=>x.id===playerSessionId);if(!p)return;if(p.status==='picked')return alert('Para salir de tu equipo usa Solicitar salida del equipo.');if(p.membership!=='premium'&&!isMidMarketOpen())return alert('Con NEXUS FREE solo puedes darte de baja durante el mercado oficial de mitad de temporada.');if(!confirm('¿Confirmas que deseas retirar tu inscripción?'))return;try{const seasonId=await nexusGetActiveSeasonId();if(seasonId){const {error}=await window.nexusSupabase.from('draft_registrations').update({status:'withdrawn'}).eq('season_id',seasonId).eq('profile_id',p.id).eq('status','registered');if(error)throw error;}db.players=db.players.filter(x=>x.id!==p.id);db.playerAccounts=db.playerAccounts.filter(x=>x.id!==p.id);db.withdrawals.unshift({name:p.name,psn:p.psn||'',date:new Date().toLocaleString(),by:'Jugador desde su perfil'});log('Baja desde perfil: '+p.name);playerSessionId=null;save();alert('Tu inscripción fue retirada en Supabase.');}catch(e){alert('No se pudo retirar la inscripción: '+(e.message||e));}}
async function requestTeamExit(){const p=db.players.find(x=>x.id===playerSessionId);if(!p||p.status!=='picked')return;if(p.membership!=='premium'&&!isMidMarketOpen())return alert('NEXUS FREE solo puede salir durante el mercado oficial de mitad de temporada.');if(!confirm('¿Confirmas que deseas salir de tu equipo?'))return;try{const {error}=await window.nexusSupabase.from('team_members').delete().eq('profile_id',p.id).eq('membership_role','player');if(error)throw error;p.team=null;p.status='free';db.moves.unshift({player:p.name,team:'Agentes libres',type:'Salida voluntaria · '+(p.membership==='premium'?'Premium':'Free'),date:new Date().toLocaleString()});log('Salida voluntaria registrada en Supabase: '+p.name);save();alert('Tu salida del equipo fue guardada en Supabase.');}catch(e){alert('No se pudo registrar la salida: '+(e.message||e));}}
async function requestPremiumMembership(){const p=db.players.find(x=>x.id===playerSessionId);if(!p)return alert('Inicia sesión con tu perfil de jugador para solicitar Premium.');try{const {data,error}=await window.nexusSupabase.rpc('nexus_request_premium');if(error)throw error;alert('Solicitud de NEXUS PREMIUM registrada con estado PENDIENTE. El plan cuesta $99 MXN al mes. No se realizó ningún cobro ni se activaron beneficios. La activación requiere confirmar el pago.');}catch(e){alert('No se pudo registrar la solicitud: '+(e.message||e));}}
async function cancelPremiumMembership(){const p=db.players.find(x=>x.id===playerSessionId);if(!p)return;if(!confirm('¿Cancelar tu solicitud o membresía NEXUS PREMIUM?'))return;try{const {error}=await window.nexusSupabase.from('player_memberships').update({status:'cancelled'}).eq('profile_id',p.id).in('status',['pending','active']);if(error)throw error;p.membership='free';p.premiumSince=null;db.subscriptions=db.subscriptions.filter(x=>x.playerId!==p.id);save();alert('La solicitud o membresía fue cancelada en Supabase.');}catch(e){alert('No se pudo cancelar: '+(e.message||e));}}

async function createTeamFromPlayer(){
  const p=db.players.find(x=>x.id===playerSessionId);if(!p||!session||!['player','dt'].includes(session.role))return alert('Inicia sesión con tu cuenta de jugador.');
  const name=$('selfTeamName')?.value.trim();if(!name)return alert('Escribe el nombre de tu equipo.');
  if(p.isHeadCoach)return alert('Ya eres DT principal de un equipo.');
  let badgeUrl=null,uploadedPath=null;const file=$('selfTeamBadge')?.files?.[0];
  try{
    if(file){if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw new Error('El escudo debe ser PNG, JPG o WEBP.');if(file.size>2*1024*1024)throw new Error('El escudo debe pesar máximo 2 MB.');const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';uploadedPath=playerSessionId+'/'+crypto.randomUUID()+'.'+ext;const up=await window.nexusSupabase.storage.from('team-badges').upload(uploadedPath,file,{upsert:false,contentType:file.type});if(up.error)throw up.error;badgeUrl=window.nexusSupabase.storage.from('team-badges').getPublicUrl(uploadedPath).data.publicUrl;}
    const {data:teamId,error}=await window.nexusSupabase.rpc('nexus_create_team',{p_name:name,p_badge_url:badgeUrl});if(error)throw error;
    const teamRes=await window.nexusSupabase.from('teams').select('*').eq('id',teamId).single();if(teamRes.error)throw teamRes.error;
    const team=nexusMapTeam(teamRes.data,db.teams.length);team.coach=p.name;db.teams.push(team);p.team=teamId;p.coachTeamId=teamId;p.isHeadCoach=true;session={role:'dt',user:p.name,team:teamId};
    log(p.name+' creó el equipo '+name+' y recibió el cargo de DT principal.');save();applyPermissions();await nexusLoadMyTeamData();renderAll();show('miEquipo');renderPlayerProfile();alert('¡Equipo creado! Tu cuenta sigue siendo de jugador y ya tienes permisos de DT. El equipo quedó PENDIENTE de aprobación de NEXUS antes de competir.');
  }catch(e){if(uploadedPath)await window.nexusSupabase.storage.from('team-badges').remove([uploadedPath]);console.error('NEXUS create team:',e);alert('No se pudo crear el equipo: '+(e.message||e));}
}
async function nexusLoadMyTeamData(){if(session?.role!=='dt'||!session.team)return;try{const [teamRes,membersRes]=await Promise.all([window.nexusSupabase.from('teams').select('*').eq('id',session.team).single(),window.nexusSupabase.from('team_members').select('*').eq('team_id',session.team)]);if(teamRes.error)throw teamRes.error;if(membersRes.error)throw membersRes.error;const ids=(membersRes.data||[]).map(m=>m.profile_id);const prof=ids.length?await window.nexusSupabase.from('profiles').select('*').in('id',ids):{data:[],error:null};if(prof.error)throw prof.error;const team=nexusMapTeam(teamRes.data,0);team.coach=session.user;team.approvalStatus=teamRes.data.approval_status||'approved';const old=db.teams.findIndex(t=>t.id===team.id);if(old>=0)db.teams[old]=team;else db.teams.push(team);for(const row of (prof.data||[])){const pl=nexusMapPlayer(row);const membership=(membersRes.data||[]).find(m=>m.profile_id===row.id);if(membership?.membership_role==='player'){pl.team=team.id;pl.status='picked';}if(membership?.membership_role==='head_coach')pl.isHeadCoach=true;const ix=db.players.findIndex(x=>x.id===pl.id);if(ix>=0)db.players[ix]=pl;else db.players.push(pl);}renderMyTeam();}catch(e){console.warn('No se pudo cargar el equipo del DT:',e.message||e);}}
function playerLogout(){playerSessionId=null;renderPlayerProfile();}

function addPlayer(){return alert('Los perfiles de jugadores ahora se crean con una cuenta autenticada de Supabase. Pide al jugador que se registre desde Perfil jugador; así su ID queda vinculado correctamente a Auth. La importación manual se habilitará con un flujo seguro de invitaciones.');}
function bulkAdd(){return alert('La importación masiva de perfiles está pausada para evitar crear IDs que no existan en Supabase Auth. Los jugadores deben registrarse con su correo desde Perfil jugador.');}
async function addTeam(){
  if(session?.role!=='admin')return alert('Solo el administrador puede registrar equipos.');
  let name=$('tName').value.trim(),coach=$('tCoach').value.trim();if(!name||!coach)return alert('Escribe el nombre del equipo y el ID/GT del DT principal.');
  let coDts=[$('tCo1').value.trim(),$('tCo2').value.trim(),$('tCo3').value.trim()].filter(Boolean);
  let file=$('tLogo').files[0],logo='',uploadedPath=null;
  if(file){
    if(!file.type.startsWith('image/'))return alert('Selecciona un archivo de imagen válido.');
    if(file.size>2*1024*1024)return alert('El escudo debe pesar máximo 2 MB.');
    const ext=(file.name.split('.').pop()||'img').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,8)||'img';
    uploadedPath=crypto.randomUUID()+'.'+ext;
    const uploaded=await window.nexusSupabase.storage.from('team-badges').upload(uploadedPath,file,{upsert:false,contentType:file.type});
    if(uploaded.error)return alert('No se pudo subir el escudo a Supabase Storage: '+uploaded.error.message);
    logo=window.nexusSupabase.storage.from('team-badges').getPublicUrl(uploadedPath).data.publicUrl;
  }
  const payload={name,badge_url:logo||null,approval_status:'approved'};
  const {data,error}=await window.nexusSupabase.from('teams').insert(payload).select('*').single();
  if(error){if(uploadedPath)await window.nexusSupabase.storage.from('team-badges').remove([uploadedPath]);return alert('No se pudo guardar el equipo en Supabase: '+error.message);}
  const team={...nexusMapTeam(data,db.teams.length),coach,coDts,order:Number($('tOrder').value)||db.teams.length+1};
  db.teams.push(team);
  // Vincula al DT/CO-DT si sus perfiles ya existen en Supabase.
  for(const [gamertag,membership_role] of [[coach,'head_coach'],...coDts.map(x=>[x,'co_coach'])]){
    const found=await window.nexusSupabase.from('profiles').select('id').ilike('gamertag',gamertag).maybeSingle();
    if(!found.error&&found.data){const linked=await window.nexusSupabase.from('team_members').insert({team_id:data.id,profile_id:found.data.id,membership_role});if(linked.error)console.warn('No se pudo vincular miembro:',linked.error.message);}
  }
  ['tName','tCoach','tOrder','tCo1','tCo2','tCo3','tLogo'].forEach(id=>$(id).value='');log('Equipo guardado en Supabase: '+name);save();
}
function ordered(){return [...db.teams].filter(t=>(t.approvalStatus||'approved')==='approved').sort((a,b)=>a.order-b.order)}
function current(){let ts=ordered();if(!ts.length)return null;let idx=db.turn%ts.length;if(db.settings.mode==='snake'&&Math.floor(db.turn/ts.length)%2===1)idx=ts.length-1-idx;return ts[idx]}
async function startDraft(){if(session?.role!=='admin')return alert('Solo administración puede iniciar el Draft.');if(db.teams.length<2)return alert('Registra al menos dos equipos.');db.started=true;remaining=Number(db.settings.duration)||60;try{await nexusPersistDraftState();log('Draft iniciado');save();startClock();}catch(e){db.started=false;alert('No se pudo sincronizar el inicio del Draft: '+(e.message||e));}}
async function pauseDraft(){if(session?.role!=='admin')return alert('Solo administración puede pausar el Draft.');if(!db.started)return;db.started=false;clearInterval(ticker);log('Draft pausado por administración');save();try{await nexusPersistDraftState();renderDraft();}catch(e){alert('No se pudo sincronizar la pausa: '+(e.message||e));}}
function startClock(){clearInterval(ticker);if(!db.started)return;ticker=setInterval(async()=>{if(!db.started){clearInterval(ticker);return;}remaining=Math.max(0,remaining-1);renderTimer();if(remaining<=0){clearInterval(ticker);if(session?.role!=='admin')return;if(db.settings.timeout==='skip'){log('Tiempo agotado: turno omitido');db.turn++;remaining=Number(db.settings.duration);save();try{await nexusPersistDraftState();}catch(e){console.error('No se pudo sincronizar el turno:',e);}if(db.started)startClock()}else{db.started=false;remaining=0;log('Draft pausado por tiempo agotado');save();try{await nexusPersistDraftState();}catch(e){console.error('No se pudo sincronizar la pausa:',e);}}}},1000)}
async function resetClock(){if(session?.role!=='admin')return alert('Solo administración puede reiniciar el reloj.');remaining=Number(db.settings.duration)||60;renderTimer();try{await nexusPersistDraftState();if(db.started)startClock();}catch(e){alert('No se pudo sincronizar el reloj: '+(e.message||e));}}
function renderTimer(){$('timer').textContent=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');$('timer').classList.toggle('urgent',remaining<=10)}
async function nextTurn(){if(session?.role!=='admin')return alert('Solo administración puede avanzar el turno.');db.turn++;remaining=Number(db.settings.duration);log('Turno avanzado manualmente');save();try{await nexusPersistDraftState();if(db.started)startClock();}catch(e){alert('No se pudo sincronizar el turno: '+(e.message||e));}}
function teamRosterCount(teamId){return db.players.filter(x=>x.team===teamId&&(x.status==='picked'||x.status==='free')).length}
function teamCapacity(team){const activeSlots=team?.extraSlotSeason===db.settings.currentSeason?Math.min(3,Number(team?.extraSlots)||0):0;return 18+activeSlots}
async function buyExtraSlots(){if(session?.role!=='dt')return alert('Solo un DT puede solicitar plazas para su equipo.');const t=db.teams.find(x=>x.id===session.team);if(!t)return alert('No encontramos tu equipo.');const current=t.extraSlotSeason===db.settings.currentSeason?Math.min(3,Number(t.extraSlots)||0):0,left=3-current;if(left<=0)return alert('Tu equipo ya alcanzó el máximo de 3 plazas adicionales.');const qty=Math.max(1,Math.min(left,Number(prompt('¿Cuántas plazas deseas solicitar? (1-'+left+')','1'))||0));if(!qty)return;try{const {data,error}=await window.nexusSupabase.rpc('nexus_request_extra_slots',{p_quantity:qty});if(error)throw error;alert('Solicitud registrada con estado PENDIENTE: '+qty+' plaza(s), $'+(qty*49)+' MXN. No se realizó ningún cobro ni se activaron plazas; administración deberá confirmar el pago.');}catch(e){alert('No se pudo registrar la solicitud: '+(e.message||e));}}
async function pick(id){let team=current(),p=db.players.find(x=>x.id===id);if(!team||!p||p.status!=='available')return;if(session?.role!=='admin')return alert('Solo administración puede confirmar una selección.');if(!db.started)return alert('Primero inicia el draft.');if(teamRosterCount(team.id)>=teamCapacity(team))return alert('Este equipo ya alcanzó su límite de '+teamCapacity(team)+' jugadores.');try{const seasonId=await nexusEnsureSeason(db.settings.currentSeason);if(!seasonId)return;const nextNumber=db.picks.length+1;const {data,error}=await window.nexusSupabase.rpc('nexus_record_draft_pick',{p_season_id:seasonId,p_team_id:team.id,p_player_id:id,p_pick_number:nextNumber});if(error)throw error;const saved=Array.isArray(data)?data[0]:data;p.status='picked';p.team=team.id;db.picks.push({id:saved?.id,player:id,team:team.id,number:nextNumber,round:db.round,at:new Date().toISOString()});log(team.name+' seleccionó a '+p.name);db.turn++;remaining=Number(db.settings.duration);await nexusPersistDraftState();save();startClock();}catch(err){console.error('NEXUS draft pick:',err);alert('No se pudo confirmar la selección en Supabase: '+(err.message||err));}}
async function undoPick(){let last=db.picks[db.picks.length-1];if(!last)return;if(session?.role!=='admin')return alert('Solo administración puede deshacer una selección.');if(last.id){const {data,error}=await window.nexusSupabase.rpc('nexus_undo_draft_pick',{p_pick_id:last.id});if(error)return alert('No se pudo deshacer la selección en Supabase: '+error.message);if(data===false)return alert('La selección ya no existe en Supabase. Actualiza el Draft.');}db.picks.pop();let p=db.players.find(x=>x.id===last.player);if(p){p.status='available';p.team=null}db.turn=Math.max(0,db.turn-1);log('Se deshizo la última elección');await nexusPersistDraftState();save();if(db.started)startClock()}
function renderDraft(){let t=current();$('currentTeam').innerHTML=t?`${esc(t.name)} · ${esc(t.coach)} <span class=\"role-dt\">DT</span>`:'Registra equipos para comenzar';$('draftState').textContent=db.started?'EN CURSO':'PAUSADO / NO INICIADO';$('startBtn').textContent=db.started?'Draft iniciado':'Iniciar draft';$('startBtn').disabled=db.started;const pauseBtn=$('pauseBtn');if(pauseBtn){pauseBtn.style.display=session?.role==='admin'?'':'none';pauseBtn.disabled=!db.started;}renderTimer();$('turnOrder').innerHTML=ordered().map((x,i)=>`<div class="player"><div><b>${i+1}. ${esc(x.name)}</b><small>${esc(x.coach)} <span class=\"role-dt\">DT</span> ${(x.coDts||[]).map(c=>`<span class=\"role-codt\">${esc(c)} · CO-DT</span>`).join('')}</small></div>${t&&t.id===x.id?'<span class="pill gold">TURNO ACTUAL</span>':''}</div>`).join('')||'Sin equipos';let q=($('draftSearch')?.value||'').toLowerCase();let ps=db.players.filter(p=>p.status==='available'&&p.name.toLowerCase().includes(q));$('available').innerHTML=ps.map(p=>`<div class="player"><div><b>${esc(p.name)}</b><small>${p.pos} · #${p.num} · Valoración ${p.rating}</small></div><button class="btn primary small" onclick="pick('${p.id}')">Seleccionar</button></div>`).join('')||'<div class="empty">No hay jugadores disponibles.</div>';$('picks').innerHTML=[...db.picks].reverse().map(k=>{let p=db.players.find(x=>x.id===k.player),team=db.teams.find(x=>x.id===k.team);return `<div class="player"><div><b>${esc(p?.name||'Jugador')}</b><small>${esc(team?.name||'Equipo')} · Ronda ${k.round}</small></div><span class="pill">Elegido</span></div>`}).join('')||'<div class="empty">Aún no hay elecciones.</div>'}
function renderPlayers(){let q=($('playerSearch')?.value||'').toLowerCase();$('playerTable').innerHTML='<table><thead><tr><th>Jugador</th><th>Posición</th><th>Dorsal</th><th>Estado</th><th>Equipo</th><th></th></tr></thead><tbody>'+db.players.filter(p=>p.name.toLowerCase().includes(q)).map(p=>`<tr><td><b>${esc(p.name)}</b></td><td>${p.pos}</td><td>${p.num}</td><td><span class="pill ${p.status==='available'?'':'gold'}">${p.status==='available'?'Disponible':p.status==='picked'?'Seleccionado':'Agente libre'}</span></td><td>${esc(db.teams.find(t=>t.id===p.team)?.name||'—')}</td><td><button class="btn danger small" onclick="deletePlayer('${p.id}')">Eliminar</button></td></tr>`).join('')+'</tbody></table>'}
function deletePlayer(id){return alert('No se eliminarán perfiles desde el navegador para conservar su historial de Draft, partidos y estadísticas. La baja segura se añadirá como estado de perfil.')}
function renderTeams(){$('teamList').innerHTML=db.teams.length?db.teams.map(t=>`<div class="player"><div class="teamhead">${t.logo?`<img class="teamlogo" src="${t.logo}" alt="Escudo ${esc(t.name)}">`:`<div class="teamlogo" style="display:grid;place-items:center">⚽</div>`}<div><b>${esc(t.name)}</b><div class="team-meta"><span>${esc(t.coach||'DT por confirmar')}</span><span class="role-dt">DT</span>${(t.coDts||[]).map(c=>`<span class="role-codt">${esc(c)} · CO-DT</span>`).join('')}</div><small>Estado: ${esc(t.approvalStatus||'approved')} · Orden ${t.order} · ${teamRosterCount(t.id)} / ${teamCapacity(t)} jugadores</small><div class="capacity"><div style="width:${Math.min(100,teamRosterCount(t.id)/teamCapacity(t)*100)}%"></div></div></div></div><div class="actions">${session?.role==='admin'&&t.approvalStatus==='pending'?`<button class="btn gold small" onclick="approveCreatedTeam('${t.id}')">Aprobar equipo</button><button class="btn danger small" onclick="rejectCreatedTeam('${t.id}')">Rechazar</button>`:''}${session?.role==='admin'?`<button class="btn danger small" onclick="removeTeam('${t.id}')">Eliminar</button>`:''}</div></div>`).join(''):'<div class="empty">Todavía no hay equipos.</div>'}
async function approveCreatedTeam(id){if(session?.role!=='admin')return alert('Solo NEXUS puede aprobar equipos.');const {error}=await window.nexusSupabase.from('teams').update({approval_status:'approved'}).eq('id',id).eq('approval_status','pending');if(error)return alert('No se pudo aprobar: '+error.message);await nexusLoadAdminData();alert('Equipo aprobado. Ya podrá participar en las competiciones.');}
async function rejectCreatedTeam(id){if(session?.role!=='admin')return alert('Solo NEXUS puede revisar equipos.');if(!confirm('¿Rechazar este equipo?'))return;const {error}=await window.nexusSupabase.from('teams').update({approval_status:'rejected'}).eq('id',id).eq('approval_status','pending');if(error)return alert('No se pudo rechazar: '+error.message);await nexusLoadAdminData();alert('Equipo rechazado.');}
async function removeTeam(id){
  if(session?.role!=='admin')return alert('Solo el administrador puede eliminar equipos.');
  if(!confirm('¿Eliminar equipo? Primero se comprobará que no tenga partidos, inscripciones ni selecciones históricas.'))return;
  const checks=await Promise.all([
    window.nexusSupabase.from('competition_entries').select('id',{count:'exact',head:true}).eq('team_id',id),
    window.nexusSupabase.from('competition_group_teams').select('id',{count:'exact',head:true}).eq('team_id',id),
    window.nexusSupabase.from('league_fixtures').select('id',{count:'exact',head:true}).or(`home_team_id.eq.${id},away_team_id.eq.${id}`),
    window.nexusSupabase.from('league_playoffs').select('id',{count:'exact',head:true}).or(`team_a_id.eq.${id},team_b_id.eq.${id}`),
    window.nexusSupabase.from('draft_picks').select('id',{count:'exact',head:true}).eq('team_id',id),
    window.nexusSupabase.from('matches').select('id',{count:'exact',head:true}).or(`home_team_id.eq.${id},away_team_id.eq.${id}`)
  ]);
  const failed=checks.find(x=>x.error);if(failed)return alert('No se pudo comprobar el historial del equipo: '+failed.error.message);
  if(checks.some(x=>(x.count||0)>0))return alert('Este equipo ya tiene historial en torneos, Draft o partidos. No se eliminará para proteger los registros.');
  const memberDelete=await window.nexusSupabase.from('team_members').delete().eq('team_id',id);
  if(memberDelete.error)return alert('No se pudieron desvincular los miembros: '+memberDelete.error.message);
  const {error}=await window.nexusSupabase.from('teams').delete().eq('id',id);
  if(error)return alert('No se pudo eliminar el equipo de Supabase: '+error.message);
  db.players.forEach(p=>{if(p.team===id){p.team=null;p.status='free'}});db.teams=db.teams.filter(t=>t.id!==id);db.picks=db.picks.filter(p=>p.team!==id);db.turn=0;save();
}
async function shuffleTeams(){if(session?.role!=='admin')return alert('Solo administración puede sortear el orden.');if(db.teams.length<2)return alert('Registra al menos dos equipos.');try{const seasonId=await nexusEnsureSeason(db.settings.currentSeason);if(!seasonId)return;const {data,error}=await window.nexusSupabase.rpc('nexus_generate_draft_order',{p_season_id:seasonId});if(error)throw error;(data||[]).forEach(x=>{const t=db.teams.find(y=>y.id===x.team_id);if(t)t.order=x.draw_position;});log('Orden oficial del Draft guardado en Supabase');save();alert('Orden oficial guardado. Todos los usuarios verán el mismo sorteo.');}catch(err){console.error('NEXUS draft draw:',err);alert('No se pudo guardar el sorteo: '+(err.message||err));}}
function snakeOrder(){db.settings.mode='snake';$('draftMode').value='snake';saveSettings()}
function marketWindow(){const a=db.settings.seasonStart?new Date(db.settings.seasonStart).getTime():NaN,b=db.settings.seasonEnd?new Date(db.settings.seasonEnd).getTime():NaN;if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a)return null;const open=a+(b-a)/2;return{open,close:open+5*24*60*60*1000};}
function isMidMarketOpen(){const w=marketWindow();return !!w&&Date.now()>=w.open&&Date.now()<w.close;}
function marketStatusText(){const w=marketWindow();if(!w)return 'Configura las fechas de inicio y fin de temporada. El sistema calculará la apertura automáticamente.';const dates='Apertura: '+new Date(w.open).toLocaleString()+' · Cierre: '+new Date(w.close).toLocaleString();return isMidMarketOpen()?'MERCADO ABIERTO · '+dates:'MERCADO CERRADO · '+dates+'. Los agentes libres Premium pueden ser fichados inmediatamente.';}
async function saveMarketWindow(){if(session?.role!=='admin')return alert('Solo administración puede configurar el mercado.');const startRaw=$('marketSeasonStart')?.value||'',endRaw=$('marketSeasonEnd')?.value||'';if(!!startRaw!==!!endRaw)return alert('Indica ambas fechas o deja las dos vacías para desactivar el calendario del mercado.');const start=startRaw?new Date(startRaw):null,end=endRaw?new Date(endRaw):null;if(start&&(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start))return alert('La fecha de fin debe ser posterior al inicio.');try{const seasonId=await nexusGetActiveSeasonId();if(!seasonId)throw new Error('No se encontró una temporada activa para guardar la configuración.');const {error}=await window.nexusSupabase.from('league_settings').upsert({season_id:seasonId,season_start:start?start.toISOString():null,season_end:end?end.toISOString():null},{onConflict:'season_id'});if(error)throw error;db.settings.seasonStart=startRaw;db.settings.seasonEnd=endRaw;save();renderMarket();alert(start?'Fechas del mercado guardadas. La ventana se abrirá automáticamente a mitad de temporada y durará cinco días.':'Fechas del mercado eliminadas; el mercado queda sin calendario configurado.');}catch(e){alert('No se pudo guardar la configuración del mercado: '+(e.message||e));}}
async function loadMarketHistory(){const el=$('marketHistory');if(!el)return;try{const {data,error}=await window.nexusSupabase.from('league_transfers').select('player_id,from_team_id,to_team_id,movement_type,status,created_at').order('created_at',{ascending:false}).limit(30);if(error)throw error;const names=new Map(db.players.map(p=>[p.id,p.name]));el.innerHTML=(data||[]).map(m=>`<div class="player"><div><b>${esc(names.get(m.player_id)||'Jugador')}</b><small>${esc(m.movement_type)} · ${esc(db.teams.find(t=>t.id===m.from_team_id)?.name||'Agente libre')} → ${esc(db.teams.find(t=>t.id===m.to_team_id)?.name||'Agentes libres')} · ${esc(m.status)}</small></div><small>${new Date(m.created_at).toLocaleString()}</small></div>`).join('')||'Sin movimientos.';}catch(e){el.innerHTML=db.moves.map(m=>`<div class="player"><div><b>${esc(m.player)}</b><small>${esc(m.type)} · ${esc(m.team)} · ${esc(m.status||'')}</small></div><small>${esc(m.date||'')}</small></div>`).join('')||'No se pudo cargar el historial.';}}
function renderMarket(){const adminPanel=$('marketAdminSettings');if(adminPanel){adminPanel.style.display=session?.role==='admin'?'':'none';if($('marketSeasonStart')&&document.activeElement!==$('marketSeasonStart'))$('marketSeasonStart').value=db.settings.seasonStart||'';if($('marketSeasonEnd')&&document.activeElement!==$('marketSeasonEnd'))$('marketSeasonEnd').value=db.settings.seasonEnd||'';}const status=$('marketStatus');if(status)status.textContent=marketStatusText();let free=db.players.filter(p=>p.status==='available'||p.status==='free');$('freeMarket').innerHTML=free.map(p=>`<div class="player"><div><b>${esc(p.name)} ${p.membership==='premium'?'<span class="pill gold">PREMIUM</span>':''}</b><small>${p.pos} · #${p.num} · ${p.status==='free'?'Agente libre':'Sin seleccionar'}</small></div><span class="pill">${p.status==='free'?'Libre':'Disponible'}</span></div>`).join('')||'<div class="empty">No hay agentes libres.</div>';$('movePlayer').innerHTML=db.players.map(p=>`<option value="${p.id}">${esc(p.name)} (${p.pos})</option>`).join('');$('moveTeam').innerHTML='<option value="">Agentes libres</option>'+ordered().map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join('');loadMarketHistory();}
async function movePlayer(){if(!['admin','dt'].includes(session?.role))return alert('No tienes permiso para realizar fichajes.');const p=db.players.find(x=>x.id===$('movePlayer').value),team=db.teams.find(x=>x.id===$('moveTeam').value),type=$('moveType').value;if(!p)return alert('Selecciona un jugador.');if(team&&p.team===team.id)return alert('El jugador ya pertenece a ese equipo.');if(session.role==='dt'){const ownTeam=session.team;if(!ownTeam)return alert('Tu cuenta DT no tiene un equipo asignado.');const isOwnSource=p.team===ownTeam,isOwnDestination=team?.id===ownTeam;if(!isOwnSource&&!isOwnDestination)return alert('Como DT solo puedes solicitar la salida de un jugador de tu equipo o solicitar el fichaje de un jugador hacia tu equipo.');if(!team&&!isOwnSource)return alert('Solo puedes liberar jugadores de tu propio equipo.');}if(!team&&type!=='Regreso a agentes libres')return alert('Para enviar un jugador a agentes libres selecciona “Regreso a agentes libres”.');if(team&&type==='Regreso a agentes libres')return alert('Selecciona “Fichaje”, “Traspaso” o “Cesión” para un equipo destino.');if(team&&!isMidMarketOpen()&&p.membership!=='premium')return alert('El mercado está cerrado. NEXUS FREE solo puede ser fichado durante el mercado oficial de mitad de temporada.');if(team&&!isMidMarketOpen()&&p.membership==='premium'&&(p.status!=='free'||p.team))return alert('Fuera del mercado solo pueden ficharse jugadores Premium que ya estén como agentes libres.');if(team&&teamRosterCount(team.id)>=teamCapacity(team))return alert('Este equipo alcanzó su límite de '+teamCapacity(team)+' jugadores.');if(!team&&p.membership!=='premium'&&!isMidMarketOpen())return alert('NEXUS FREE solo puede salir durante el mercado oficial de mitad de temporada.');try{const {data:userRes,error:userErr}=await window.nexusSupabase.auth.getUser();if(userErr)throw userErr;if(!userRes.user)throw new Error('La sesión no está autenticada.');const seasonId=await nexusGetActiveSeasonId();if(!seasonId)throw new Error('No existe temporada activa.');const payload={season_id:seasonId,player_id:p.id,from_team_id:p.team||null,to_team_id:team?.id||null,movement_type:type,requested_by:userRes.user.id,status:'pending'};const {data,error}=await window.nexusSupabase.from('league_transfers').insert(payload).select('id').single();if(error)throw error;if(session?.role==='admin'){const processed=await window.nexusSupabase.rpc('nexus_process_transfer',{p_transfer_id:data.id,p_approve:true});if(processed.error)throw processed.error;await nexusLoadAdminData();}else{alert('Solicitud de movimiento enviada a administración para aprobación.');}db.moves.unshift({player:p.name,team:team?.name||'Agentes libres',type,status:session.role==='admin'?'approved':'pending',date:new Date().toLocaleString()});log('Solicitud de movimiento: '+p.name);save();renderMarket();renderTransferRequests();}catch(e){alert('No se pudo registrar el movimiento: '+(e.message||e));}}
async function renderTransferRequests(){const el=$('transferRequests');if(!el)return;try{let q=window.nexusSupabase.from('league_transfers').select('*').order('created_at',{ascending:false}).limit(30);if(session?.role!=='admin')q=q.eq('requested_by',(await window.nexusSupabase.auth.getUser()).data.user?.id||'00000000-0000-0000-0000-000000000000');const {data,error}=await q;if(error)throw error;const names=new Map(db.players.map(p=>[p.id,p.name]));el.innerHTML=(data||[]).map(x=>`<div class="player"><div><b>${esc(names.get(x.player_id)||'Jugador')}</b><small>${esc(db.teams.find(t=>t.id===x.from_team_id)?.name||'Agente libre')} → ${esc(db.teams.find(t=>t.id===x.to_team_id)?.name||'Agentes libres')} · ${esc(x.status)}</small></div>${session?.role==='admin'&&x.status==='pending'?`<div class="actions"><button class="btn small primary" onclick="resolveTransfer('${x.id}',true)">Aprobar</button><button class="btn small danger" onclick="resolveTransfer('${x.id}',false)">Rechazar</button></div>`:''}</div>`).join('')||'<div class="empty">Sin movimientos pendientes.</div>';}catch(e){el.textContent='No se pudieron cargar movimientos: '+(e.message||e);}}
async function resolveTransfer(id,approve){if(session?.role!=='admin')return alert('Solo administración puede resolver movimientos.');try{const {data,error}=await window.nexusSupabase.rpc('nexus_process_transfer',{p_transfer_id:id,p_approve:approve});if(error)throw error;await nexusLoadAdminData();renderMarket();renderTransferRequests();alert(data||'Movimiento actualizado.');}catch(e){alert('No se pudo resolver el movimiento: '+(e.message||e));}}
async function nexusLoadLeagueExtras(){try{const [stats,awards,weeks,seasons]=await Promise.all([window.nexusSupabase.from('player_match_stats').select('id,season_id,round_label,player_id,goals,assists,mvp,clean_sheets_gk,clean_sheets_def,source'),window.nexusSupabase.from('awards').select('*').order('created_at',{ascending:false}),window.nexusSupabase.from('team_of_week_selections').select('*').order('week_start',{ascending:false}),window.nexusSupabase.from('seasons').select('id,name')]);for(const r of [stats,awards,weeks,seasons])if(r.error)throw r.error;const seasonNames=new Map((seasons.data||[]).map(x=>[x.id,x.name]));db.matchStats=nexusSeasonId?(stats.data||[]).filter(x=>x.season_id===nexusSeasonId).map(x=>({id:x.id,seasonId:x.season_id,round:x.round_label||'Jornada',season:seasonNames.get(x.season_id)||db.settings.currentSeason,playerId:x.player_id,goals:x.goals||0,assists:x.assists||0,mvp:!!x.mvp,cleanSheets:(x.clean_sheets_gk||0)+(x.clean_sheets_def||0),source:x.source})):[];db.leagueAwards=(awards.data||[]).filter(x=>!x.season_id||(nexusSeasonId&&x.season_id===nexusSeasonId)).map(x=>({id:x.id,type:db.players.some(p=>p.id===x.profile_id)?'player':'dt',personId:x.profile_id,person:db.players.find(p=>p.id===x.profile_id)?.name||x.title,name:x.title,award:x.award_type,season:x.season_label||seasonNames.get(x.season_id)||'Temporada',detail:x.detail||'',date:x.created_at}));const groups=new Map();for(const x of (weeks.data||[]).filter(x=>nexusSeasonId&&x.season_id===nexusSeasonId)){const k=x.season_id+'|'+x.week_start;const w=groups.get(k)||{id:k,round:x.round_label||'Semana',season:seasonNames.get(x.season_id)||'Temporada',players:[],statCount:0,date:x.week_start,automatic:true};const p=db.players.find(y=>y.id===x.profile_id);w.players.push({playerId:x.profile_id,name:p?.name||'Jugador',pos:x.position,team:db.teams.find(t=>t.id===x.team_id)?.name||'Sin equipo'});groups.set(k,w);}db.teamOfWeeks=[...groups.values()];}catch(e){console.warn('NEXUS league extras:',e.message||e);}}
function renderLeagueHonors(){
 const awards=$('hallOfFame'); if(!awards)return;
 $('leagueAdminTools').style.display=session?.role==='admin'?'':'none';
 const players=db.players.map(p=>({type:'player',id:p.id,name:p.name,team:db.teams.find(t=>t.id===p.team)?.name||'Sin equipo'}));
 const dts=db.players.filter(p=>p.isHeadCoach).map(p=>({type:'dt',id:p.id,name:p.name,team:db.teams.find(t=>t.id===p.coachTeamId)?.name||'Sin equipo'}));
 $('awardPerson').innerHTML=[...players,...dts].map(x=>`<option value="${x.type}|${esc(x.id)}">${x.type==='dt'?'DT · ':'Jugador · '}${esc(x.name)} (${esc(x.team)})</option>`).join('')||'<option value="">Sin perfiles</option>';
 const statPlayer=$('statPlayer'); if(statPlayer)statPlayer.innerHTML=db.players.map(p=>`<option value="${p.id}">${esc(p.name)} · ${esc(p.pos)} · ${esc(db.teams.find(t=>t.id===p.team)?.name||'Sin equipo')}${playerIsSuspended(p)?' · SANCIONADO':''}</option>`).join('')||'<option value="">Sin jugadores</option>';
 const totals=new Map();db.matchStats.forEach(st=>{const p=db.players.find(x=>x.id===st.playerId);if(!p)return;const x=totals.get(p.id)||{p,g:0,a:0,mvp:0};x.g+=Number(st.goals)||0;x.a+=Number(st.assists)||0;x.mvp+=st.mvp?1:0;totals.set(p.id,x);});const leaders=[...totals.values()];const rank=(key)=>leaders.slice().sort((a,b)=>b[key]-a[key]).filter(x=>x[key]>0).slice(0,5);const statsBoard=$('leagueStatsLeaders');if(statsBoard)statsBoard.innerHTML=`<div class="grid"><div class="card"><h3>Goleadores</h3>${rank('g').map((x,i)=>`<div class="player"><b>${i+1}. ${esc(x.p.name)}</b><span>${x.g} goles</span></div>`).join('')||'<small class="muted">Sin estadísticas aún</small>'}</div><div class="card"><h3>Asistidores</h3>${rank('a').map((x,i)=>`<div class="player"><b>${i+1}. ${esc(x.p.name)}</b><span>${x.a} asistencias</span></div>`).join('')||'<small class="muted">Sin estadísticas aún</small>'}</div><div class="card"><h3>MVP</h3>${rank('mvp').map((x,i)=>`<div class="player"><b>${i+1}. ${esc(x.p.name)}</b><span>${x.mvp} MVP</span></div>`).join('')||'<small class="muted">Sin MVP aún</small>'}</div></div>`;
 awards.innerHTML=db.leagueAwards.length?[...db.leagueAwards].reverse().map(a=>`<div class="player"><div><b>${esc(a.name)}</b><small>${a.type==='dt'?'Director técnico':'Jugador'} · ${esc(a.person)} · ${esc(a.season||'Temporada sin indicar')}</small>${a.detail?`<small>${esc(a.detail)}</small>`:''}</div><span class="pill gold">${esc(a.award)}</span></div>`).join(''):'<div class="empty">Todavía no hay premios registrados. Los reconocimientos aparecerán aquí.</div>';
 $('teamOfWeekList').innerHTML=db.teamOfWeeks.length?[...db.teamOfWeeks].reverse().map(w=>`<div class="card" style="margin:10px 0"><div class="row"><h3>${esc(w.round)} · ${esc(w.season)}</h3><span class="pill gold">ONCE IDEAL AUTOMÁTICO</span></div><div class="muted">Formación 4-3-3 · Calculado a partir de ${w.statCount||w.players.length} registros estadísticos</div>${w.players.map(p=>`<div class="player"><div><b>${esc(p.name)}</b><small>${esc(p.pos)} · ${esc(p.team)} · ${p.score??'—'} pts · ${p.goals||0} G · ${p.assists||0} A${p.cleanSheets?' · '+p.cleanSheets+' PJ sin recibir gol':''}${p.mvp?' · MVP':''}</small></div></div>`).join('')}</div>`).join(''):'<div class="empty">El primer once aparecerá automáticamente cuando se registren las estadísticas de una jornada.</div>';
}
async function addLeagueAward(){if(session?.role!=='admin')return alert('Solo administración puede registrar premios.');const [type,id]=($('awardPerson').value||'|').split('|');let person=db.players.find(p=>p.id===id)?.name;if(!person)return alert('Selecciona un jugador o DT.');try{const seasonId=await nexusEnsureSeason($('awardSeason').value.trim()||db.settings.currentSeason);const award=$('awardName').value,detail=$('awardDetail').value.trim();const row={profile_id:id||null,award_type:award,title:person,season_id:seasonId,season_label:$('awardSeason').value.trim()||db.settings.currentSeason,detail};const {error}=await window.nexusSupabase.from('awards').insert(row);if(error)throw error;db.leagueAwards.push({id:crypto.randomUUID(),type,personId:id,person,name:person,award,season:row.season_label,detail,date:new Date().toISOString()});log('Reconocimiento oficial guardado en Supabase: '+person+' · '+award);save();alert('Reconocimiento guardado en Supabase.');}catch(e){alert('No se pudo guardar el reconocimiento: '+(e.message||e));}}
function weekScore(p,st){const group=positionGroup(p.pos);const attacking=(Number(st.goals)||0)*5+(Number(st.assists)||0)*4+(st.mvp?8:0);const clean=Number(st.cleanSheets)||0;const cleanWeight=group==='GK'?10:group==='DEF'?7:0;return Math.round((attacking+clean*cleanWeight+(Number(st.ratingBonus)||0))*10)/10;}
function positionGroup(pos){pos=String(pos||'').toUpperCase();if(pos==='PO')return'GK';if(['DFC','LI','LD'].includes(pos))return'DEF';if(['MCD','MC','MCO','MI','MD'].includes(pos))return'MID';return'FWD';}
function buildAutomaticTeam(round,season){const entries=db.matchStats.filter(x=>x.round===round&&x.season===season);const byPlayer=new Map();for(const st of entries){const p=db.players.find(x=>x.id===st.playerId);if(!p)continue;let a=byPlayer.get(p.id)||{player:p,goals:0,assists:0,score:0,mvp:false,cleanSheets:0,ratingBonus:0};a.goals+=Number(st.goals)||0;a.assists+=Number(st.assists)||0;a.cleanSheets+=Number(st.cleanSheets)||0;a.ratingBonus=Math.max(a.ratingBonus,Number(st.ratingBonus)||0);a.mvp=a.mvp||!!st.mvp;byPlayer.set(p.id,a);}const candidates=[...byPlayer.values()].map(x=>({...x,score:weekScore(x.player,x)}));const choose=(group,n)=>candidates.filter(x=>positionGroup(x.player.pos)===group).sort((a,b)=>b.score-a.score||b.goals-a.goals||b.assists-a.assists).slice(0,n);let selected=[...choose('GK',1),...choose('DEF',4),...choose('MID',3),...choose('FWD',3)];if(selected.length<11){const used=new Set(selected.map(x=>x.player.id));selected=[...selected,...candidates.filter(x=>!used.has(x.player.id)).sort((a,b)=>b.score-a.score||b.goals-a.goals||b.assists-a.assists).slice(0,11-selected.length)];}return selected.map(x=>({playerId:x.player.id,name:x.player.name,pos:x.player.pos,team:db.teams.find(t=>t.id===x.player.team)?.name||'Agente libre',score:x.score,goals:x.goals,assists:x.assists,mvp:!!x.mvp,cleanSheets:x.cleanSheets||0}));}
async function renderRelampagos(){
 const list=$('relampCompetitionList');if(!list)return;
 const admin=session?.role==='admin';
 const dt=session?.role==='dt'&&!!playerSessionId;
 const createPanel=$('relampAdminCreate');if(createPanel)createPanel.style.display=admin?'':'none';
 list.textContent='Consultando Supabase…';
 try{
  const {data,error}=await window.nexusSupabase.from('competitions').select('id,name,competition_type,status,start_date,season_id,group_matches').in('competition_type',['night_session','midnight_session']).order('created_at',{ascending:false});
  if(error)throw error;
  if(!data?.length){list.innerHTML='<div class="empty">Todavía no hay Night Session ni Midnight Session creadas. Administración podrá abrir la inscripción.</div>';return;}
  const ids=data.map(x=>x.id);
  const [entries,groups,matches]=await Promise.all([
   window.nexusSupabase.from('competition_entries').select('competition_id,team_id,status').in('competition_id',ids),
   window.nexusSupabase.from('competition_groups').select('id,competition_id,group_name').in('competition_id',ids),
   window.nexusSupabase.from('matches').select('id,competition_id,competition_group_id,competition_round_id,home_team_id,away_team_id,home_goals,away_goals,status').in('competition_id',ids)
  ]);
  for(const r of [entries,groups,matches])if(r.error)throw r.error;
  const groupIds=(groups.data||[]).map(g=>g.id);
  const groupTeams=groupIds.length?await window.nexusSupabase.from('competition_group_teams').select('group_id,team_id').in('group_id',groupIds):{data:[],error:null};
  if(groupTeams.error)throw groupTeams.error;
  const rounds=await window.nexusSupabase.from('competition_rounds').select('id,competition_id,round_number,round_name,status').in('competition_id',ids);
  if(rounds.error)throw rounds.error;
  let myCoachTeams=[];
  if(dt){
   const mine=await window.nexusSupabase.from('team_members').select('team_id,membership_role').eq('profile_id',playerSessionId).in('membership_role',['head_coach','co_coach']);
   if(mine.error)throw mine.error;
   myCoachTeams=(mine.data||[]).map(x=>x.team_id);
  }
  const roundNames=new Map((rounds.data||[]).map(r=>[r.id,r.round_name]));
  const teamNames=new Map(db.teams.map(t=>[t.id,t.name]));
  const approvedTeams=db.teams.filter(t=>(t.approvalStatus||'approved')==='approved');
  list.innerHTML=data.map(c=>{
   const es=(entries.data||[]).filter(e=>e.competition_id===c.id&&['registered','confirmed'].includes(e.status));
   const registered=new Set(es.map(e=>e.team_id));
   const gs=(groups.data||[]).filter(g=>g.competition_id===c.id);
   const ms=(matches.data||[]).filter(m=>m.competition_id===c.id);
   const played=ms.filter(m=>m.status==='finished').length;
   const label=c.competition_type==='night_session'?'NIGHT SESSION':'MIDNIGHT SESSION';
   const eventTime=c.competition_type==='night_session'?'21:00 horas de México':'23:00 horas de México';
   const groupHtml=gs.map(g=>{
    const idsIn=(groupTeams.data||[]).filter(x=>x.group_id===g.id).map(x=>x.team_id);
    const rows=new Map(idsIn.map(id=>[id,{id,name:teamNames.get(id)||'Equipo',pj:0,g:0,e:0,p:0,gf:0,gc:0,pts:0}]));
    for(const m of ms.filter(x=>x.status==='finished'&&idsIn.includes(x.home_team_id)&&idsIn.includes(x.away_team_id))){
     const h=rows.get(m.home_team_id),a=rows.get(m.away_team_id);if(!h||!a)continue;
     h.pj++;a.pj++;h.gf+=m.home_goals||0;h.gc+=m.away_goals||0;a.gf+=m.away_goals||0;a.gc+=m.home_goals||0;
     if(m.home_goals>m.away_goals){h.g++;h.pts+=3;a.p++;}else if(m.home_goals<m.away_goals){a.g++;a.pts+=3;h.p++;}else{h.e++;a.e++;h.pts++;a.pts++;}
    }
    const table=[...rows.values()].sort((a,b)=>b.pts-a.pts||(b.gf-b.gc)-(a.gf-a.gc)||b.gf-a.gf).slice(0,3);
    while(table.length<3)table.push({id:'empty-'+table.length,name:'Por definir',pj:0,g:0,e:0,p:0,gf:0,gc:0,pts:0,empty:true});
    return '<div class="card"><h3>Primeros lugares · '+esc(g.group_name)+'</h3><div class="tablewrap"><table><thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>GF</th><th>GC</th><th>Pts</th></tr></thead><tbody>'+
     table.map((t,i)=>'<tr><td><b>'+(i+1)+'</b></td><td>'+esc(t.name)+'</td><td>'+t.pj+'</td><td>'+t.g+'</td><td>'+t.e+'</td><td>'+t.p+'</td><td>'+t.gf+'</td><td>'+t.gc+'</td><td><b>'+t.pts+'</b></td></tr>').join('')+
     '</tbody></table></div></div>';
   }).join('')||'<div class="card"><h3>Primeros lugares</h3><div class="tablewrap"><table><thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th>Pts</th></tr></thead><tbody><tr><td>1</td><td>Por definir</td><td>0</td><td>0</td></tr><tr><td>2</td><td>Por definir</td><td>0</td><td>0</td></tr><tr><td>3</td><td>Por definir</td><td>0</td><td>0</td></tr></tbody></table></div></div>';
   let registrationHtml='';
   if(admin&&c.status==='registration'){
    const options=approvedTeams.filter(t=>!registered.has(t.id)).map(t=>'<option value="'+t.id+'">'+esc(t.name)+'</option>').join('');
    registrationHtml='<div class="card"><b>Administración · agregar equipo</b><div class="formgrid"><div class="wide"><select id="relampAdminTeam-'+c.id+'">'+(options?options:'<option value="">No hay equipos disponibles</option>')+'</select></div><div class="wide"><button class="btn gold" '+(options?'':'disabled')+' onclick="nexusAdminAddRelampagoTeam(\''+c.id+'\')">Agregar equipo directamente</button></div></div></div>';
   }else if(dt&&c.status==='registration'){
    const own=approvedTeams.filter(t=>myCoachTeams.includes(t.id));
    const eligible=own.filter(t=>!registered.has(t.id));
    if(eligible.length){
     registrationHtml='<div class="card"><b>Inscripción de DT</b><p class="muted">Al pulsar, tu equipo queda inscrito automáticamente. No hay solicitudes ni aprobación pendiente.</p>'+
      eligible.map(t=>'<button class="btn primary" style="margin:6px 8px 6px 0" onclick="nexusRegisterRelampagoTeam(\''+c.id+'\',\''+t.id+'\')">Inscribir '+esc(t.name)+'</button>').join('')+'</div>';
    }else if(own.length){
     registrationHtml='<div class="notice">Tu equipo ya está inscrito en este Relámpago.</div>';
    }
   }
   const matchHtml=ms.map(m=>{
    const homeName=esc(teamNames.get(m.home_team_id)||'Equipo'),awayName=esc(teamNames.get(m.away_team_id)||'Equipo');
    const score=m.status==='finished'?(m.home_goals||0)+' - '+(m.away_goals||0):'vs';
    const adminResult=admin&&c.status==='active'&&m.status!=='finished'?'<div class="formgrid"><div><label>Goles '+homeName+'<input id="relamp-home-'+m.id+'" type="number" min="0" max="99" value="'+(m.home_goals??0)+'"></label></div><div><label>Goles '+awayName+'<input id="relamp-away-'+m.id+'" type="number" min="0" max="99" value="'+(m.away_goals??0)+'"></label></div><div class="wide"><button class="btn primary" onclick="recordRelampagoResult(\''+m.id+'\')">Guardar resultado (administración)</button></div></div>':'';
    return '<div class="player"><div><b>'+esc(roundNames.get(m.competition_round_id)||'Jornada')+' · '+homeName+' '+score+' '+awayName+'</b><small>'+(m.status==='finished'?'Finalizado · tabla actualizada':'Pendiente de resultado administrativo')+'</small>'+adminResult+'</div></div>';
   }).join('');
   const closeButton=admin&&c.status==='registration'?'<div class="actions"><button class="btn primary" onclick="nexusFinalizeRelampago(\''+c.id+'\')">Cerrar inscripción y generar calendario</button></div>':'';
   const statusText=c.status==='registration'?'Inscripciones abiertas':c.status==='active'?'En competencia':c.status==='finished'?'Finalizado':c.status;
   return '<div class="card"><div class="row"><div><b>'+esc(c.name)+' · '+label+'</b><small>'+es.length+' equipos inscritos · '+played+'/'+ms.length+' partidos finalizados · Horario oficial: '+eventTime+' · '+(c.start_date?new Intl.DateTimeFormat('es-MX',{timeZone:'America/Mexico_City',dateStyle:'short',timeStyle:'short'}).format(new Date(c.start_date)):'Fecha pendiente')+'</small></div><span class="pill">'+esc(statusText)+'</span></div>'+registrationHtml+groupHtml+closeButton+matchHtml+'</div>';
  }).join('');
 }catch(e){list.textContent='No se pudieron cargar los torneos: '+(e.message||e);}
}
async function nexusRegisterRelampagoTeam(competitionId,teamId){
 if(session?.role!=='dt'||!playerSessionId)return alert('Solo los DTs pueden inscribir equipos.');
 try{const {data,error}=await window.nexusSupabase.rpc('nexus_register_relampago_team',{p_competition_id:competitionId,p_team_id:teamId});if(error)throw error;await renderRelampagos();alert('¡Equipo inscrito automáticamente en el Relámpago!');}
 catch(e){alert('No se pudo completar la inscripción: '+(e.message||e));}
}
async function nexusAdminAddRelampagoTeam(competitionId){
 if(session?.role!=='admin')return alert('Solo administración puede agregar equipos.');
 const select=$('relampAdminTeam-'+competitionId);if(!select?.value)return alert('Selecciona un equipo aprobado.');
 try{const {data,error}=await window.nexusSupabase.rpc('nexus_admin_add_relampago_team',{p_competition_id:competitionId,p_team_id:select.value});if(error)throw error;await renderRelampagos();alert('Equipo agregado directamente al Relámpago.');}
 catch(e){alert('No se pudo agregar el equipo: '+(e.message||e));}
}
async function nexusFinalizeRelampago(competitionId){
 if(session?.role!=='admin')return alert('Solo administración puede cerrar inscripciones.');
 if(!confirm('Se cerrarán las inscripciones y se generarán tres jornadas para todos los equipos. ¿Continuar?'))return;
 try{const {data,error}=await window.nexusSupabase.rpc('nexus_finalize_relampago',{p_competition_id:competitionId});if(error)throw error;await renderRelampagos();alert('Inscripción cerrada. Calendario generado para '+data+' equipos.');}
 catch(e){alert('No se pudo generar el calendario: '+(e.message||e));}
}
async function recordRelampagoResult(id){
 if(session?.role!=='admin')return alert('Solo administración puede registrar resultados de Relámpagos.');
 const home=Number($('relamp-home-'+id)?.value),away=Number($('relamp-away-'+id)?.value);
 if(!Number.isInteger(home)||!Number.isInteger(away)||home<0||away<0||home>99||away>99)return alert('Introduce un marcador válido entre 0 y 99.');
 if(!confirm('¿Publicar el resultado '+home+' - '+away+'? Se actualizarán calendario, clasificación y, si corresponde, playoffs.'))return;
 try{const {data,error}=await window.nexusSupabase.rpc('nexus_admin_set_relampago_result',{p_match_id:id,p_home_goals:home,p_away_goals:away});if(error)throw error;await renderRelampagos();alert('Resultado publicado. Calendario y clasificación actualizados.');}
 catch(e){alert('No se pudo guardar el resultado: '+(e.message||e));}
}
function nexusMexicoToday(){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
 return `${parts.year}-${parts.month}-${parts.day}`;
}
function nexusMexicoDateTimeToISO(value){
 if(!value)return null;
 const [date,time]=value.split('T');if(!date||!time)return null;
 const [y,m,d]=date.split('-').map(Number),[hh,mm]=time.split(':').map(Number);
 const guess=Date.UTC(y,m-1,d,hh,mm);
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).formatToParts(new Date(guess)).map(p=>[p.type,p.value]));
 const represented=Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day),Number(parts.hour),Number(parts.minute));
 return new Date(guess-(represented-guess)).toISOString();
}
function setRelampagoDefaultTimes(){
 const date=nexusMexicoToday();
 if($('nightDate')&&!$('nightDate').value)$('nightDate').value=date;
 if($('midnightDate')&&!$('midnightDate').value)$('midnightDate').value=date;
}

async function createRelampago(type){
 if(session?.role!=='admin')return alert('Solo administración puede crear torneos.');
 try{
  const seasonId=await nexusEnsureSeason(db.settings.currentSeason);
  const name=$(type==='night_session'?'nightName':'midnightName').value.trim();
  const dateValue=$(type==='night_session'?'nightDate':'midnightDate').value;
  const fixedTime=type==='night_session'?'21:00':'23:00';
  const startDate=dateValue?nexusMexicoDateTimeToISO(dateValue+'T'+fixedTime):null;
  const {data,error}=await window.nexusSupabase.rpc('nexus_create_relampago_empty',{p_name:name,p_type:type,p_season_id:seasonId,p_start_date:startDate});
  if(error)throw error;
  await renderRelampagos();
  alert('Relámpago creado con la tabla vacía y las inscripciones abiertas. Los DTs ya pueden registrar sus equipos.');
 }catch(e){console.error(e);alert('No se pudo crear el torneo: '+(e.message||e));}
}
async function generateNexusPlayoffs(){
 if(session?.role!=='admin')return alert('Solo administración puede generar playoffs.');
 try{const seasonId=await nexusEnsureSeason(db.settings.currentSeason);const {data,error}=await window.nexusSupabase.rpc('nexus_generate_playoffs',{p_season_id:seasonId});if(error)throw error;await renderPlayoffs();alert('Playoffs generados: '+data+' partidos de cuartos de final.');}catch(e){alert('No se pudieron generar los playoffs: '+(e.message||e));}
}
async function renderPlayoffs(){
 const el=$('playoffBracket');if(!el)return;const btn=$('generatePlayoffsBtn');if(btn)btn.style.display=session?.role==='admin'?'':'none';
 try{
  const seasonId=nexusSeasonId||await nexusEnsureSeason(db.settings.currentSeason);
  if(!seasonId){el.textContent='No hay temporada activa.';return;}
  const {data:ties,error}=await window.nexusSupabase.from('league_playoffs').select('*').eq('season_id',seasonId).order('created_at');
  if(error)throw error;
  if(!ties?.length){el.innerHTML='<div class="empty">Aún no se han generado los playoffs. Se habilitarán cuando la clasificación tenga ocho equipos.</div>';return;}
  const {data:games,error:ge}=await window.nexusSupabase.from('playoff_matches').select('*').in('playoff_id',ties.map(t=>t.id)).order('match_number');
  if(ge)throw ge;
  const names=new Map(db.teams.map(t=>[t.id,t.name]));
  el.innerHTML=ties.map(t=>{
    const gs=(games||[]).filter(g=>g.playoff_id===t.id);
    const title=t.round_name==='quarterfinal'?'Cuartos de final':t.round_name==='semifinal'?'Semifinal':'Final BO3';
    return '<div class="player" style="display:block"><b>'+title+': '+esc(names.get(t.team_a_id)||'Equipo')+' vs '+esc(names.get(t.team_b_id)||'Equipo')+'</b>'+
      '<small>Serie: '+(t.status==='finished'?'Finalizada':'En curso')+(t.winner_team_id?' · Ganador: '+esc(names.get(t.winner_team_id)||'Equipo'):'')+'</small>'+
      gs.map(g=>'<div class="player"><div><b>Partido '+g.match_number+': '+esc(names.get(g.home_team_id)||'Equipo')+' '+(g.status==='finished'?g.home_goals+' - '+g.away_goals:'vs')+' '+esc(names.get(g.away_team_id)||'Equipo')+'</b>'+
      '<small>'+(g.status==='finished'?'Resultado confirmado por ambos DT':t.status==='finished'?'No requerido · Serie finalizada':'Pendiente de reporte y confirmación de los dos DT')+'</small></div></div>').join('')+
      '</div>';
  }).join('');
 }catch(e){el.textContent='Error al cargar playoffs: '+(e.message||e);}
}
async function recordPlayoffResult(){return alert('Los partidos de playoffs se reportan desde Mi Equipo. El DT rival debe confirmar el acta para oficializar el resultado.');}
function renderLeague(){const adminTools=$('leagueAdminTools');if(adminTools)adminTools.style.display=session?.role==='admin'?'':'none';let ts=[...db.teams].filter(t=>(t.approvalStatus||'approved')==='approved').sort((a,b)=>a.pts===b.pts?(b.gf-b.ga)-(a.gf-a.ga):b.pts-a.pts);$('leagueTable').innerHTML='<table><thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>GF</th><th>GC</th><th>Pts</th></tr></thead><tbody>'+ts.map((t,i)=>`<tr><td>${t.position||i+1}</td><td><b>${esc(t.name)}</b></td><td>${t.played}</td><td>${t.w}</td><td>${t.d}</td><td>${t.l}</td><td>${t.gf}</td><td>${t.ga}</td><td><b>${t.pts}</b></td></tr>`).join('')+'</tbody></table>';const homeSelect=$('homeTeam');if(homeSelect)homeSelect.innerHTML=ordered().map(t=>`<option value='${t.id}'>${esc(t.name)}</option>`).join('');const awaySelect=$('awayTeam');if(awaySelect)awaySelect.innerHTML=ordered().map(t=>`<option value='${t.id}'>${esc(t.name)}</option>`).join('');renderLeagueHonors();$('results').innerHTML=(db.results||[]).map(r=>`<div class="player"><b>${esc(r.home)} ${r.hg} - ${r.ag} ${esc(r.away)}</b><small>${esc(r.date||'')}</small></div>`).join('');const fixtureEl=$('leagueFixtures');if(fixtureEl){const rows=[...(db.fixtures||[])].sort((a,b)=>a.round_number-b.round_number||a.leg-b.leg);fixtureEl.innerHTML=rows.map(f=>{const h=db.teams.find(t=>t.id===f.home_team_id),a=db.teams.find(t=>t.id===f.away_team_id),m=f.match;return `<div class="player"><div><b>J${f.round_number} · ${esc(h?.name||'Equipo')} ${m?.status==='finished'?`${m.home_goals} - ${m.away_goals}`:'vs'} ${esc(a?.name||'Equipo')}</b><small>Vuelta ${f.leg} · ${m?.status==='finished'?'Finalizado':'Pendiente'}</small></div></div>`}).join('')||'<div class="empty">Todavía no hay calendario. Administración puede generarlo cuando estén registrados los equipos.</div>';}const gen=$('generateLeagueScheduleBtn');if(gen)gen.style.display=session?.role==='admin'?'':'none';renderPlayoffs();}
async function generateLeagueSchedule(){return alert('Los calendarios oficiales se administran desde Competiciones, dentro de cada una de las tres ligas Nexus. El panel antiguo ya no genera calendarios globales.');}
async function addResult(){return alert('Los resultados oficiales se registran en el panel Partidos de cada DT y requieren la confirmación del equipo contrario.');}
function canWithdraw(){if(!db.settings.draftStartAt)return true;let cutoff=new Date(db.settings.draftStartAt).getTime()-(Number(db.settings.withdrawHours)||0)*3600000;return Date.now()<cutoff}
function selfWithdraw(){alert('Por seguridad, las bajas deben realizarse desde tu cuenta autenticada. Inicia sesión y utiliza “Retirar inscripción” en tu perfil de jugador.');}
async function adminRemovePlayer(id){if(session?.role!=='admin')return alert('Solo administración puede eliminar jugadores.');const p=db.players.find(x=>x.id===id);if(!p)return;if(!confirm('¿Retirar la inscripción de '+p.name+' en la temporada actual? La cuenta del jugador no será eliminada.'))return;try{const pick=db.picks.find(x=>x.player===id);if(pick?.id){const undone=await window.nexusSupabase.rpc('nexus_undo_draft_pick',{p_pick_id:pick.id});if(undone.error)throw undone.error;}else if(p.team){const removed=await window.nexusSupabase.from('team_members').delete().eq('profile_id',id).eq('membership_role','player');if(removed.error)throw removed.error;}const seasonId=await nexusGetActiveSeasonId();if(seasonId){const upd=await window.nexusSupabase.from('draft_registrations').update({status:'withdrawn'}).eq('season_id',seasonId).eq('profile_id',id).eq('status','registered');if(upd.error)throw upd.error;}await nexusLoadAdminData();log('Administrador retiró la inscripción de '+p.name);alert('Inscripción retirada en Supabase. La cuenta del jugador se conserva.');}catch(e){alert('No se pudo retirar la inscripción: '+(e.message||e));}}
function renderWithdrawals(){let deadline=db.settings.draftStartAt?new Date(new Date(db.settings.draftStartAt).getTime()-(Number(db.settings.withdrawHours)||0)*3600000).toLocaleString():'No definido';$('withdrawInfo').textContent='Fecha límite para darse de baja: '+deadline+'. '+(canWithdraw()?'Las bajas voluntarias están abiertas.':'El plazo de bajas voluntarias ha terminado.');$('withdrawRoster').innerHTML=db.players.map(p=>`<div class="player"><div><b>${esc(p.name)}</b><small>${p.pos} · ${esc(p.psn||'Sin ID')} · ${p.status==='picked'?'Fichado':'Disponible'}</small></div>${session?.role==='admin'?`<button class="btn danger small" onclick="adminRemovePlayer('${p.id}')">Eliminar</button>`:''}</div>`).join('')||'<div class="empty">Sin jugadores inscritos.</div>';$('withdrawHistory').innerHTML=db.withdrawals.map(w=>`<div class="player"><div><b>${esc(w.name)}</b><small>${esc(w.by)}</small></div><small>${esc(w.date)}</small></div>`).join('')||'<div class="empty">Sin bajas registradas.</div>'}
async function saveSettings(){db.settings.withdrawHours=Math.max(0,Number($('withdrawHours').value)||0);db.settings.draftStartAt=$('draftStartAt').value;db.settings.currentSeason=$('currentSeason').value.trim()||'Temporada 1';db.settings.seasonStart=$('seasonStart').value;db.settings.seasonEnd=$('seasonEnd').value;if(db.settings.seasonStart&&db.settings.seasonEnd&&new Date(db.settings.seasonEnd)<=new Date(db.settings.seasonStart))return alert('El fin de temporada debe ser posterior al inicio.');db.settings.duration=Math.max(10,Number($('duration').value)||60);db.settings.rounds=Math.max(1,Number($('rounds').value)||1);db.settings.mode=$('draftMode').value;db.settings.timeout=$('timeoutMode').value;remaining=db.settings.duration;log('Configuración actualizada');if(session?.role==='admin'){try{const seasonId=await nexusEnsureSeason(db.settings.currentSeason);const payload={season_id:seasonId,withdraw_window_hours:db.settings.withdrawHours,draft_start_at:db.settings.draftStartAt?new Date(db.settings.draftStartAt).toISOString():null,season_start:db.settings.seasonStart?new Date(db.settings.seasonStart).toISOString():null,season_end:db.settings.seasonEnd?new Date(db.settings.seasonEnd).toISOString():null,draft_duration_seconds:db.settings.duration,draft_rounds:db.settings.rounds,draft_mode:db.settings.mode,draft_timeout_mode:db.settings.timeout,draft_started:!!db.started,draft_current_turn:Math.max(0,Number(db.turn)||0),draft_remaining_seconds:Math.max(0,Number(remaining)||0),draft_turn_started_at:new Date().toISOString()};const {error}=await window.nexusSupabase.from('league_settings').upsert(payload,{onConflict:'season_id'});if(error)throw error;nexusStatus('SUPABASE CONECTADO · CONFIGURACIÓN GUARDADA');}catch(e){alert('No se pudo guardar la configuración en Supabase: '+(e.message||e));return;}}save();alert('Configuración guardada en Supabase. La ventana de mitad de temporada se calculará automáticamente y durará 5 días.')}
function exportData(){let blob=new Blob([JSON.stringify(db,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='draft-pro-respaldo.json';a.click();URL.revokeObjectURL(a.href)}
function importData(e){let f=e.target.files[0];if(!f)return;let r=new FileReader();r.onload=()=>{try{db=JSON.parse(r.result);remaining=db.settings.duration||60;save();alert('Copia local importada en este navegador. No se han modificado los registros de Supabase.')}catch{alert('Archivo no válido.')}};r.readAsText(f)}
function clearAll(){if(session?.role!=='admin')return alert('Solo administración puede limpiar la caché local.');if(!confirm('Esto solo borrará la copia local de este navegador. Los datos de Supabase NO se borrarán. ¿Continuar?'))return;clearInterval(ticker);localStorage.removeItem('draftpro_v1');location.reload()}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function renderPublicRecent(){const el=$('publicRecent');if(!el)return;$('publicRecent').innerHTML=[...db.players].filter(p=>p.source==='public').slice(-8).reverse().map(p=>`<div class="player"><div><b>${esc(p.name)}</b><small>${p.pos} · ${esc(p.psn||'')}</small></div><span class="pill">${p.status==='available'?'Disponible':p.status==='picked'?'Fichado':'Agente libre'}</span></div>`).join('')||'<div class="empty">Todavía no hay inscripciones.</div>'}
async function renderMembershipRequests(){const el=$('membershipRequests');if(!el)return;if(session?.role!=='admin'){el.innerHTML='';return;}el.textContent='Consultando solicitudes…';try{const [prem,slots]=await Promise.all([window.nexusSupabase.from('player_memberships').select('*').order('created_at',{ascending:false}).limit(50),window.nexusSupabase.from('team_extra_slots').select('*').order('created_at',{ascending:false}).limit(50)]);for(const r of [prem,slots])if(r.error)throw r.error;const profileIds=(prem.data||[]).map(x=>x.profile_id);const prof=profileIds.length?await window.nexusSupabase.from('profiles').select('id,gamertag').in('id',profileIds):{data:[],error:null};if(prof.error)throw prof.error;const pn=new Map((prof.data||[]).map(x=>[x.id,x.gamertag]));const teamNames=new Map(db.teams.map(x=>[x.id,x.name]));el.innerHTML='<h3>Solicitudes NEXUS PREMIUM</h3>'+((prem.data||[]).map(x=>`<div class="player"><div><b>${esc(pn.get(x.profile_id)||'Jugador')}</b><small>$99 MXN/mes · ${esc(x.status)}</small></div>${x.status==='pending'?`<button class="btn small primary" onclick="resolveMembership('${x.id}','premium',true)">Confirmar pago y activar</button>`:''}</div>`).join('')||'<div class="empty">Sin solicitudes Premium.</div>')+'<h3 style="margin-top:16px">Solicitudes EXTRA SLOTS</h3>'+((slots.data||[]).map(x=>`<div class="player"><div><b>${esc(teamNames.get(x.team_id)||'Equipo')}</b><small>${x.quantity} plazas · $${x.quantity*49} MXN · ${esc(x.status)}</small></div>${x.status==='pending'?`<button class="btn small primary" onclick="resolveMembership('${x.id}','slots',true)">Confirmar pago y activar</button>`:''}</div>`).join('')||'<div class="empty">Sin solicitudes de plazas adicionales.</div>');}catch(e){el.textContent='No se pudieron cargar solicitudes: '+(e.message||e);}}
async function resolveMembership(id,type,approve){if(session?.role!=='admin')return alert('Solo administración puede confirmar pagos.');if(!confirm('Confirma que verificaste el pago fuera de la plataforma. ¿Activar esta solicitud?'))return;try{if(type==='premium'){const {data,error}=await window.nexusSupabase.from('player_memberships').update({status:'active',starts_at:new Date().toISOString(),ends_at:new Date(Date.now()+30*86400000).toISOString()}).eq('id',id).eq('status','pending').select('profile_id').single();if(error)throw error;if(!data)throw new Error('La solicitud ya fue procesada.');const player=db.players.find(p=>p.id===data.profile_id);if(player)player.membership='premium';}else{const {data,error}=await window.nexusSupabase.from('team_extra_slots').update({status:'active',updated_at:new Date().toISOString()}).eq('id',id).eq('status','pending').select('team_id,quantity').single();if(error)throw error;if(!data)throw new Error('La solicitud ya fue procesada.');const team=db.teams.find(t=>t.id===data.team_id);if(team){team.extraSlots=Math.min(3,Number(data.quantity)||0);team.extraSlotSeason=db.settings.currentSeason;}}save();await renderMembershipRequests();alert('Solicitud activada después de la confirmación manual del pago.');}catch(e){alert('No se pudo activar: '+(e.message||e));}}
function renderAll(){
 if($('mTeams'))$('mTeams').textContent=db.teams.length;
 if($('mFree'))$('mFree').textContent=db.players.filter(p=>p.status==='available'||p.status==='free').length;
 if($('homeStatus'))$('homeStatus').textContent=db.teams.length+' equipos y '+db.players.length+' jugadores registrados en NEXUS.';
 if($('activity'))$('activity').innerHTML=db.activity.map(x=>'<div class="player">'+esc(x)+'</div>').join('')||'Todavía no hay movimientos.';
 renderPlayers();renderTeams();renderMarket();renderTransferRequests();renderMembershipRequests();renderLeague();
 if($('relampagos')?.classList.contains('active'))renderRelampagos();
 renderDTRequests();renderPublicRecent();renderPlayerProfile();
 if(session?.role==='dt')renderMyTeam();
 if($('currentSeason'))$('currentSeason').value=db.settings.currentSeason||'Temporada 1';
 if($('seasonStart'))$('seasonStart').value=db.settings.seasonStart||'';
 if($('seasonEnd'))$('seasonEnd').value=db.settings.seasonEnd||'';
 if($('membershipStats'))$('membershipStats').textContent='Las solicitudes y activaciones se consultan desde los registros de Supabase. Los beneficios solo se activan después de que administración confirme el pago.';
 if($('membershipAdmin'))$('membershipAdmin').style.display=session?.role==='admin'?'':'none';
 nexusDecorateInterface();
}
// Vista pública completa: abre la página principal y deja disponibles todos los apartados.
// No fuerza una sesión de jugador ni entra al Centro de operaciones.
session = {role:'visitor', user:'Visitante'};
playerSessionId = null;
localStorage.setItem('draftpro_v1', JSON.stringify(db));
$('loginGate').style.display='none';
$('appShell').classList.remove('hidden');
document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id==='inicio'));
document.querySelectorAll('nav button[data-view]').forEach(b=>{
  b.style.display='';
  b.classList.toggle('active',b.dataset.view==='inicio');
});
try { setRelampagoDefaultTimes(); renderAll(); nexusLoadPublicData(); } catch(err) { console.warn('Render público parcial:',err); }
nexusInstallGoogleAccessButtons();
window.nexusSupabase.auth.onAuthStateChange((event)=>{if(['SIGNED_IN','INITIAL_SESSION','TOKEN_REFRESHED'].includes(event))setTimeout(nexusRestoreAdminAfterOAuth,0);});
setTimeout(nexusRestoreAdminAfterOAuth,250);

