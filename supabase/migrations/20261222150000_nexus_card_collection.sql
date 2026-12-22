-- NEXUS CARD COLLECTION: collectible player cards, themed editions, packs, wallets and secure market.
create table if not exists public.nexus_card_editions (
  id uuid primary key default gen_random_uuid(),
  edition_key text not null unique check (edition_key ~ '^[a-z0-9][a-z0-9_-]{2,79}$'),
  title text not null check (length(btrim(title)) between 3 and 100),
  theme_key text not null check (length(btrim(theme_key)) between 2 and 80),
  description text,
  visual_config jsonb not null default '{}'::jsonb check (jsonb_typeof(visual_config)='object'),
  starts_at timestamptz,
  ends_at timestamptz,
  status text not null default 'active' check (status in ('active','archived','scheduled')),
  created_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create table if not exists public.nexus_player_cards (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete restrict,
  edition_id uuid not null references public.nexus_card_editions(id) on delete restrict,
  card_code text not null unique check (length(btrim(card_code)) between 3 and 100),
  edition_title_snapshot text not null,
  theme_key_snapshot text not null,
  visual_config_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(visual_config_snapshot)='object'),
  card_type text not null default 'base' check (card_type in ('base','totw','mvp','champion','legend','event','special')),
  rarity text not null default 'normal' check (rarity in ('normal','silver','gold','elite','totw','mvp','legend','champion','event')),
  overall smallint not null check (overall between 1 and 99),
  position text not null check (length(btrim(position)) between 1 and 8),
  stats jsonb not null default '{}'::jsonb check (jsonb_typeof(stats)='object'),
  source_type text not null default 'manual' check (source_type in ('manual','verified_match','award','competition','event')),
  source_ref text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (card_type='base' or source_ref is not null),
  check ((card_type='base' and rarity in ('normal','silver','gold','elite')) or source_ref is not null),
  check (card_type='base' or source_type<>'manual')
);
create index if not exists nexus_player_cards_edition_rarity_idx on public.nexus_player_cards(edition_id,rarity) where is_active;
create index if not exists nexus_player_cards_profile_idx on public.nexus_player_cards(profile_id);
create unique index if not exists nexus_player_cards_source_ref_unique_idx on public.nexus_player_cards(source_ref) where source_ref is not null;
create unique index if not exists nexus_player_cards_one_base_per_edition_idx on public.nexus_player_cards(profile_id,edition_id) where card_type='base';
create table if not exists public.nexus_card_packs (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.nexus_card_editions(id) on delete restrict,
  name text not null check (length(btrim(name)) between 3 and 100),
  description text,
  price_credits integer not null default 0 check (price_credits >= 0),
  cards_per_pack smallint not null default 1 check (cards_per_pack between 1 and 10),
  rarity_weights jsonb not null default '{"normal":70,"silver":20,"gold":8,"elite":2}'::jsonb check (jsonb_typeof(rarity_weights)='object'),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create table if not exists public.nexus_card_wallets (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  balance bigint not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists public.nexus_card_credit_ledger (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete restrict,
  delta bigint not null check (delta<>0),
  reason text not null check (length(btrim(reason)) between 3 and 500),
  actor_profile_id uuid references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index if not exists nexus_card_credit_ledger_profile_idx on public.nexus_card_credit_ledger(profile_id,created_at desc);
create table if not exists public.nexus_card_inventory (
  id uuid primary key default gen_random_uuid(),
  owner_profile_id uuid not null references public.profiles(id) on delete restrict,
  player_card_id uuid not null references public.nexus_player_cards(id) on delete restrict,
  acquired_via text not null check (acquired_via in ('pack','market','reward','admin')),
  status text not null default 'owned' check (status in ('owned','exchanged')),
  acquired_at timestamptz not null default now()
);
create index if not exists nexus_card_inventory_owner_idx on public.nexus_card_inventory(owner_profile_id,acquired_at desc);
create table if not exists public.nexus_card_market_listings (
  id uuid primary key default gen_random_uuid(),
  inventory_id uuid not null references public.nexus_card_inventory(id) on delete restrict,
  seller_profile_id uuid not null references public.profiles(id) on delete restrict,
  price_credits bigint not null check (price_credits > 0),
  status text not null default 'active' check (status in ('active','sold','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists nexus_card_one_active_listing_idx on public.nexus_card_market_listings(inventory_id) where status='active';
create index if not exists nexus_card_market_feed_idx on public.nexus_card_market_listings(status,created_at desc) where status='active';

create table if not exists public.nexus_card_trade_offers (
  id uuid primary key default gen_random_uuid(),
  proposer_profile_id uuid not null references public.profiles(id) on delete restrict,
  recipient_profile_id uuid not null references public.profiles(id) on delete restrict,
  offered_inventory_id uuid not null references public.nexus_card_inventory(id) on delete restrict,
  requested_player_card_id uuid not null references public.nexus_player_cards(id) on delete restrict,
  message text check (message is null or length(message)<=500),
  status text not null default 'pending' check (status in ('pending','accepted','rejected','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (proposer_profile_id<>recipient_profile_id)
);
create index if not exists nexus_card_trade_offers_involved_idx on public.nexus_card_trade_offers(proposer_profile_id,recipient_profile_id,status,created_at desc);
alter table public.nexus_card_trade_offers enable row level security;
drop policy if exists nexus_card_trade_offers_involved_read on public.nexus_card_trade_offers;
create policy nexus_card_trade_offers_involved_read on public.nexus_card_trade_offers for select to authenticated using (proposer_profile_id=auth.uid() or recipient_profile_id=auth.uid() or private.is_nexus_admin());
grant select on public.nexus_card_trade_offers to authenticated;

create table if not exists public.nexus_card_transactions (
  id uuid primary key default gen_random_uuid(),
  inventory_id uuid not null references public.nexus_card_inventory(id) on delete restrict,
  buyer_profile_id uuid not null references public.profiles(id) on delete restrict,
  seller_profile_id uuid references public.profiles(id) on delete restrict,
  amount_credits bigint not null check (amount_credits >= 0),
  transaction_type text not null check (transaction_type in ('pack','market','reward','admin','duplicate_exchange','trade')),
  created_at timestamptz not null default now()
);
create table if not exists public.nexus_card_pack_openings (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete restrict,
  pack_id uuid not null references public.nexus_card_packs(id) on delete restrict,
  total_cost bigint not null check (total_cost >= 0),
  cards_awarded integer not null check (cards_awarded between 1 and 10),
  created_at timestamptz not null default now()
);
create table if not exists public.nexus_card_ownership_history (
  id uuid primary key default gen_random_uuid(),
  inventory_id uuid not null references public.nexus_card_inventory(id) on delete restrict,
  previous_owner_id uuid references public.profiles(id) on delete restrict,
  new_owner_id uuid not null references public.profiles(id) on delete restrict,
  transfer_type text not null check (transfer_type in ('pack','market','reward','admin','duplicate_exchange','trade')),
  created_at timestamptz not null default now()
);

alter table public.nexus_card_editions enable row level security;
alter table public.nexus_player_cards enable row level security;
alter table public.nexus_card_packs enable row level security;
alter table public.nexus_card_wallets enable row level security;
alter table public.nexus_card_credit_ledger enable row level security;
alter table public.nexus_card_inventory enable row level security;
alter table public.nexus_card_market_listings enable row level security;
alter table public.nexus_card_transactions enable row level security;
alter table public.nexus_card_pack_openings enable row level security;
alter table public.nexus_card_ownership_history enable row level security;

drop policy if exists nexus_card_editions_read on public.nexus_card_editions;
create policy nexus_card_editions_anon_read on public.nexus_card_editions for select to anon using (status in ('active','scheduled'));
create policy nexus_card_editions_auth_read on public.nexus_card_editions for select to authenticated using (status in ('active','scheduled') or private.is_nexus_admin());
drop policy if exists nexus_card_editions_admin on public.nexus_card_editions;
create policy nexus_card_editions_admin_insert on public.nexus_card_editions for insert to authenticated with check (private.is_nexus_admin());
create policy nexus_card_editions_admin_update on public.nexus_card_editions for update to authenticated using (private.is_nexus_admin()) with check (private.is_nexus_admin());
create policy nexus_card_editions_admin_delete on public.nexus_card_editions for delete to authenticated using (private.is_nexus_admin());
drop policy if exists nexus_player_cards_read on public.nexus_player_cards;
create policy nexus_player_cards_anon_read on public.nexus_player_cards for select to anon using (is_active);
create policy nexus_player_cards_auth_read on public.nexus_player_cards for select to authenticated using (is_active or private.is_nexus_admin());
drop policy if exists nexus_player_cards_admin on public.nexus_player_cards;
create policy nexus_player_cards_admin_insert on public.nexus_player_cards for insert to authenticated with check (private.is_nexus_admin());
create policy nexus_player_cards_admin_update on public.nexus_player_cards for update to authenticated using (private.is_nexus_admin()) with check (private.is_nexus_admin());
create policy nexus_player_cards_admin_delete on public.nexus_player_cards for delete to authenticated using (private.is_nexus_admin());
drop policy if exists nexus_card_packs_read on public.nexus_card_packs;
create policy nexus_card_packs_anon_read on public.nexus_card_packs for select to anon using (is_active);
create policy nexus_card_packs_auth_read on public.nexus_card_packs for select to authenticated using (is_active or private.is_nexus_admin());
drop policy if exists nexus_card_packs_admin on public.nexus_card_packs;
create policy nexus_card_packs_admin_insert on public.nexus_card_packs for insert to authenticated with check (private.is_nexus_admin());
create policy nexus_card_packs_admin_update on public.nexus_card_packs for update to authenticated using (private.is_nexus_admin()) with check (private.is_nexus_admin());
create policy nexus_card_packs_admin_delete on public.nexus_card_packs for delete to authenticated using (private.is_nexus_admin());
drop policy if exists nexus_card_wallets_owner_read on public.nexus_card_wallets;
create policy nexus_card_wallets_owner_read on public.nexus_card_wallets for select to authenticated using (profile_id=auth.uid() or private.is_nexus_admin());
drop policy if exists nexus_card_credit_ledger_owner_read on public.nexus_card_credit_ledger;
create policy nexus_card_credit_ledger_owner_read on public.nexus_card_credit_ledger for select to authenticated using (profile_id=auth.uid() or private.is_nexus_admin());
drop policy if exists nexus_card_inventory_owner_read on public.nexus_card_inventory;
create policy nexus_card_inventory_anon_read on public.nexus_card_inventory for select to anon using (exists(select 1 from public.nexus_card_market_listings l where l.inventory_id=nexus_card_inventory.id and l.status='active'));
create policy nexus_card_inventory_auth_read on public.nexus_card_inventory for select to authenticated using (owner_profile_id=auth.uid() or private.is_nexus_admin() or exists(select 1 from public.nexus_card_market_listings l where l.inventory_id=nexus_card_inventory.id and l.status='active') or exists(select 1 from public.nexus_card_trade_offers t where t.offered_inventory_id=nexus_card_inventory.id and t.recipient_profile_id=auth.uid() and t.status='pending') or exists(select 1 from public.nexus_card_ownership_history h where h.inventory_id=nexus_card_inventory.id and (h.previous_owner_id=auth.uid() or h.new_owner_id=auth.uid())));
grant select on public.nexus_card_inventory to anon,authenticated;
grant select on public.nexus_card_credit_ledger to authenticated;
drop policy if exists nexus_card_market_public_read on public.nexus_card_market_listings;
create policy nexus_card_market_anon_read on public.nexus_card_market_listings for select to anon using (status='active');
create policy nexus_card_market_auth_read on public.nexus_card_market_listings for select to authenticated using (status='active' or seller_profile_id=auth.uid() or private.is_nexus_admin());
drop policy if exists nexus_card_transactions_involved_read on public.nexus_card_transactions;
create policy nexus_card_transactions_involved_read on public.nexus_card_transactions for select to authenticated using (buyer_profile_id=auth.uid() or seller_profile_id=auth.uid() or private.is_nexus_admin());
drop policy if exists nexus_card_pack_openings_owner_read on public.nexus_card_pack_openings;
create policy nexus_card_pack_openings_owner_read on public.nexus_card_pack_openings for select to authenticated using (profile_id=auth.uid() or private.is_nexus_admin());
drop policy if exists nexus_card_history_involved_read on public.nexus_card_ownership_history;
create policy nexus_card_history_involved_read on public.nexus_card_ownership_history for select to authenticated using (previous_owner_id=auth.uid() or new_owner_id=auth.uid() or private.is_nexus_admin());

grant select on public.nexus_card_editions,public.nexus_player_cards,public.nexus_card_packs,public.nexus_card_market_listings to anon,authenticated;
grant select on public.nexus_card_wallets,public.nexus_card_inventory,public.nexus_card_transactions,public.nexus_card_pack_openings,public.nexus_card_ownership_history to authenticated;

create or replace function public.nexus_open_card_pack(p_pack_id uuid)
returns table(opening_id uuid, inventory_id uuid, player_card_id uuid, card_code text, card_rarity text, represented_player_id uuid)
language plpgsql security definer set search_path=public,private,pg_temp as $$
declare
  v_user uuid:=auth.uid();
  v_pack public.nexus_card_packs%rowtype;
  v_wallet bigint;
  v_total numeric;
  v_roll numeric;
  v_weight record;
  v_selected text;
  v_card public.nexus_player_cards%rowtype;
  v_opening uuid;
  v_inventory uuid;
  v_i integer;
begin
  if v_user is null then raise exception 'Debes iniciar sesión para abrir sobres.'; end if;
  select * into v_pack from public.nexus_card_packs where id=p_pack_id and is_active
    and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now());
  if not found then raise exception 'Este sobre no está disponible.'; end if;
  insert into public.nexus_card_wallets(profile_id,balance) values(v_user,0) on conflict(profile_id) do nothing;
  select balance into v_wallet from public.nexus_card_wallets where profile_id=v_user for update;
  if v_wallet<v_pack.price_credits then raise exception 'No tienes créditos suficientes.'; end if;
  select coalesce(sum(w.value::numeric),0) into v_total from jsonb_each_text(v_pack.rarity_weights) w where w.value::numeric>0 and exists(select 1 from public.nexus_player_cards c where c.edition_id=v_pack.edition_id and c.rarity=w.key and c.is_active);
  if coalesce(v_total,0)<=0 then raise exception 'Las probabilidades de este sobre no están configuradas.'; end if;
  update public.nexus_card_wallets set balance=balance-v_pack.price_credits,updated_at=now() where profile_id=v_user;
  insert into public.nexus_card_pack_openings(profile_id,pack_id,total_cost,cards_awarded) values(v_user,p_pack_id,v_pack.price_credits,v_pack.cards_per_pack) returning id into v_opening;
  if v_pack.price_credits>0 then insert into public.nexus_card_credit_ledger(profile_id,delta,reason,actor_profile_id) values(v_user,-v_pack.price_credits,'Apertura de sobre: '||v_pack.name,v_user); end if;
  for v_i in 1..v_pack.cards_per_pack loop
    v_roll:=random()*v_total;v_selected:=null;
    for v_weight in select w.key,w.value::numeric as weight from jsonb_each_text(v_pack.rarity_weights) w where w.value::numeric>0 and exists(select 1 from public.nexus_player_cards c where c.edition_id=v_pack.edition_id and c.rarity=w.key and c.is_active) loop
      v_roll:=v_roll-v_weight.weight;
      if v_roll<=0 then v_selected:=v_weight.key;exit;end if;
    end loop;
    select * into v_card from public.nexus_player_cards
      where edition_id=v_pack.edition_id and rarity=v_selected and is_active
      order by random() limit 1;
    if not found then
      update public.nexus_card_wallets set balance=balance+v_pack.price_credits,updated_at=now() where profile_id=v_user;
      raise exception 'No hay cartas disponibles para la rareza % de este sobre.',v_selected;
    end if;
    insert into public.nexus_card_inventory(owner_profile_id,player_card_id,acquired_via) values(v_user,v_card.id,'pack') returning id into v_inventory;
    insert into public.nexus_card_ownership_history(inventory_id,previous_owner_id,new_owner_id,transfer_type) values(v_inventory,null,v_user,'pack');
    insert into public.nexus_card_transactions(inventory_id,buyer_profile_id,seller_profile_id,amount_credits,transaction_type) values(v_inventory,v_user,null,0,'pack');
    return query select v_opening,v_inventory,v_card.id,v_card.card_code,v_card.rarity,v_card.profile_id;
  end loop;
end;$$;


create or replace function public.nexus_sync_verified_performance_cards(p_edition_id uuid)
returns jsonb language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_edition public.nexus_card_editions%rowtype;v_totw integer:=0;v_mvp integer:=0;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede sincronizar cartas de rendimiento.';end if;
  select * into v_edition from public.nexus_card_editions where id=p_edition_id and status='active';
  if not found then raise exception 'La edición debe estar activa.';end if;
  insert into public.nexus_player_cards(profile_id,edition_id,card_code,edition_title_snapshot,theme_key_snapshot,visual_config_snapshot,card_type,rarity,overall,position,stats,source_type,source_ref,is_active)
  select tw.profile_id,p_edition_id,'TOTW-'||to_char(tw.week_start,'YYYYMMDD')||'-'||upper(substr(replace(tw.profile_id::text,'-',''),1,8)),v_edition.title,v_edition.theme_key,v_edition.visual_config,'totw','totw',
    greatest(1,least(99,coalesce(round(avg(case when mt.id is not null then ms.rating end)*10)::integer,85))),coalesce(nullif(tw.position,''),nullif(pr.primary_position,''),'MC'),
    jsonb_build_object('goals',coalesce(sum(case when mt.id is not null then ms.goals else 0 end),0),'assists',coalesce(sum(case when mt.id is not null then ms.assists else 0 end),0),'clean_sheets_gk',coalesce(sum(case when mt.id is not null then ms.clean_sheets_gk else 0 end),0),'clean_sheets_def',coalesce(sum(case when mt.id is not null then ms.clean_sheets_def else 0 end),0),'average_match_rating',round(avg(case when mt.id is not null then ms.rating end),2),'matches',count(mt.id)),
    'award','TOTW:'||tw.id::text,true
  from public.team_of_week_selections tw
  join public.profiles pr on pr.id=tw.profile_id
  left join public.player_match_stats ms on ms.player_id=tw.profile_id
  left join public.matches mt on mt.id=ms.match_id and mt.status='finished' and coalesce(ms.match_played_at,mt.match_date)>=tw.week_start::timestamptz and coalesce(ms.match_played_at,mt.match_date)<(tw.week_start+7)::timestamptz
  where not exists(select 1 from public.nexus_player_cards c where c.source_ref='TOTW:'||tw.id::text)
  group by tw.id,tw.profile_id,tw.week_start,tw.position,pr.primary_position
  on conflict do nothing;
  get diagnostics v_totw=row_count;
  insert into public.nexus_player_cards(profile_id,edition_id,card_code,edition_title_snapshot,theme_key_snapshot,visual_config_snapshot,card_type,rarity,overall,position,stats,source_type,source_ref,is_active)
  select ms.player_id,p_edition_id,'MVP-'||upper(substr(replace(ms.match_id::text,'-',''),1,8))||'-'||upper(substr(replace(ms.player_id::text,'-',''),1,8)),v_edition.title,v_edition.theme_key,v_edition.visual_config,'mvp','mvp',
    greatest(1,least(99,coalesce(round(ms.rating*10)::integer,90))),coalesce(nullif(pr.primary_position,''),'MC'),
    jsonb_build_object('goals',ms.goals,'assists',ms.assists,'clean_sheets_gk',ms.clean_sheets_gk,'clean_sheets_def',ms.clean_sheets_def,'match_rating',ms.rating,'red_cards',ms.red_cards),
    'verified_match','MVP:'||ms.match_id::text||':'||ms.player_id::text,true
  from public.player_match_stats ms join public.profiles pr on pr.id=ms.player_id join public.matches m on m.id=ms.match_id and m.status='finished'
  where ms.mvp is true and not exists(select 1 from public.nexus_player_cards c where c.source_ref='MVP:'||ms.match_id::text||':'||ms.player_id::text)
  on conflict do nothing;
  get diagnostics v_mvp=row_count;
  return jsonb_build_object('totw_cards_created',v_totw,'mvp_cards_created',v_mvp);
end;$$;
revoke all on function public.nexus_sync_verified_performance_cards(uuid) from public;
grant execute on function public.nexus_sync_verified_performance_cards(uuid) to authenticated;

create or replace function public.nexus_admin_adjust_card_credits(p_profile_id uuid,p_delta bigint,p_reason text)
returns bigint language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_balance bigint;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede ajustar créditos.'; end if;
  if p_delta=0 or length(btrim(coalesce(p_reason,'')))<3 then raise exception 'Indica un ajuste y un motivo válido.'; end if;
  insert into public.nexus_card_wallets(profile_id,balance) values(p_profile_id,0) on conflict(profile_id) do nothing;
  update public.nexus_card_wallets set balance=balance+p_delta,updated_at=now()
    where profile_id=p_profile_id and balance+p_delta>=0 returning balance into v_balance;
  if v_balance is null then raise exception 'El ajuste dejaría un saldo negativo o el jugador no existe.'; end if;
  insert into public.nexus_card_credit_ledger(profile_id,delta,reason,actor_profile_id) values(p_profile_id,p_delta,btrim(p_reason),auth.uid());
  return v_balance;
end;$$;

create or replace function public.nexus_list_card_for_sale(p_inventory_id uuid,p_price bigint)
returns uuid language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_user uuid:=auth.uid();v_listing uuid;
begin
  if v_user is null then raise exception 'Debes iniciar sesión.';end if;
  if p_price<1 or p_price>100000000 then raise exception 'Precio fuera del rango permitido.';end if;
  if not exists(select 1 from public.nexus_card_inventory where id=p_inventory_id and owner_profile_id=v_user and status='owned') then raise exception 'Esta carta no te pertenece o ya fue intercambiada.';end if;
  if exists(select 1 from public.nexus_card_market_listings where inventory_id=p_inventory_id and status='active') then raise exception 'La carta ya está publicada.';end if;
  if exists(select 1 from public.nexus_card_trade_offers where offered_inventory_id=p_inventory_id and status='pending') then raise exception 'La carta está incluida en una propuesta de intercambio pendiente.';end if;
  insert into public.nexus_card_market_listings(inventory_id,seller_profile_id,price_credits) values(p_inventory_id,v_user,p_price) returning id into v_listing;
  return v_listing;
end;$$;

create or replace function public.nexus_cancel_card_listing(p_listing_id uuid)
returns boolean language plpgsql security definer set search_path=public,private,pg_temp as $$
begin
  update public.nexus_card_market_listings set status='cancelled',updated_at=now()
    where id=p_listing_id and seller_profile_id=auth.uid() and status='active';
  return found;
end;$$;

create or replace function public.nexus_buy_card_listing(p_listing_id uuid)
returns uuid language plpgsql security definer set search_path=public,private,pg_temp as $$
declare
  v_user uuid:=auth.uid();v_listing public.nexus_card_market_listings%rowtype;v_buyer_balance bigint;v_seller_balance bigint;
begin
  if v_user is null then raise exception 'Debes iniciar sesión.';end if;
  select * into v_listing from public.nexus_card_market_listings where id=p_listing_id and status='active' for update;
  if not found then raise exception 'Esta publicación ya no está disponible.';end if;
  if v_listing.seller_profile_id=v_user then raise exception 'No puedes comprar tu propia carta.';end if;
  if not exists(select 1 from public.nexus_card_inventory where id=v_listing.inventory_id and owner_profile_id=v_listing.seller_profile_id and status='owned') then raise exception 'La carta ya no pertenece al vendedor.';end if;
  insert into public.nexus_card_wallets(profile_id,balance) values(v_user,0),(v_listing.seller_profile_id,0) on conflict(profile_id) do nothing;
  perform 1 from public.nexus_card_wallets where profile_id in (v_user,v_listing.seller_profile_id) order by profile_id for update;
  select balance into v_buyer_balance from public.nexus_card_wallets where profile_id=v_user;
  if v_buyer_balance<v_listing.price_credits then raise exception 'No tienes créditos suficientes.';end if;
  update public.nexus_card_wallets set balance=balance-v_listing.price_credits,updated_at=now() where profile_id=v_user;
  update public.nexus_card_wallets set balance=balance+v_listing.price_credits,updated_at=now() where profile_id=v_listing.seller_profile_id;
  insert into public.nexus_card_credit_ledger(profile_id,delta,reason,actor_profile_id) values(v_user,-v_listing.price_credits,'Compra de carta en el mercado',v_user),(v_listing.seller_profile_id,v_listing.price_credits,'Venta de carta en el mercado',v_user);
  update public.nexus_card_inventory set owner_profile_id=v_user,acquired_via='market',acquired_at=now() where id=v_listing.inventory_id;
  update public.nexus_card_market_listings set status='sold',updated_at=now() where id=v_listing.id;
  insert into public.nexus_card_transactions(inventory_id,buyer_profile_id,seller_profile_id,amount_credits,transaction_type)
    values(v_listing.inventory_id,v_user,v_listing.seller_profile_id,v_listing.price_credits,'market');
  insert into public.nexus_card_ownership_history(inventory_id,previous_owner_id,new_owner_id,transfer_type)
    values(v_listing.inventory_id,v_listing.seller_profile_id,v_user,'market');
  insert into public.notifications(profile_id,notification_type,title,body,reference_id,href) values
    (v_user,'card_market_purchase','Carta adquirida','Tu compra se completó y la carta ya está en tu galería.',v_listing.inventory_id,'/?view=galeria'),
    (v_listing.seller_profile_id,'card_market_sale','Carta vendida','Una de tus cartas fue comprada en el mercado NEXUS.',v_listing.inventory_id,'/?view=galeria')
    on conflict(profile_id,notification_type,reference_id) do nothing;
  return v_listing.inventory_id;
end;$$;



create table if not exists public.nexus_card_challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 3 and 120),
  description text,
  challenge_type text not null check (challenge_type in ('total_cards','unique_cards','rarity','card_type','collection_set')),
  target_value integer not null default 1 check (target_value>0),
  filter_value text,
  required_card_ids uuid[] not null default '{}',
  reward_credits bigint not null check (reward_credits>0),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at is null or starts_at is null or ends_at>starts_at),
  check ((challenge_type not in ('rarity','card_type')) or filter_value is not null),
  check ((challenge_type<>'collection_set') or cardinality(required_card_ids)>0)
);
create table if not exists public.nexus_card_challenge_claims (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.nexus_card_challenges(id) on delete restrict,
  profile_id uuid not null references public.profiles(id) on delete restrict,
  progress integer not null,
  reward_credits bigint not null,
  created_at timestamptz not null default now(),
  unique(challenge_id,profile_id)
);
alter table public.nexus_card_challenges enable row level security;
alter table public.nexus_card_challenge_claims enable row level security;
drop policy if exists nexus_card_challenges_read on public.nexus_card_challenges;
create policy nexus_card_challenges_anon_read on public.nexus_card_challenges for select to anon using (is_active);
create policy nexus_card_challenges_auth_read on public.nexus_card_challenges for select to authenticated using (is_active or private.is_nexus_admin());
drop policy if exists nexus_card_challenges_admin on public.nexus_card_challenges;
create policy nexus_card_challenges_admin_insert on public.nexus_card_challenges for insert to authenticated with check (private.is_nexus_admin());
create policy nexus_card_challenges_admin_update on public.nexus_card_challenges for update to authenticated using (private.is_nexus_admin()) with check (private.is_nexus_admin());
create policy nexus_card_challenges_admin_delete on public.nexus_card_challenges for delete to authenticated using (private.is_nexus_admin());
drop policy if exists nexus_card_challenge_claims_owner_read on public.nexus_card_challenge_claims;
create policy nexus_card_challenge_claims_owner_read on public.nexus_card_challenge_claims for select to authenticated using (profile_id=auth.uid() or private.is_nexus_admin());
grant select on public.nexus_card_challenges to anon,authenticated;
grant select on public.nexus_card_challenge_claims to authenticated;


create or replace function public.nexus_create_card_trade_offer(p_recipient_profile_id uuid,p_offered_inventory_id uuid,p_requested_player_card_id uuid,p_message text default null)
returns uuid language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_user uuid:=auth.uid();v_offer uuid;
begin
  if v_user is null then raise exception 'Debes iniciar sesión.';end if;
  if p_recipient_profile_id=v_user then raise exception 'No puedes intercambiar cartas contigo mismo.';end if;
  if length(coalesce(p_message,''))>500 then raise exception 'El mensaje no puede superar 500 caracteres.';end if;
  perform 1 from public.nexus_card_inventory where id=p_offered_inventory_id and owner_profile_id=v_user and status='owned' for update;
  if not found then raise exception 'La carta ofrecida no te pertenece.';end if;
  if exists(select 1 from public.nexus_card_market_listings where inventory_id=p_offered_inventory_id and status='active') then raise exception 'Retira del mercado la carta que quieres ofrecer.';end if;
  if not exists(select 1 from public.nexus_card_inventory i where i.owner_profile_id=p_recipient_profile_id and i.player_card_id=p_requested_player_card_id and i.status='owned' and not exists(select 1 from public.nexus_card_market_listings l where l.inventory_id=i.id and l.status='active')) then raise exception 'El jugador seleccionado no tiene una copia libre de esa carta.';end if;
  insert into public.nexus_card_trade_offers(proposer_profile_id,recipient_profile_id,offered_inventory_id,requested_player_card_id,message)
    values(v_user,p_recipient_profile_id,p_offered_inventory_id,p_requested_player_card_id,nullif(btrim(p_message),'')) returning id into v_offer;
  insert into public.notifications(profile_id,notification_type,title,body,reference_id,href)
    values(p_recipient_profile_id,'card_trade_offer','Nueva propuesta de intercambio','Un jugador te envió una propuesta de intercambio de cartas.',v_offer,'/?view=galeria')
    on conflict(profile_id,notification_type,reference_id) do nothing;
  return v_offer;
end;$$;

create or replace function public.nexus_respond_card_trade_offer(p_offer_id uuid,p_accept boolean)
returns boolean language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_user uuid:=auth.uid();v_offer public.nexus_card_trade_offers%rowtype;v_offered public.nexus_card_inventory%rowtype;v_requested public.nexus_card_inventory%rowtype;
begin
  if v_user is null then raise exception 'Debes iniciar sesión.';end if;
  select * into v_offer from public.nexus_card_trade_offers where id=p_offer_id and recipient_profile_id=v_user and status='pending' for update;
  if not found then raise exception 'La propuesta ya no está pendiente o no te pertenece.';end if;
  if not p_accept then
    update public.nexus_card_trade_offers set status='rejected',updated_at=now() where id=p_offer_id;
    insert into public.notifications(profile_id,notification_type,title,body,reference_id,href) values(v_offer.proposer_profile_id,'card_trade_response','Propuesta rechazada','Tu propuesta de intercambio fue rechazada.',v_offer.id,'/?view=galeria') on conflict(profile_id,notification_type,reference_id) do nothing;
    return true;
  end if;
  select * into v_offered from public.nexus_card_inventory where id=v_offer.offered_inventory_id and owner_profile_id=v_offer.proposer_profile_id and status='owned' for update;
  if not found then raise exception 'La carta ofrecida ya no está disponible.';end if;
  if exists(select 1 from public.nexus_card_market_listings where inventory_id=v_offered.id and status='active') then raise exception 'La carta ofrecida está publicada en el mercado.';end if;
  select * into v_requested from public.nexus_card_inventory where owner_profile_id=v_user and player_card_id=v_offer.requested_player_card_id and status='owned'
    and not exists(select 1 from public.nexus_card_market_listings l where l.inventory_id=nexus_card_inventory.id and l.status='active')
    order by acquired_at limit 1 for update;
  if not found then raise exception 'Ya no tienes una copia libre de la carta solicitada.';end if;
  update public.nexus_card_inventory set owner_profile_id=v_user,acquired_via='market',acquired_at=now() where id=v_offered.id;
  update public.nexus_card_inventory set owner_profile_id=v_offer.proposer_profile_id,acquired_via='market',acquired_at=now() where id=v_requested.id;
  update public.nexus_card_trade_offers set status='accepted',updated_at=now() where id=p_offer_id;
  insert into public.nexus_card_ownership_history(inventory_id,previous_owner_id,new_owner_id,transfer_type)
    values(v_offered.id,v_offer.proposer_profile_id,v_user,'trade'),(v_requested.id,v_user,v_offer.proposer_profile_id,'trade');
  insert into public.nexus_card_transactions(inventory_id,buyer_profile_id,seller_profile_id,amount_credits,transaction_type)
    values(v_offered.id,v_user,v_offer.proposer_profile_id,0,'trade'),(v_requested.id,v_offer.proposer_profile_id,v_user,0,'trade');
  insert into public.notifications(profile_id,notification_type,title,body,reference_id,href) values(v_offer.proposer_profile_id,'card_trade_response','Intercambio aceptado','Tu propuesta fue aceptada y las cartas cambiaron de propietario.',v_offer.id,'/?view=galeria') on conflict(profile_id,notification_type,reference_id) do nothing;
  return true;
end;$$;

create or replace function public.nexus_cancel_card_trade_offer(p_offer_id uuid)
returns boolean language plpgsql security definer set search_path=public,private,pg_temp as $$
begin
  update public.nexus_card_trade_offers set status='cancelled',updated_at=now()
    where id=p_offer_id and proposer_profile_id=auth.uid() and status='pending';
  return found;
end;$$;
revoke all on function public.nexus_create_card_trade_offer(uuid,uuid,uuid,text) from public;
revoke all on function public.nexus_respond_card_trade_offer(uuid,boolean) from public;
revoke all on function public.nexus_cancel_card_trade_offer(uuid) from public;
grant execute on function public.nexus_create_card_trade_offer(uuid,uuid,uuid,text) to authenticated;
grant execute on function public.nexus_respond_card_trade_offer(uuid,boolean) to authenticated;
grant execute on function public.nexus_cancel_card_trade_offer(uuid) to authenticated;

create or replace function public.nexus_claim_card_challenge(p_challenge_id uuid)
returns jsonb language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_user uuid:=auth.uid();v_challenge public.nexus_card_challenges%rowtype;v_progress integer:=0;v_balance bigint;
begin
  if v_user is null then raise exception 'Debes iniciar sesión.';end if;
  select * into v_challenge from public.nexus_card_challenges where id=p_challenge_id and is_active
    and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now()) for update;
  if not found then raise exception 'Este desafío no está disponible.';end if;
  if v_challenge.challenge_type='total_cards' then
    select count(*) into v_progress from public.nexus_card_inventory where owner_profile_id=v_user and status='owned';
  elsif v_challenge.challenge_type='unique_cards' then
    select count(distinct player_card_id) into v_progress from public.nexus_card_inventory where owner_profile_id=v_user and status='owned';
  elsif v_challenge.challenge_type='rarity' then
    select count(*) into v_progress from public.nexus_card_inventory i join public.nexus_player_cards c on c.id=i.player_card_id where i.owner_profile_id=v_user and i.status='owned' and c.rarity=v_challenge.filter_value;
  elsif v_challenge.challenge_type='card_type' then
    select count(*) into v_progress from public.nexus_card_inventory i join public.nexus_player_cards c on c.id=i.player_card_id where i.owner_profile_id=v_user and i.status='owned' and c.card_type=v_challenge.filter_value;
  elsif v_challenge.challenge_type='collection_set' then
    select count(distinct player_card_id) into v_progress from public.nexus_card_inventory where owner_profile_id=v_user and status='owned' and player_card_id=any(v_challenge.required_card_ids);
  end if;
  if v_progress<v_challenge.target_value then raise exception 'Aún no completas el desafío. Progreso: % de %.',v_progress,v_challenge.target_value;end if;
  insert into public.nexus_card_challenge_claims(challenge_id,profile_id,progress,reward_credits)
    values(p_challenge_id,v_user,v_progress,v_challenge.reward_credits);
  insert into public.nexus_card_wallets(profile_id,balance) values(v_user,0) on conflict(profile_id) do nothing;
  update public.nexus_card_wallets set balance=balance+v_challenge.reward_credits,updated_at=now() where profile_id=v_user returning balance into v_balance;
  insert into public.nexus_card_credit_ledger(profile_id,delta,reason,actor_profile_id)
    values(v_user,v_challenge.reward_credits,'Recompensa del desafío: '||v_challenge.title,v_user);
  return jsonb_build_object('progress',v_progress,'reward_credits',v_challenge.reward_credits,'balance',v_balance);
end;$$;

create or replace function public.nexus_exchange_duplicate_card(p_inventory_id uuid)
returns bigint language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_user uuid:=auth.uid();v_inventory public.nexus_card_inventory%rowtype;v_card public.nexus_player_cards%rowtype;v_copies integer;v_reward bigint;v_balance bigint;
begin
  if v_user is null then raise exception 'Debes iniciar sesión.';end if;
  select * into v_inventory from public.nexus_card_inventory where id=p_inventory_id and owner_profile_id=v_user and status='owned' for update;
  if not found then raise exception 'No se encontró esta carta en tu colección.';end if;
  if exists(select 1 from public.nexus_card_market_listings where inventory_id=p_inventory_id and status='active') then raise exception 'Retira la carta del mercado antes de intercambiarla.';end if;
  if exists(select 1 from public.nexus_card_trade_offers where offered_inventory_id=p_inventory_id and status='pending') then raise exception 'Esta carta está incluida en una propuesta de intercambio pendiente.';end if;
  select * into v_card from public.nexus_player_cards where id=v_inventory.player_card_id;
  select count(*) into v_copies from public.nexus_card_inventory where owner_profile_id=v_user and player_card_id=v_inventory.player_card_id and status='owned';
  if v_copies<2 then raise exception 'Solo puedes intercambiar una copia duplicada; conserva al menos una carta de cada jugador.';end if;
  v_reward:=case v_card.rarity when 'normal' then 5 when 'silver' then 10 when 'gold' then 20 when 'elite' then 40 when 'totw' then 60 when 'mvp' then 75 when 'champion' then 100 when 'legend' then 125 when 'event' then 35 else 5 end;
  update public.nexus_card_inventory set status='exchanged' where id=p_inventory_id;
  insert into public.nexus_card_transactions(inventory_id,buyer_profile_id,seller_profile_id,amount_credits,transaction_type) values(p_inventory_id,v_user,null,v_reward,'duplicate_exchange');
  insert into public.nexus_card_ownership_history(inventory_id,previous_owner_id,new_owner_id,transfer_type) values(p_inventory_id,v_user,v_user,'duplicate_exchange');
  insert into public.nexus_card_wallets(profile_id,balance) values(v_user,0) on conflict(profile_id) do nothing;
  update public.nexus_card_wallets set balance=balance+v_reward,updated_at=now() where profile_id=v_user returning balance into v_balance;
  insert into public.nexus_card_credit_ledger(profile_id,delta,reason,actor_profile_id) values(v_user,v_reward,'Intercambio de carta duplicada: '||v_card.card_code,v_user);
  return v_reward;
end;$$;
revoke all on function public.nexus_claim_card_challenge(uuid) from public;
revoke all on function public.nexus_exchange_duplicate_card(uuid) from public;
grant execute on function public.nexus_claim_card_challenge(uuid) to authenticated;
grant execute on function public.nexus_exchange_duplicate_card(uuid) to authenticated;


create table if not exists public.nexus_card_rating_history (
  id uuid primary key default gen_random_uuid(),
  player_card_id uuid not null references public.nexus_player_cards(id) on delete restrict,
  previous_overall smallint not null,
  new_overall smallint not null,
  stats_snapshot jsonb not null default '{}'::jsonb,
  reason text not null,
  changed_at timestamptz not null default now()
);
create index if not exists nexus_card_rating_history_card_idx on public.nexus_card_rating_history(player_card_id,changed_at desc);
alter table public.nexus_card_rating_history enable row level security;
drop policy if exists nexus_card_rating_history_public_read on public.nexus_card_rating_history;
create policy nexus_card_rating_history_public_read on public.nexus_card_rating_history for select to anon,authenticated using (true);
grant select on public.nexus_card_rating_history to anon,authenticated;

create or replace function public.nexus_refresh_dynamic_player_cards(p_edition_id uuid)
returns integer language plpgsql security definer set search_path=public,private,pg_temp as $$
declare r record;v_new_overall smallint;v_updated integer:=0;v_stats jsonb;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede actualizar las cartas dinámicas.';end if;
  if not exists(select 1 from public.nexus_card_editions where id=p_edition_id and status='active') then raise exception 'La edición debe estar activa.';end if;
  for r in
    select c.id,c.profile_id,c.overall,c.stats,
      count(ms.id) as matches,
      coalesce(sum(ms.goals),0) as goals,
      coalesce(sum(ms.assists),0) as assists,
      coalesce(sum(ms.clean_sheets_gk),0) as clean_sheets_gk,
      coalesce(sum(ms.clean_sheets_def),0) as clean_sheets_def,
      coalesce(sum(ms.red_cards),0) as red_cards,
      avg(ms.rating) as average_rating
    from public.nexus_player_cards c
    join public.player_match_stats ms on ms.player_id=c.profile_id
    join public.matches m on m.id=ms.match_id and m.status='finished'
    where c.edition_id=p_edition_id and c.card_type='base' and c.is_active
    group by c.id,c.profile_id,c.overall,c.stats
  loop
    if r.average_rating is null then continue;end if;
    v_new_overall:=greatest(60,least(99,round(r.average_rating*10)::integer))::smallint;
    v_stats:=jsonb_build_object('matches',r.matches,'goals',r.goals,'assists',r.assists,'clean_sheets_gk',r.clean_sheets_gk,'clean_sheets_def',r.clean_sheets_def,'red_cards',r.red_cards,'average_match_rating',round(r.average_rating,2));
    if v_new_overall<>r.overall then
      insert into public.nexus_card_rating_history(player_card_id,previous_overall,new_overall,stats_snapshot,reason)
        values(r.id,r.overall,v_new_overall,v_stats,'Actualización basada en reportes oficiales de partidos finalizados');
    end if;
    update public.nexus_player_cards set overall=v_new_overall,stats=v_stats where id=r.id and (overall<>v_new_overall or stats is distinct from v_stats);
    if found then v_updated:=v_updated+1;end if;
  end loop;
  return v_updated;
end;$$;
revoke all on function public.nexus_refresh_dynamic_player_cards(uuid) from public;
grant execute on function public.nexus_refresh_dynamic_player_cards(uuid) to authenticated;


create or replace function public.nexus_apply_dynamic_cards_for_match(p_match_id uuid)
returns void language plpgsql security definer set search_path=public,private,pg_temp as $$
declare r record;v_overall smallint;v_stats jsonb;v_card record;v_matches integer;v_goals integer;v_assists integer;v_gk integer;v_def integer;v_red integer;v_avg numeric;
begin
  if not exists(select 1 from public.matches where id=p_match_id and status='finished') then return;end if;
  for r in select distinct player_id from public.player_match_stats where match_id=p_match_id loop
    for v_card in
      select c.id,c.overall from public.nexus_player_cards c
      join public.nexus_card_editions e on e.id=c.edition_id and e.status='active'
      where c.profile_id=r.player_id and c.card_type='base' and c.is_active
    loop
      select count(ms.id),coalesce(sum(ms.goals),0),coalesce(sum(ms.assists),0),
        coalesce(sum(ms.clean_sheets_gk),0),coalesce(sum(ms.clean_sheets_def),0),
        coalesce(sum(ms.red_cards),0),avg(ms.rating)
      into v_matches,v_goals,v_assists,v_gk,v_def,v_red,v_avg
      from public.player_match_stats ms join public.matches m on m.id=ms.match_id and m.status='finished'
      where ms.player_id=r.player_id;
      if v_avg is null then continue;end if;
      v_overall:=greatest(60,least(99,round(v_avg*10)::integer))::smallint;
      v_stats:=jsonb_build_object('matches',v_matches,'goals',v_goals,'assists',v_assists,'clean_sheets_gk',v_gk,'clean_sheets_def',v_def,'red_cards',v_red,'average_match_rating',round(v_avg,2));
      if v_overall<>v_card.overall then
        insert into public.nexus_card_rating_history(player_card_id,previous_overall,new_overall,stats_snapshot,reason)
          values(v_card.id,v_card.overall,v_overall,v_stats,'Actualización automática por partido oficial finalizado');
      end if;
      update public.nexus_player_cards set overall=v_overall,stats=v_stats where id=v_card.id and (overall<>v_overall or stats is distinct from v_stats);
    end loop;
  end loop;
end;$$;
revoke all on function public.nexus_apply_dynamic_cards_for_match(uuid) from public;
create or replace function public.nexus_match_finish_refresh_cards()
returns trigger language plpgsql security definer set search_path=public,private,pg_temp as $$
begin
  if tg_op='INSERT' then
    if new.status='finished' then perform public.nexus_apply_dynamic_cards_for_match(new.id);end if;
  elsif new.status='finished' and old.status is distinct from new.status then
    perform public.nexus_apply_dynamic_cards_for_match(new.id);
  end if;
  return new;
end;$$;
create or replace function public.nexus_match_stats_refresh_cards()
returns trigger language plpgsql security definer set search_path=public,private,pg_temp as $$
begin
  perform public.nexus_apply_dynamic_cards_for_match(new.match_id);
  return new;
end;$$;
drop trigger if exists nexus_matches_refresh_dynamic_cards on public.matches;
create trigger nexus_matches_refresh_dynamic_cards after insert or update of status on public.matches for each row execute function public.nexus_match_finish_refresh_cards();
drop trigger if exists nexus_player_match_stats_refresh_dynamic_cards on public.player_match_stats;
create trigger nexus_player_match_stats_refresh_dynamic_cards after insert or update on public.player_match_stats for each row execute function public.nexus_match_stats_refresh_cards();

create or replace function public.nexus_generate_base_cards(p_edition_id uuid)
returns integer language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_edition public.nexus_card_editions%rowtype;v_count integer;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede generar cartas base.';end if;
  select * into v_edition from public.nexus_card_editions where id=p_edition_id and status='active';
  if not found then raise exception 'La edición debe estar activa.';end if;
  insert into public.nexus_player_cards(profile_id,edition_id,card_code,edition_title_snapshot,theme_key_snapshot,visual_config_snapshot,card_type,rarity,overall,position,stats,source_type,is_active)
  select p.id,p_edition_id,'BASE-'||upper(substr(replace(p.id::text,'-',''),1,12))||'-'||upper(substr(v_edition.edition_key,1,12)),v_edition.title,v_edition.theme_key,v_edition.visual_config,'base','normal',60,coalesce(nullif(p.primary_position,''),'MC'),'{}'::jsonb,'manual',true
  from public.profiles p
  where not exists(select 1 from public.nexus_player_cards c where c.profile_id=p.id and c.edition_id=p_edition_id and c.card_type='base')
  on conflict do nothing;
  get diagnostics v_count=row_count;
  return v_count;
end;$$;
create unique index if not exists nexus_card_welcome_bonus_once_idx on public.nexus_card_credit_ledger(profile_id) where reason='Bono inicial de bienvenida a NEXUS Card Collection';
insert into public.nexus_card_wallets(profile_id,balance)
select id,250 from public.profiles
on conflict(profile_id) do nothing;
insert into public.nexus_card_credit_ledger(profile_id,delta,reason,actor_profile_id)
select p.id,250,'Bono inicial de bienvenida a NEXUS Card Collection',null
from public.profiles p
on conflict do nothing;

create or replace function public.nexus_create_base_card_for_new_profile()
returns trigger language plpgsql security definer set search_path=public,private,pg_temp as $$
declare v_edition public.nexus_card_editions%rowtype;
begin
  insert into public.nexus_card_wallets(profile_id,balance) values(new.id,250) on conflict(profile_id) do nothing;
  insert into public.nexus_card_credit_ledger(profile_id,delta,reason,actor_profile_id) values(new.id,250,'Bono inicial de bienvenida a NEXUS Card Collection',null) on conflict do nothing;
  select * into v_edition from public.nexus_card_editions
  where status='active' and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now())
  order by created_at desc limit 1;
  if found then
    insert into public.nexus_player_cards(profile_id,edition_id,card_code,edition_title_snapshot,theme_key_snapshot,visual_config_snapshot,card_type,rarity,overall,position,stats,source_type,is_active)
    values(new.id,v_edition.id,'BASE-'||upper(substr(replace(new.id::text,'-',''),1,12))||'-'||upper(substr(v_edition.edition_key,1,12)),v_edition.title,v_edition.theme_key,v_edition.visual_config,'base','normal',60,coalesce(nullif(new.primary_position,''),'MC'),'{}'::jsonb,'manual',true)
    on conflict do nothing;
  end if;
  return new;
end;$$;
drop trigger if exists nexus_profiles_create_base_card on public.profiles;
create trigger nexus_profiles_create_base_card after insert on public.profiles for each row execute function public.nexus_create_base_card_for_new_profile();
revoke all on function public.nexus_generate_base_cards(uuid) from public;
grant execute on function public.nexus_generate_base_cards(uuid) to authenticated;

revoke all on function public.nexus_open_card_pack(uuid) from public;
revoke all on function public.nexus_admin_adjust_card_credits(uuid,bigint,text) from public;
revoke all on function public.nexus_list_card_for_sale(uuid,bigint) from public;
revoke all on function public.nexus_cancel_card_listing(uuid) from public;
revoke all on function public.nexus_buy_card_listing(uuid) from public;
grant execute on function public.nexus_open_card_pack(uuid) to authenticated;
grant execute on function public.nexus_admin_adjust_card_credits(uuid,bigint,text) to authenticated;
grant execute on function public.nexus_list_card_for_sale(uuid,bigint) to authenticated;
grant execute on function public.nexus_cancel_card_listing(uuid) to authenticated;
grant execute on function public.nexus_buy_card_listing(uuid) to authenticated;