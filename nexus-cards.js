/* NEXUS CARD COLLECTION — themed player cards, packs, album and peer market. */
(function(){
  const $=id=>document.getElementById(id);
  const state={userId:null,wallet:0,editions:[],packs:[],cards:[],inventory:[],listings:[],history:[],challenges:[],claims:[],tradeOffers:[],players:[],editionById:new Map(),cardById:new Map(),busy:false};
  const escCard=s=>typeof esc==='function'?esc(String(s??'')):String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=n=>new Intl.NumberFormat('es-MX').format(Number(n)||0);
  const rarityLabel={normal:'Normal',silver:'Plata',gold:'Oro',elite:'Élite',totw:'Equipo de la semana',mvp:'MVP',legend:'Leyenda',champion:'Campeón',event:'Especial de evento'};
  const rarityClass={normal:'normal',silver:'silver',gold:'gold',elite:'elite',totw:'totw',mvp:'mvp',legend:'legend',champion:'champion',event:'event'};
  const edition=id=>state.editionById.get(id)||{};
  const cardMarkup=(c,inventoryId)=>{
    const e=edition(c.edition_id),player=state.players.find(p=>p.id===c.profile_id)||{};
    const visual=c.visual_config_snapshot||e.visual_config||{},theme=String(c.theme_key_snapshot||e.theme_key||'').toLowerCase().replace(/[^a-z0-9_-]/g,'');
    const editionTitle=c.edition_title_snapshot||e.title||'NEXUS EDITION';
    const stats=c.stats&&typeof c.stats==='object'?Object.entries(c.stats).slice(0,4):[];
    const duplicates=inventoryId?state.inventory.filter(i=>i.owner_profile_id===state.userId&&i.player_card_id===c.id&&i.status==='owned').length:0;
    return '<article class="npl-collect-card rarity-'+(rarityClass[c.rarity]||'normal')+' theme-'+theme+'"><div class="npl-card-top"><span>'+escCard(editionTitle)+'</span><b>'+escCard(c.overall)+'</b></div><div class="npl-card-player"><div class="npl-card-position">'+escCard(c.position)+'</div><div class="npl-card-avatar">'+(player.avatar_url?'<img src="'+escCard(player.avatar_url)+'" alt="">':'<span>✦</span>')+'</div><strong>'+escCard(player.gamertag||'Jugador NEXUS')+'</strong><small>'+escCard(rarityLabel[c.rarity]||c.rarity)+'</small></div><div class="npl-card-stats">'+stats.map(([k,v])=>'<span><b>'+escCard(v)+'</b><small>'+escCard(k)+'</small></span>').join('')+'</div><div class="npl-card-foot"><span>'+escCard(c.card_code)+'</span><span>'+escCard(e.theme_key||'NEXUS')+'</span></div>'+(inventoryId?'<button class="btn small" onclick="nexusCardsList(\''+inventoryId+'\')">Poner en mercado</button>'+(duplicates>1?'<button class="btn small" onclick="nexusCardsExchange(\''+inventoryId+'\')">Intercambiar duplicado · créditos</button>':''):'')+'</article>';
  };
  function render(){
    const wallet=$('nexusCardsWallet');if(wallet)wallet.textContent=fmt(state.wallet)+' créditos';
    const editions=$('nexusCardsEditionFilter');if(editions){const value=editions.value;editions.innerHTML='<option value="">Todas las ediciones</option>'+state.editions.map(e=>'<option value="'+escCard(e.id)+'">'+escCard(e.title)+'</option>').join('');editions.value=value;}
    const gallery=$('nexusCardsGallery');if(gallery){
      const filter=$('nexusCardsRarityFilter')?.value||'',editionFilter=editions?.value||'',query=($('nexusCardsSearch')?.value||'').toLowerCase();
      const rows=state.inventory.filter(i=>i.owner_profile_id===state.userId&&i.status==='owned').map(i=>({i,c:state.cardById.get(i.player_card_id)})).filter(x=>x.c).filter(x=>(!filter||x.c.rarity===filter)&&(!editionFilter||x.c.edition_id===editionFilter));
      const html=rows.filter(x=>{const p=state.players.find(y=>y.id===x.c.profile_id);return !query||String(p?.gamertag||'').toLowerCase().includes(query)||x.c.card_code.toLowerCase().includes(query);}).map(x=>cardMarkup(x.c,x.i.id)).join('');
      gallery.innerHTML=html||'<div class="empty">Tu galería está vacía. Abre tu primer sobre o consigue cartas en el mercado.</div>';
      const count=$('nexusCardsCount');if(count)count.textContent=state.inventory.length+' cartas · '+new Set(state.inventory.map(i=>i.player_card_id)).size+' distintas';
    }
    const packs=$('nexusCardsPacks');if(packs)packs.innerHTML=state.packs.map(p=>{const e=edition(p.edition_id),weights=p.rarity_weights||{},available=Object.entries(weights).filter(([k,v])=>Number(v)>0&&state.cards.some(c=>c.edition_id===p.edition_id&&c.rarity===k)),total=available.reduce((sum,[,v])=>sum+Number(v),0);return '<article class="card npl-pack"><div class="eyebrow">'+escCard(e.title||'EDICIÓN NEXUS')+'</div><h3>'+escCard(p.name)+'</h3><p>'+escCard(p.description||'Sobre de '+p.cards_per_pack+' cartas.')+'</p><p><b>'+fmt(p.price_credits)+' créditos</b> · '+p.cards_per_pack+' cartas</p><details><summary>Probabilidades por rareza</summary><ul>'+available.map(([k,v])=>'<li>'+escCard(rarityLabel[k]||k)+': '+(total?((Number(v)/total)*100).toFixed(2):'0.00')+'%</li>').join('')+'</ul><small>La probabilidad efectiva se calcula sobre la suma de los pesos y las cartas disponibles.</small></details><button class="btn primary" onclick="nexusCardsOpenPack(\''+p.id+'\')">Abrir sobre</button></article>';}).join('')||'<div class="empty">No hay sobres activos en este momento.</div>';
    const challenges=$('nexusCardsChallenges');if(challenges)challenges.innerHTML=state.challenges.filter(ch=>(!ch.starts_at||new Date(ch.starts_at).getTime()<=Date.now())&&(!ch.ends_at||new Date(ch.ends_at).getTime()>Date.now())).map(ch=>{const owned=state.inventory.filter(i=>i.owner_profile_id===state.userId&&i.status==='owned');let progress=0;if(ch.challenge_type==='total_cards')progress=owned.length;else if(ch.challenge_type==='unique_cards')progress=new Set(owned.map(i=>i.player_card_id)).size;else if(ch.challenge_type==='rarity'||ch.challenge_type==='card_type')progress=owned.filter(i=>{const c=state.cardById.get(i.player_card_id);return c&&(ch.challenge_type==='rarity'?c.rarity===ch.filter_value:c.card_type===ch.filter_value);}).length;else if(ch.challenge_type==='collection_set')progress=new Set(owned.filter(i=>ch.required_card_ids.includes(i.player_card_id)).map(i=>i.player_card_id)).size;const claimed=state.claims.some(x=>x.challenge_id===ch.id);return '<article class="card"><div class="eyebrow">'+(claimed?'RECOMPENSA RECLAMADA':'DESAFÍO DE COLECCIÓN')+'</div><h3>'+escCard(ch.title)+'</h3><p>'+escCard(ch.description||'Completa el objetivo para obtener créditos.')+'</p><p><b>'+progress+' / '+ch.target_value+'</b> · '+fmt(ch.reward_credits)+' créditos</p><button class="btn '+(progress>=ch.target_value&&!claimed?'primary':'')+'" '+(progress<ch.target_value||claimed?'disabled':'')+' onclick="nexusCardsClaimChallenge(\''+ch.id+'\')">'+(claimed?'Completado':progress>=ch.target_value?'Reclamar recompensa':'En progreso')+'</button></article>';}).join('')||'<div class="empty">No hay desafíos activos.</div>';
    const market=$('nexusCardsMarket');if(market)market.innerHTML=state.listings.map(l=>{const inv=state.inventory.find(i=>i.id===l.inventory_id),c=state.cardById.get(inv?.player_card_id);if(!c)return '';const p=state.players.find(x=>x.id===c.profile_id)||{};return '<article class="card npl-market-item"><div><b>'+escCard(p.gamertag||'Jugador NEXUS')+'</b><small>'+escCard(rarityLabel[c.rarity]||c.rarity)+' · '+escCard(c.overall)+' GRL · '+escCard(c.position)+'</small></div><b>'+fmt(l.price_credits)+' créditos</b>'+(l.seller_profile_id===state.userId?'<button class="btn small" onclick="nexusCardsCancel(\''+l.id+'\')">Retirar publicación</button>':'<button class="btn primary small" onclick="nexusCardsBuy(\''+l.id+'\')">Comprar carta</button>')+'</article>';}).join('')||'<div class="empty">No hay cartas publicadas en el mercado.</div>';
    const select=$('nexusCardsAdminPlayer');if(select){const value=select.value;select.innerHTML=state.players.map(p=>'<option value="'+escCard(p.id)+'">'+escCard(p.gamertag)+'</option>').join('');if(state.players.some(p=>p.id===value))select.value=value;}
    const edSelect=$('nexusCardsAdminEdition');if(edSelect){const value=edSelect.value;edSelect.innerHTML=state.editions.map(e=>'<option value="'+escCard(e.id)+'">'+escCard(e.title)+'</option>').join('');if(state.editions.some(e=>e.id===value))edSelect.value=value;}
    const packSelect=$('nexusCardsPackEdition');if(packSelect){const value=packSelect.value;packSelect.innerHTML=state.editions.map(e=>'<option value="'+escCard(e.id)+'">'+escCard(e.title)+'</option>').join('');if(state.editions.some(e=>e.id===value))packSelect.value=value;}
    const admin=$('nexusCardsAdmin');if(admin)admin.style.display=session?.role==='admin'?'':'none';
    const history=$('nexusCardsHistory');if(history)history.innerHTML=state.history.map(x=>'<div class="player"><div><b>'+(x.record_type==='transaction'?(x.transaction_type==='market'?'Compra/venta de carta':x.transaction_type==='duplicate_exchange'?'Duplicado intercambiado':x.transaction_type==='trade'?'Intercambio completado':x.transaction_type==='pack'?'Sobre abierto':'Recompensa'):(x.transfer_type==='market'?'Transferencia de mercado':x.transfer_type==='duplicate_exchange'?'Duplicado intercambiado':x.transfer_type==='trade'?'Intercambio completado':'Carta añadida a colección'))+'</b><small>'+new Date(x.created_at).toLocaleString('es-MX')+'</small></div><span class="pill">'+(x.record_type==='transaction'?fmt(x.amount_credits)+' créditos':(x.previous_owner_id?'Transferida':'Nueva'))+'</span></div>').join('')||'<p class="muted">Tu historial aparecerá aquí cuando obtengas o transfieras cartas.</p>';
    const recipient=$('nexusTradeRecipient'),recipientId=recipient?.value||'';
    if(recipient){const old=recipient.value;recipient.innerHTML=state.players.filter(p=>p.id!==state.userId).map(p=>'<option value="'+escCard(p.id)+'">'+escCard(p.gamertag)+'</option>').join('');if(state.players.some(p=>p.id===old))recipient.value=old;}
    const offered=$('nexusTradeOffered');if(offered){const old=offered.value;offered.innerHTML=state.inventory.filter(i=>i.owner_profile_id===state.userId&&i.status==='owned').map(i=>{const c=state.cardById.get(i.player_card_id);return c?'<option value="'+escCard(i.id)+'">'+escCard(c.card_code)+' · '+escCard(c.edition_title_snapshot||edition(c.edition_id).title||'')+'</option>':'';}).join('');if(state.inventory.some(i=>i.id===old&&i.owner_profile_id===state.userId))offered.value=old;}
    const requested=$('nexusTradeRequested');if(requested){const old=requested.value,chosen=recipient?.value||'';requested.innerHTML=state.cards.filter(c=>!chosen||c.profile_id===chosen).map(c=>{const p=state.players.find(x=>x.id===c.profile_id)||{};return '<option value="'+escCard(c.id)+'">'+escCard(p.gamertag||'Jugador')+' · '+escCard(c.card_code)+' · '+escCard(rarityLabel[c.rarity]||c.rarity)+'</option>';}).join('');if(state.cards.some(c=>c.id===old))requested.value=old;}
    const tradeList=$('nexusCardsTrades');if(tradeList){tradeList.innerHTML=state.tradeOffers.map(o=>{const incoming=o.recipient_profile_id===state.userId,otherId=incoming?o.proposer_profile_id:o.recipient_profile_id,other=state.players.find(p=>p.id===otherId)||{},offeredInv=state.inventory.find(i=>i.id===o.offered_inventory_id),offeredCard=state.cardById.get(offeredInv?.player_card_id),requestedCard=state.cardById.get(o.requested_player_card_id),requestedPlayer=state.players.find(p=>p.id===requestedCard?.profile_id)||{};return '<article class="card"><div class="eyebrow">'+(incoming?'INTERCAMBIO RECIBIDO':'INTERCAMBIO ENVIADO')+' · '+escCard(o.status)+'</div><h3>'+escCard(other.gamertag||'Jugador NEXUS')+'</h3><p>Ofrece: '+escCard(offeredCard?.card_code||'Carta no disponible')+' ('+escCard(offeredCard?.edition_title_snapshot||edition(offeredCard?.edition_id).title||'')+')</p><p>Solicita: '+escCard(requestedPlayer.gamertag||'Jugador')+' · '+escCard(requestedCard?.card_code||'Carta')+'</p><p class="muted">'+escCard(o.message||'Sin mensaje')+'</p>'+(o.status==='pending'&&incoming?'<button class="btn primary small" data-trade-accept="'+o.id+'">Aceptar intercambio</button> <button class="btn small" data-trade-reject="'+o.id+'">Rechazar</button>':o.status==='pending'?'<button class="btn small" data-trade-cancel="'+o.id+'">Cancelar propuesta</button>':'')+'</article>';}).join('')||'<div class="empty">Todavía no tienes propuestas de intercambio.</div>';tradeList.querySelectorAll('[data-trade-accept]').forEach(b=>b.addEventListener('click',()=>respondTrade(b.dataset.tradeAccept,true)));tradeList.querySelectorAll('[data-trade-reject]').forEach(b=>b.addEventListener('click',()=>respondTrade(b.dataset.tradeReject,false)));tradeList.querySelectorAll('[data-trade-cancel]').forEach(b=>b.addEventListener('click',()=>cancelTrade(b.dataset.tradeCancel)));}
    const status=$('nexusCardsStatus');if(status)status.textContent=state.userId?'Colección sincronizada':'Inicia sesión para abrir sobres, comprar y administrar tu colección.';
  }
  async function load(){
    if(state.busy)return;state.busy=true;
    try{
      const auth=await supabase.auth.getUser();state.userId=auth.data?.user?.id||null;
      const [e,p,c,players]=await Promise.all([
        supabase.from('nexus_card_editions').select('*').in('status',['active','scheduled']).order('starts_at',{ascending:false}),
        supabase.from('nexus_card_packs').select('*').eq('is_active',true).order('created_at',{ascending:false}),
        supabase.from('nexus_player_cards').select('*').eq('is_active',true).order('overall',{ascending:false}).limit(1000),
        supabase.from('public_player_directory').select('id,gamertag,avatar_url,primary_position,team_name').limit(500)
      ]);
      for(const r of [e,p,c,players])if(r.error)throw r.error;
      state.editions=e.data||[];state.packs=p.data||[];state.cards=c.data||[];state.players=players.data||[];
      state.editionById=new Map(state.editions.map(x=>[x.id,x]));state.cardById=new Map(state.cards.map(x=>[x.id,x]));
      if(state.userId){
        const [w,i,l,t,hist,ch,cl,tr]=await Promise.all([
          supabase.from('nexus_card_wallets').select('balance').eq('profile_id',state.userId).maybeSingle(),
          supabase.from('nexus_card_inventory').select('id,owner_profile_id,player_card_id,acquired_via,status,acquired_at').eq('owner_profile_id',state.userId).eq('status','owned').order('acquired_at',{ascending:false}).limit(500),
          supabase.from('nexus_card_market_listings').select('id,inventory_id,seller_profile_id,price_credits,created_at').eq('status','active').order('created_at',{ascending:false}).limit(100),
          supabase.from('nexus_card_transactions').select('id,inventory_id,buyer_profile_id,seller_profile_id,amount_credits,transaction_type,created_at').or('buyer_profile_id.eq.'+state.userId+',seller_profile_id.eq.'+state.userId).order('created_at',{ascending:false}).limit(100),
          supabase.from('nexus_card_ownership_history').select('id,inventory_id,previous_owner_id,new_owner_id,transfer_type,created_at').or('previous_owner_id.eq.'+state.userId+',new_owner_id.eq.'+state.userId).order('created_at',{ascending:false}).limit(100),
          supabase.from('nexus_card_challenges').select('*').eq('is_active',true).order('created_at',{ascending:false}),
          supabase.from('nexus_card_challenge_claims').select('challenge_id,profile_id,progress,reward_credits,created_at').eq('profile_id',state.userId),
          supabase.from('nexus_card_trade_offers').select('id,proposer_profile_id,recipient_profile_id,offered_inventory_id,requested_player_card_id,message,status,created_at').or('proposer_profile_id.eq.'+state.userId+',recipient_profile_id.eq.'+state.userId).order('created_at',{ascending:false}).limit(100)
        ]);
        if(w.error)throw w.error;if(i.error)throw i.error;if(l.error)throw l.error;if(t.error)throw t.error;if(hist.error)throw hist.error;if(ch.error)throw ch.error;if(cl.error)throw cl.error;if(tr.error)throw tr.error;
        state.wallet=w.data?.balance||0;state.inventory=i.data||[];state.listings=l.data||[];state.history=(hist.data||[]).map(x=>({...x,record_type:'ownership'})).concat((t.data||[]).map(x=>({...x,record_type:'transaction'}))).sort((a,b)=>new Date(b.created_at)-new Date(a.created_at));state.challenges=ch.data||[];state.claims=cl.data||[];state.tradeOffers=tr.data||[];
      }else{state.wallet=0;state.inventory=[];state.history=[];state.claims=[];state.tradeOffers=[];const [l,ch]=await Promise.all([supabase.from('nexus_card_market_listings').select('id,inventory_id,seller_profile_id,price_credits,created_at').eq('status','active').order('created_at',{ascending:false}).limit(100),supabase.from('nexus_card_challenges').select('*').eq('is_active',true).order('created_at',{ascending:false})]);if(l.error)throw l.error;if(ch.error)throw ch.error;state.listings=l.data||[];state.challenges=ch.data||[];}
      const ids=[...new Set(state.listings.map(x=>x.inventory_id).concat(state.tradeOffers.map(x=>x.offered_inventory_id)))];
      if(ids.length){const {data,error}=await supabase.from('nexus_card_inventory').select('id,owner_profile_id,player_card_id,acquired_via,status,acquired_at').in('id',ids);if(error)throw error;for(const item of data||[])if(!state.inventory.some(x=>x.id===item.id))state.inventory.push(item);}
      render();
    }catch(e){console.warn('NEXUS Card Collection:',e);const s=$('nexusCardsStatus');if(s)s.textContent='No se pudo cargar la colección. Comprueba que la migración de Card Collection esté aplicada.';}
    finally{state.busy=false;}
  }
  async function openPack(id){
    if(!state.userId)return alert('Inicia sesión para abrir sobres.');
    const {data,error}=await supabase.rpc('nexus_open_card_pack',{p_pack_id:id});
    if(error)return alert(error.message);
    const cards=Array.isArray(data)?data:[];
    await load();
    if(cards.length){const content=cards.map(x=>{const c=state.cardById.get(x.player_card_id);return c?cardMarkup(c,null):'<div class="card">'+escCard(x.card_code)+' · '+escCard(rarityLabel[x.rarity]||x.rarity)+'</div>';}).join('');const modal=document.createElement('div');modal.className='npl-pack-reveal';modal.innerHTML='<div class="npl-pack-reveal-panel"><button class="btn" onclick="this.closest(\'.npl-pack-reveal\').remove()">Cerrar ✕</button><h2>¡Sobre abierto!</h2><div class="npl-pack-reveal-cards">'+content+'</div></div>';document.body.appendChild(modal);}
  }
  async function listCard(id){
    if(!state.userId)return alert('Inicia sesión para publicar una carta.');
    const inv=state.inventory.find(x=>x.id===id);if(!inv||inv.owner_profile_id!==state.userId)return alert('No se encontró esa carta en tu colección.');
    const price=Number(prompt('¿A cuántos créditos quieres publicar esta carta?'));
    if(!Number.isSafeInteger(price)||price<1)return;
    const {error}=await supabase.rpc('nexus_list_card_for_sale',{p_inventory_id:id,p_price:price});
    if(error)return alert(error.message);await load();
  }
  async function buy(id){
    if(!state.userId)return alert('Inicia sesión para comprar cartas.');
    if(!confirm('¿Confirmas la compra de esta carta? Se descontarán los créditos de tu cartera.'))return;
    const {error}=await supabase.rpc('nexus_buy_card_listing',{p_listing_id:id});
    if(error)return alert(error.message);await load();alert('Carta adquirida y añadida a tu galería.');
  }
  async function exchangeDuplicate(id){if(!state.userId)return alert('Inicia sesión para intercambiar cartas.');if(!confirm('¿Intercambiar esta copia duplicada por créditos? Se conservará al menos una copia de esa carta.'))return;const {data,error}=await supabase.rpc('nexus_exchange_duplicate_card',{p_inventory_id:id});if(error)return alert(error.message);await load();alert('Duplicado intercambiado: '+fmt(data)+' créditos.');}
  async function claimChallenge(id){if(!state.userId)return alert('Inicia sesión para reclamar desafíos.');const {data,error}=await supabase.rpc('nexus_claim_card_challenge',{p_challenge_id:id});if(error)return alert(error.message);await load();alert('¡Desafío completado! Recibiste '+fmt(data?.reward_credits||0)+' créditos.');}
  async function createChallenge(){if(session?.role!=='admin')return;const title=$('nexusChallengeTitle').value.trim(),type=$('nexusChallengeType').value,target=Number($('nexusChallengeTarget').value),filter=$('nexusChallengeFilter').value.trim(),reward=Number($('nexusChallengeReward').value),description=$('nexusChallengeDescription').value.trim();let ids=[];try{ids=JSON.parse($('nexusChallengeCards').value||'[]');if(!Array.isArray(ids)||ids.some(x=>typeof x!=='string'))throw new Error();}catch(_){return alert('La lista de cartas del set debe ser un arreglo JSON de IDs.');}if(title.length<3||!Number.isInteger(target)||target<1||!Number.isSafeInteger(reward)||reward<1)return alert('Completa título, objetivo y recompensa.');if(['rarity','card_type'].includes(type)&&!filter)return alert('Indica la rareza o tipo que se debe reunir.');if(type==='collection_set'&&!ids.length)return alert('Agrega los IDs de cartas que forman el set.');const auth=await supabase.auth.getUser();const {error}=await supabase.from('nexus_card_challenges').insert({title,description:description||null,challenge_type:type,target_value:target,filter_value:filter||null,required_card_ids:ids,reward_credits:reward,is_active:true,created_by:auth.data?.user?.id});if(error)return alert(error.message);await load();alert('Desafío de colección publicado.');}
  async function createTrade(){if(!state.userId)return alert('Inicia sesión para proponer intercambios.');const recipient=$('nexusTradeRecipient').value,offered=$('nexusTradeOffered').value,requested=$('nexusTradeRequested').value,message=$('nexusTradeMessage').value.trim();if(!recipient||!offered||!requested)return alert('Selecciona jugador, carta ofrecida y carta solicitada.');const {error}=await supabase.rpc('nexus_create_card_trade_offer',{p_recipient_profile_id:recipient,p_offered_inventory_id:offered,p_requested_player_card_id:requested,p_message:message||null});if(error)return alert(error.message);await load();alert('Propuesta de intercambio enviada.');}
  async function respondTrade(id,accept){const {error}=await supabase.rpc('nexus_respond_card_trade_offer',{p_offer_id:id,p_accept:accept});if(error)return alert(error.message);await load();alert(accept?'Intercambio completado. Las dos cartas cambiaron de propietario.':'Propuesta rechazada.');}
  async function cancelTrade(id){const {error}=await supabase.rpc('nexus_cancel_card_trade_offer',{p_offer_id:id});if(error)return alert(error.message);await load();}
  async function cancel(id){const {error}=await supabase.rpc('nexus_cancel_card_listing',{p_listing_id:id});if(error)return alert(error.message);await load();}
  async function createEdition(){
    if(session?.role!=='admin')return;
    const key=$('nexusCardsEditionKey').value.trim(),title=$('nexusCardsEditionTitle').value.trim(),theme=currentThemeKey();
    if(key.length<3||title.length<3||theme.length<2)return alert('Completa clave, nombre y tema visual.');
    const {error}=await supabase.from('nexus_card_editions').insert({edition_key:key,title,theme_key:theme,description:$('nexusCardsEditionDescription').value.trim()||null,status:'active',visual_config:{}});
    if(error)return alert(error.message);await load();alert('Edición creada. Usa el mismo identificador de tema visual que utiliza la página.');
  }
  async function createCard(){
    if(session?.role!=='admin')return;
    const code=$('nexusCardsCardCode').value.trim(),profile=$('nexusCardsAdminPlayer').value,editionId=$('nexusCardsCardEdition').value;
    const overall=Number($('nexusCardsOverall').value),position=$('nexusCardsPosition').value,rarity=$('nexusCardsRarity').value,cardType=$('nexusCardsType').value,sourceType=$('nexusCardsSourceType').value,sourceRef=$('nexusCardsSourceRef').value.trim();
    if(!code||!profile||!editionId||!Number.isInteger(overall)||overall<1||overall>99)return alert('Completa los datos de la carta.');
    if(cardType!=='base'&&(sourceRef.length<3||sourceType==='manual'))return alert('Las cartas especiales necesitan una fuente y referencia verificable de partido, premio, competición o evento.');
    let stats={};try{stats=JSON.parse($('nexusCardsStats').value||'{}');if(!stats||Array.isArray(stats)||typeof stats!=='object')throw new Error();}catch(_){return alert('Las estadísticas deben ser un objeto JSON válido.');}
    const e=edition(editionId);if(!e.id)return alert('Selecciona una edición válida.');
    const {error}=await supabase.from('nexus_player_cards').insert({profile_id:profile,edition_id:editionId,card_code:code,edition_title_snapshot:e.title,theme_key_snapshot:e.theme_key,visual_config_snapshot:e.visual_config||{},card_type:cardType,rarity,overall,position,stats,source_type:sourceType,source_ref:sourceRef||null,is_active:true});
    if(error)return alert(error.message);await load();alert('Carta creada y disponible en la colección.');
  }
  async function createPack(){
    if(session?.role!=='admin')return;
    const name=$('nexusCardsPackName').value.trim(),edition=$('nexusCardsPackEdition').value,price=Number($('nexusCardsPackPrice').value),count=Number($('nexusCardsPackCount').value);
    let weights={};try{weights=JSON.parse($('nexusCardsPackWeights').value||'{}');if(!weights||Array.isArray(weights)||typeof weights!=='object'||Object.values(weights).some(v=>!Number.isFinite(Number(v))||Number(v)<0))throw new Error();}catch(_){return alert('Configura las probabilidades con un objeto JSON válido y pesos positivos.');}
    if(name.length<3||!edition||!Number.isSafeInteger(price)||price<0||!Number.isInteger(count)||count<1||count>10||!Object.values(weights).some(v=>Number(v)>0))return alert('Revisa el nombre, edición, precio, cantidad y probabilidades.');
    const available=new Set(state.cards.filter(c=>c.edition_id===edition).map(c=>c.rarity));const unavailable=Object.entries(weights).filter(([k,v])=>Number(v)>0&&!available.has(k)).map(([k])=>k);if(unavailable.length)return alert('No hay cartas disponibles para estas rarezas en la edición elegida: '+unavailable.join(', '));
    const {error}=await supabase.from('nexus_card_packs').insert({name,edition_id:edition,price_credits:price,cards_per_pack:count,rarity_weights:weights,is_active:true});
    if(error)return alert(error.message);await load();alert('Sobre creado y publicado.');
  }
  async function generateBase(){if(session?.role!=='admin')return;const editionId=$('nexusCardsAdminEdition').value;if(!editionId)return alert('Selecciona una edición activa.');if(!confirm('Se generará una carta base de colección para cada jugador que aún no tenga una en esta edición. El GRL base será 60 y no representa estadísticas competitivas.'))return;const {data,error}=await supabase.rpc('nexus_generate_base_cards',{p_edition_id:editionId});if(error)return alert(error.message);await load();alert('Cartas base creadas: '+fmt(data));}
  async function syncPerformance(){if(session?.role!=='admin')return;const editionId=$('nexusCardsAdminEdition').value;if(!editionId)return alert('Selecciona una edición activa.');const {data,error}=await supabase.rpc('nexus_sync_verified_performance_cards',{p_edition_id:editionId});if(error)return alert(error.message);await load();alert('Sincronización completada: '+fmt(data?.totw_cards_created||0)+' cartas TOTW y '+fmt(data?.mvp_cards_created||0)+' cartas MVP.');}
  async function grantCredits(){
    if(session?.role!=='admin')return;
    const profile=$('nexusCardsAdminPlayer').value,delta=Number(prompt('Cantidad de créditos a sumar o restar (usa un número negativo para restar):')),reason=prompt('Motivo del ajuste (mínimo 3 caracteres):');
    if(!profile||!Number.isSafeInteger(delta)||delta===0||!reason)return;
    const {data,error}=await supabase.rpc('nexus_admin_adjust_card_credits',{p_profile_id:profile,p_delta:delta,p_reason:reason});
    if(error)return alert(error.message);alert('Saldo actualizado: '+fmt(data)+' créditos.');await load();
  }
  function currentThemeKey(){const found=[...document.body.classList].find(x=>x.startsWith('npl-theme-'));return found||'npl-theme-default';}
  function themeLabel(key){return ({'npl-theme-christmas':'Christmas Edition','npl-theme-newyear':'New Year Edition','npl-theme-mexico':'Mexico Edition','npl-theme-world-cup':'World Cup Edition','npl-theme-champions-final':'Champions Final Edition','npl-theme-liga-mx-final':'Liga MX Final Edition','npl-theme-winter':'Winter Edition','npl-theme-spring':'Spring Edition','npl-theme-summer-cup':'Summer Cup Edition','npl-theme-new-season':'New Season Edition','npl-theme-road-to-glory':'Road to Glory Edition'})[key]||'NEXUS Themed Edition';}
  function syncThemeField(){const key=currentThemeKey(),field=$('nexusCardsThemeKey'),name=$('nexusCardsEditionTitle');if(field)field.value=key;if(name&&!name.value.trim())name.value=themeLabel(key);}
  function bind(){
    syncThemeField();
    new MutationObserver(syncThemeField).observe(document.body,{attributes:true,attributeFilter:['class']});
    $('nexusCardsRefresh')?.addEventListener('click',load);
    $('nexusCardsSearch')?.addEventListener('input',render);
    $('nexusCardsRarityFilter')?.addEventListener('change',render);
    $('nexusCardsEditionFilter')?.addEventListener('change',render);$('nexusTradeRecipient')?.addEventListener('change',render);
    window.nexusCardsOpenPack=openPack;window.nexusCardsList=listCard;window.nexusCardsExchange=exchangeDuplicate;window.nexusCardsClaimChallenge=claimChallenge;window.nexusCardsCreateTrade=createTrade;window.nexusCardsRespondTrade=respondTrade;window.nexusCardsCancelTrade=cancelTrade;window.nexusCardsCreateChallenge=createChallenge;window.nexusCardsBuy=buy;window.nexusCardsCancel=cancel;window.nexusCardsCreateEdition=createEdition;window.nexusCardsCreateCard=createCard;window.nexusCardsCreatePack=createPack;window.nexusCardsGrantCredits=grantCredits;window.nexusCardsGenerateBase=generateBase;window.nexusCardsSyncPerformance=syncPerformance;window.nexusCardsLoad=load;
    const originalShow=window.show;window.show=function(id){if(id==='galeria'){document.querySelectorAll('.view').forEach(v=>v.classList.toggle('active',v.id===id));document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===id));render();load();return;}if(typeof originalShow==='function')return originalShow(id);};
    load();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind,{once:true});else bind();
})();