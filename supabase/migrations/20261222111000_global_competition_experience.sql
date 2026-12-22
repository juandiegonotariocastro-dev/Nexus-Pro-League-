-- NEXUS global competition experience: media, moderated hubs and auditable division movement.
-- Additive only. No existing match, team, player or competition record is rewritten.

-- Reuse the media module already wired into the application UI.
create table if not exists public.competition_media (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  created_by uuid not null references public.profiles(id),
  media_type text not null check (media_type in ('live_stream','article','highlight','press_release')),
  provider text not null check (provider in ('twitch','youtube','kick','website','other')),
  title text not null check (length(trim(title)) between 3 and 160),
  description text check (description is null or length(description)<=3000),
  url text not null check (url ~ '^https://'),
  scheduled_at timestamptz,
  published boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists competition_media_public_idx
  on public.competition_media(competition_id,published,scheduled_at desc,created_at desc);
alter table public.competition_media enable row level security;
grant select on public.competition_media to anon,authenticated;
grant insert,update,delete on public.competition_media to authenticated;
drop policy if exists competition_media_public_read on public.competition_media;
create policy competition_media_public_read on public.competition_media
  for select to anon,authenticated using (published or (select private.is_nexus_admin()));
drop policy if exists competition_media_admin_write on public.competition_media;
create policy competition_media_admin_write on public.competition_media
  for all to authenticated using ((select private.is_nexus_admin()))
  with check ((select private.is_nexus_admin()));

create table if not exists public.competition_hub_posts (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  author_profile_id uuid not null references public.profiles(id),
  title text not null check (length(trim(title)) between 3 and 160),
  body text not null check (length(trim(body)) between 5 and 8000),
  status text not null default 'pending' check (status in ('pending','published','hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists competition_hub_posts_feed_idx
  on public.competition_hub_posts(competition_id,status,created_at desc);
create table if not exists public.competition_hub_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.competition_hub_posts(id) on delete cascade,
  author_profile_id uuid not null references public.profiles(id),
  body text not null check (length(trim(body)) between 2 and 3000),
  status text not null default 'pending' check (status in ('pending','published','hidden')),
  created_at timestamptz not null default now()
);
create index if not exists competition_hub_comments_feed_idx
  on public.competition_hub_comments(post_id,status,created_at);
alter table public.competition_hub_posts enable row level security;
alter table public.competition_hub_comments enable row level security;
grant select,insert,update,delete on public.competition_hub_posts,public.competition_hub_comments to authenticated;
grant select on public.competition_hub_posts,public.competition_hub_comments to anon;
drop policy if exists competition_hub_posts_read on public.competition_hub_posts;
create policy competition_hub_posts_read on public.competition_hub_posts
  for select to anon,authenticated using (
    status='published' or author_profile_id=(select auth.uid()) or (select private.is_nexus_admin())
  );
drop policy if exists competition_hub_posts_member_insert on public.competition_hub_posts;
create policy competition_hub_posts_member_insert on public.competition_hub_posts
  for insert to authenticated with check (
    author_profile_id=(select auth.uid()) and (
      (select private.is_nexus_admin()) or exists (
        select 1 from public.competition_entries ce
        join public.team_members tm on tm.team_id=ce.team_id
        where ce.competition_id=competition_hub_posts.competition_id and ce.status='registered'
          and tm.profile_id=(select auth.uid())
      )
    )
  );
drop policy if exists competition_hub_posts_admin_update on public.competition_hub_posts;
create policy competition_hub_posts_admin_update on public.competition_hub_posts
  for update to authenticated using ((select private.is_nexus_admin()))
  with check ((select private.is_nexus_admin()));
drop policy if exists competition_hub_posts_admin_delete on public.competition_hub_posts;
create policy competition_hub_posts_admin_delete on public.competition_hub_posts
  for delete to authenticated using ((select private.is_nexus_admin()));

drop policy if exists competition_hub_comments_read on public.competition_hub_comments;
create policy competition_hub_comments_read on public.competition_hub_comments
  for select to anon,authenticated using (
    status='published' or author_profile_id=(select auth.uid()) or (select private.is_nexus_admin())
  );
drop policy if exists competition_hub_comments_member_insert on public.competition_hub_comments;
create policy competition_hub_comments_member_insert on public.competition_hub_comments
  for insert to authenticated with check (
    author_profile_id=(select auth.uid()) and (
      (select private.is_nexus_admin()) or exists (
        select 1 from public.competition_hub_posts p
        join public.competition_entries ce on ce.competition_id=p.competition_id
        join public.team_members tm on tm.team_id=ce.team_id
        where p.id=competition_hub_comments.post_id and p.status='published' and ce.status='registered'
          and tm.profile_id=(select auth.uid())
      )
    )
  );
drop policy if exists competition_hub_comments_admin_update on public.competition_hub_comments;
create policy competition_hub_comments_admin_update on public.competition_hub_comments
  for update to authenticated using ((select private.is_nexus_admin()))
  with check ((select private.is_nexus_admin()));
drop policy if exists competition_hub_comments_admin_delete on public.competition_hub_comments;
create policy competition_hub_comments_admin_delete on public.competition_hub_comments
  for delete to authenticated using ((select private.is_nexus_admin()));

create table if not exists public.competition_division_movements (
  id uuid primary key default gen_random_uuid(),
  from_competition_id uuid not null references public.competitions(id),
  to_competition_id uuid not null references public.competitions(id),
  team_id uuid not null references public.teams(id),
  movement_type text not null check (movement_type in ('promotion','relegation')),
  final_position integer not null check (final_position > 0),
  points integer not null,
  goal_difference integer not null,
  goals_for integer not null,
  status text not null default 'pending' check (status in ('pending','applied','rejected')),
  created_by uuid not null references public.profiles(id),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique(from_competition_id,to_competition_id,team_id),
  check (from_competition_id<>to_competition_id)
);
create index if not exists competition_division_movements_review_idx
  on public.competition_division_movements(status,created_at desc);
alter table public.competition_division_movements enable row level security;
grant select on public.competition_division_movements to anon,authenticated;
grant update on public.competition_division_movements to authenticated;
drop policy if exists division_movements_public_read on public.competition_division_movements;
create policy division_movements_public_read on public.competition_division_movements
  for select to anon,authenticated using (status='applied' or (select private.is_nexus_admin()));
drop policy if exists division_movements_admin_update on public.competition_division_movements;
create policy division_movements_admin_update on public.competition_division_movements
  for update to authenticated using ((select private.is_nexus_admin()))
  with check ((select private.is_nexus_admin()));

create or replace function public.nexus_prepare_division_movements(
  p_source_competition_id uuid,
  p_promotion_target_id uuid,
  p_relegation_target_id uuid
) returns integer
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_source public.competitions%rowtype;
  v_promote public.competitions%rowtype;
  v_relegate public.competitions%rowtype;
  v_admin uuid;
  v_entries integer;
  v_added integer := 0;
  v_relegated integer := 0;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede preparar ascensos y descensos.'; end if;
  v_admin:=auth.uid();
  select * into v_source from public.competitions where id=p_source_competition_id for update;
  if not found then raise exception 'No existe la competición de origen.'; end if;
  if v_source.status<>'finished' then raise exception 'La temporada debe estar cerrada antes de preparar ascensos y descensos.'; end if;
  if exists(select 1 from public.matches where competition_id=v_source.id and coalesce(status,'') not in ('finished','cancelled')) then
    raise exception 'No se puede cerrar la tabla: hay partidos sin resultado oficial confirmado.';
  end if;
  if not exists(select 1 from public.matches where competition_id=v_source.id and status='finished') then
    raise exception 'No hay partidos oficiales finalizados para calcular la tabla.';
  end if;
  select count(*) into v_entries from public.competition_entries where competition_id=v_source.id and status='registered';
  if v_entries < v_source.min_teams then raise exception 'No hay suficientes equipos inscritos para calcular movimientos.'; end if;
  if v_source.promotion_slots+v_source.relegation_slots>v_entries then raise exception 'Las plazas de ascenso y descenso superan el número de clubes inscritos.'; end if;

  if v_source.promotion_slots>0 then
    if p_promotion_target_id is null then raise exception 'Selecciona la división de ascenso.'; end if;
    select * into v_promote from public.competitions where id=p_promotion_target_id;
    if not found or v_promote.division_tier<>v_source.division_tier-1
      or v_promote.parent_competition_id is distinct from v_source.parent_competition_id
      or v_promote.season_id is distinct from v_source.season_id
      or v_promote.status not in ('registration','upcoming') then
      raise exception 'La división de ascenso debe ser la división hermana inmediata y estar abierta.';
    end if;
  end if;
  if v_source.relegation_slots>0 then
    if p_relegation_target_id is null then raise exception 'Selecciona la división de descenso.'; end if;
    select * into v_relegate from public.competitions where id=p_relegation_target_id;
    if not found or v_relegate.division_tier<>v_source.division_tier+1
      or v_relegate.parent_competition_id is distinct from v_source.parent_competition_id
      or v_relegate.season_id is distinct from v_source.season_id
      or v_relegate.status not in ('registration','upcoming') then
      raise exception 'La división de descenso debe ser la división hermana inmediata y estar abierta.';
    end if;
  end if;

  if exists(select 1 from public.matches where competition_id=v_source.id and status='finished' and winner_team_id is null and home_goals<>away_goals) then
    raise exception 'Hay resultados finalizados sin ganador consistente; revisa las actas.';
  end if;

  with per_team as (
    select ce.team_id,
      coalesce(sum(x.played),0)::integer as played,
      coalesce(sum(x.points),0)::integer as points,
      coalesce(sum(x.gf),0)::integer as gf,
      coalesce(sum(x.ga),0)::integer as ga
    from public.competition_entries ce
    left join (
      select m.home_team_id as team_id,1 as played,
        case when m.home_goals>m.away_goals then 3 when m.home_goals=m.away_goals then 1 else 0 end as points,
        m.home_goals as gf,m.away_goals as ga
      from public.matches m where m.competition_id=v_source.id and m.status='finished'
      union all
      select m.away_team_id,1,
        case when m.away_goals>m.home_goals then 3 when m.away_goals=m.home_goals then 1 else 0 end,
        m.away_goals,m.home_goals
      from public.matches m where m.competition_id=v_source.id and m.status='finished'
      union all
      select b.team_id,0,b.bye_points,0,0 from public.competition_swiss_byes b where b.competition_id=v_source.id
    ) x on x.team_id=ce.team_id
    where ce.competition_id=v_source.id and ce.status='registered'
    group by ce.team_id
  ), ranked as (
    select p.*,row_number() over(order by points desc,(gf-ga) desc,gf desc,played desc,t.name asc) as position
    from per_team p join public.teams t on t.id=p.team_id
  )
  insert into public.competition_division_movements(
    from_competition_id,to_competition_id,team_id,movement_type,final_position,
    points,goal_difference,goals_for,status,created_by
  )
  select v_source.id,v_promote.id,r.team_id,'promotion',r.position,r.points,r.gf-r.ga,r.gf,'pending',v_admin
  from ranked r where v_source.promotion_slots>0 and r.position<=v_source.promotion_slots
  on conflict(from_competition_id,to_competition_id,team_id) do nothing;
  get diagnostics v_added = row_count;

  with per_team as (
    select ce.team_id,coalesce(sum(x.points),0)::integer as points,
      coalesce(sum(x.gf),0)::integer as gf,coalesce(sum(x.ga),0)::integer as ga,
      coalesce(sum(x.played),0)::integer as played
    from public.competition_entries ce
    left join (
      select home_team_id as team_id,1 as played,
        case when home_goals>away_goals then 3 when home_goals=away_goals then 1 else 0 end as points,
        home_goals as gf,away_goals as ga
      from public.matches where competition_id=v_source.id and status='finished'
      union all
      select away_team_id,1,
        case when away_goals>home_goals then 3 when away_goals=home_goals then 1 else 0 end,
        away_goals,home_goals
      from public.matches where competition_id=v_source.id and status='finished'
      union all
      select b.team_id,0,b.bye_points,0,0 from public.competition_swiss_byes b where b.competition_id=v_source.id
    ) x on x.team_id=ce.team_id
    where ce.competition_id=v_source.id and ce.status='registered'
    group by ce.team_id
  ), ranked as (
    select p.*,row_number() over(order by points asc,(gf-ga) asc,gf asc,played desc,t.name asc) as reverse_position
    from per_team p join public.teams t on t.id=p.team_id
  )
  insert into public.competition_division_movements(
    from_competition_id,to_competition_id,team_id,movement_type,final_position,
    points,goal_difference,goals_for,status,created_by
  )
  select v_source.id,v_relegate.id,r.team_id,'relegation',
    v_entries-r.reverse_position+1,r.points,r.gf-r.ga,r.gf,'pending',v_admin
  from ranked r where v_source.relegation_slots>0 and r.reverse_position<=v_source.relegation_slots
  on conflict(from_competition_id,to_competition_id,team_id) do nothing;
  get diagnostics v_relegated = row_count;
  return v_added + v_relegated;
end;
$$;

create or replace function public.nexus_apply_division_movement(p_movement_id uuid,p_approve boolean)
returns void
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare
  v public.competition_division_movements%rowtype;
begin
  if not private.is_nexus_admin() then raise exception 'Solo administración puede resolver movimientos.'; end if;
  select * into v from public.competition_division_movements where id=p_movement_id for update;
  if not found then raise exception 'No existe la propuesta de movimiento.'; end if;
  if v.status<>'pending' then raise exception 'La propuesta ya fue resuelta.'; end if;
  if p_approve then
    if not exists(select 1 from public.competitions where id=v.from_competition_id and status='finished') then
      raise exception 'La competición de origen debe estar cerrada.';
    end if;
    if not exists(select 1 from public.competitions where id=v.to_competition_id and status in ('registration','upcoming')) then
      raise exception 'La competición de destino ya no acepta movimientos.';
    end if;
    if exists(select 1 from public.matches where competition_id=v.from_competition_id and coalesce(status,'') not in ('finished','cancelled')) then
      raise exception 'No se puede aplicar el movimiento: la competición de origen tiene partidos pendientes.';
    end if;
    if not exists(select 1 from public.competition_entries where competition_id=v.from_competition_id and team_id=v.team_id and status='registered') then
      raise exception 'El equipo ya no pertenece a la competición de origen.';
    end if;
    if exists(select 1 from public.competition_entries where competition_id=v.to_competition_id and team_id=v.team_id) then
      raise exception 'El equipo ya está inscrito en la división de destino.';
    end if;
    delete from public.competition_entries where competition_id=v.from_competition_id and team_id=v.team_id;
    insert into public.competition_entries(competition_id,team_id,status)
    values(v.to_competition_id,v.team_id,'registered');
    update public.competition_division_movements
      set status='applied',reviewed_by=auth.uid(),reviewed_at=now()
      where id=p_movement_id;
  else
    update public.competition_division_movements
      set status='rejected',reviewed_by=auth.uid(),reviewed_at=now()
      where id=p_movement_id;
  end if;
end;
$$;

revoke all on function public.nexus_prepare_division_movements(uuid,uuid,uuid) from public,anon;
revoke all on function public.nexus_apply_division_movement(uuid,boolean) from public,anon;
grant execute on function public.nexus_prepare_division_movements(uuid,uuid,uuid) to authenticated;
grant execute on function public.nexus_apply_division_movement(uuid,boolean) to authenticated;


create or replace function public.nexus_register_team_for_competition(
  p_competition_id uuid,
  p_team_id uuid
) returns uuid
language plpgsql
security definer
set search_path=public,private,pg_temp
as $nexus_register$
declare
  v_comp public.competitions%rowtype;
  v_entry_id uuid;
begin
  if auth.uid() is null then raise exception 'Inicia sesión para inscribir un club.'; end if;
  select * into v_comp from public.competitions where id=p_competition_id for update;
  if not found then raise exception 'La competición no existe.'; end if;
  if v_comp.status<>'registration' then raise exception 'El registro de esta competición está cerrado.'; end if;
  if v_comp.registration_mode='invite' and not private.is_nexus_admin() then
    raise exception 'Esta competición funciona por invitación.';
  end if;
  if not private.is_nexus_admin() and not private.is_team_coach(p_team_id) then
    raise exception 'Solo el DT del club puede inscribirlo.';
  end if;
  if not exists(select 1 from public.teams where id=p_team_id and coalesce(approval_status,'approved')='approved') then
    raise exception 'Solo se pueden inscribir clubes aprobados.';
  end if;
  if exists(select 1 from public.competition_entries where competition_id=p_competition_id and team_id=p_team_id) then
    raise exception 'El club ya está inscrito en esta competición.';
  end if;
  if v_comp.max_teams is not null and (
    select count(*) from public.competition_entries where competition_id=p_competition_id and status='registered'
  )>=v_comp.max_teams then
    raise exception 'La competición alcanzó el máximo de clubes.';
  end if;
  insert into public.competition_entries(competition_id,team_id,status)
  values(p_competition_id,p_team_id,'registered')
  returning id into v_entry_id;
  return v_entry_id;
end;
$nexus_register$;
revoke all on function public.nexus_register_team_for_competition(uuid,uuid) from public,anon;
grant execute on function public.nexus_register_team_for_competition(uuid,uuid) to authenticated;

-- Restrict the inbox update surface to its read timestamp only.
revoke update on public.notifications from authenticated;
grant update(read_at) on public.notifications to authenticated;
