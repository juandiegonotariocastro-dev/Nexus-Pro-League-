drop function if exists public.nexus_open_card_pack(uuid);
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
  select w.balance into v_wallet from public.nexus_card_wallets w where w.profile_id=v_user for update;
  if v_wallet<v_pack.price_credits then raise exception 'No tienes créditos suficientes.'; end if;
  select coalesce(sum(w.value::numeric),0) into v_total from jsonb_each_text(v_pack.rarity_weights) w where w.value::numeric>0 and exists(select 1 from public.nexus_player_cards c where c.edition_id=v_pack.edition_id and c.rarity=w.key and c.is_active);
  if coalesce(v_total,0)<=0 then raise exception 'Las probabilidades de este sobre no están configuradas.'; end if;
  update public.nexus_card_wallets w set balance=w.balance-v_pack.price_credits,updated_at=now() where w.profile_id=v_user;
  insert into public.nexus_card_pack_openings(profile_id,pack_id,total_cost,cards_awarded) values(v_user,p_pack_id,v_pack.price_credits,v_pack.cards_per_pack) returning id into v_opening;
  if v_pack.price_credits>0 then insert into public.nexus_card_credit_ledger(profile_id,delta,reason,actor_profile_id) values(v_user,-v_pack.price_credits,'Apertura de sobre: '||v_pack.name,v_user); end if;
  for v_i in 1..v_pack.cards_per_pack loop
    v_roll:=random()*v_total;v_selected:=null;
    for v_weight in select w.key,w.value::numeric as weight from jsonb_each_text(v_pack.rarity_weights) w where w.value::numeric>0 and exists(select 1 from public.nexus_player_cards c where c.edition_id=v_pack.edition_id and c.rarity=w.key and c.is_active) loop
      v_roll:=v_roll-v_weight.weight;
      if v_roll<=0 then v_selected:=v_weight.key;exit;end if;
    end loop;
    select * into v_card from public.nexus_player_cards c
      where c.edition_id=v_pack.edition_id and c.rarity=v_selected and c.is_active
      order by random() limit 1;
    if not found then raise exception 'No hay cartas disponibles para la rareza % de este sobre.',v_selected; end if;
    insert into public.nexus_card_inventory(owner_profile_id,player_card_id,acquired_via) values(v_user,v_card.id,'pack') returning id into v_inventory;
    insert into public.nexus_card_ownership_history(inventory_id,previous_owner_id,new_owner_id,transfer_type) values(v_inventory,null,v_user,'pack');
    insert into public.nexus_card_transactions(inventory_id,buyer_profile_id,seller_profile_id,amount_credits,transaction_type) values(v_inventory,v_user,null,0,'pack');
    return query select v_opening,v_inventory,v_card.id,v_card.card_code,v_card.rarity,v_card.profile_id;
  end loop;
end;$$;
revoke all on function public.nexus_open_card_pack(uuid) from public;
grant execute on function public.nexus_open_card_pack(uuid) to authenticated;