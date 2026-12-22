-- Enforce temporary-loan match limits against confirmed official match reports.
create table if not exists public.player_loan_match_appearances (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.player_loans(id) on delete cascade,
  match_id uuid not null references public.matches(id) on delete cascade,
  player_id uuid not null references public.profiles(id),
  team_id uuid not null references public.teams(id),
  recorded_at timestamptz not null default now(),
  unique(loan_id,match_id)
);
create index if not exists player_loan_appearances_player_idx
  on public.player_loan_match_appearances(player_id,recorded_at desc);
alter table public.player_loan_match_appearances enable row level security;
grant select on public.player_loan_match_appearances to authenticated;
drop policy if exists player_loan_appearances_involved_read on public.player_loan_match_appearances;
create policy player_loan_appearances_involved_read on public.player_loan_match_appearances
  for select to authenticated using (
    player_id=(select auth.uid()) or (select private.is_nexus_admin())
    or (select private.is_team_coach(team_id))
  );

create unique index if not exists player_loans_one_approved_per_player
  on public.player_loans(player_id) where status='approved';

create or replace function private.nexus_validate_loan_match_report()
returns trigger
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_match public.matches%rowtype;
  v_stat jsonb;
  v_player uuid;
  v_loan public.player_loans%rowtype;
  v_pending integer;
begin
  if new.status not in ('submitted','confirmed') or new.player_stats is null then return new; end if;
  select * into v_match from public.matches where id=new.match_id;
  if not found then raise exception 'Partido del acta no encontrado.'; end if;
  for v_stat in select value from jsonb_array_elements(new.player_stats) loop
    begin
      v_player:=(v_stat->>'player_id')::uuid;
    exception when others then
      raise exception 'El acta contiene un ID de jugador inválido.';
    end;
    select * into v_loan
    from public.player_loans l
    where l.player_id=v_player and l.to_team_id=new.team_id and l.status in ('approved','completed')
      and (l.competition_id is null or l.competition_id=v_match.competition_id)
      and (l.season_id is null or l.season_id=v_match.season_id)
      and (l.starts_at is null or l.starts_at<=coalesce(v_match.match_date,now()))
      and (l.ends_at is null or l.ends_at>=coalesce(v_match.match_date,now()))
    order by l.created_at desc limit 1;
    if found then
      if exists(select 1 from public.player_loan_match_appearances a where a.loan_id=v_loan.id and a.match_id=new.match_id) then
        continue;
      end if;
      select count(distinct r.match_id) into v_pending
      from public.match_team_reports r
      join public.matches m on m.id=r.match_id
      where r.team_id=new.team_id and r.match_id<>new.match_id
        and r.status in ('submitted','confirmed')
        and m.status not in ('finished','cancelled')
        and exists(
          select 1 from jsonb_array_elements(r.player_stats) as existing_stat(value)
          where existing_stat.value->>'player_id'=v_player::text
        );
      if v_loan.matches_used+v_pending>=v_loan.match_limit then
        raise exception 'La cesión de este jugador alcanzó su límite de partidos o ya está convocado en otro partido pendiente.';
      end if;
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function private.nexus_validate_loan_match_report() from public,anon,authenticated;
drop trigger if exists nexus_validate_loan_match_report on public.match_team_reports;
create trigger nexus_validate_loan_match_report
  before insert or update of match_id,team_id,player_stats,status on public.match_team_reports
  for each row execute function private.nexus_validate_loan_match_report();

create or replace function private.nexus_record_loan_match_appearances()
returns trigger
language plpgsql
security definer
set search_path=public,private,pg_temp
as $$
declare
  v_report record;
  v_stat jsonb;
  v_player uuid;
  v_loan public.player_loans%rowtype;
  v_appearance uuid;
begin
  if new.status is distinct from old.status and new.status='finished' then
    for v_report in
      select team_id,player_stats from public.match_team_reports
      where match_id=new.id and status='confirmed'
    loop
      for v_stat in select value from jsonb_array_elements(v_report.player_stats) loop
        begin v_player:=(v_stat->>'player_id')::uuid;
        exception when others then continue;
        end;
        select * into v_loan
        from public.player_loans l
        where l.player_id=v_player and l.to_team_id=v_report.team_id and l.status='approved'
          and (l.competition_id is null or l.competition_id=new.competition_id)
          and (l.season_id is null or l.season_id=new.season_id)
          and (l.starts_at is null or l.starts_at<=coalesce(new.match_date,now()))
          and (l.ends_at is null or l.ends_at>=coalesce(new.match_date,now()))
        order by l.created_at desc limit 1
        for update;
        if found then
          insert into public.player_loan_match_appearances(loan_id,match_id,player_id,team_id)
          values(v_loan.id,new.id,v_player,v_report.team_id)
          on conflict(loan_id,match_id) do nothing
          returning id into v_appearance;
          if v_appearance is not null then
            update public.player_loans
              set matches_used=matches_used+1,
                  status=case when matches_used+1>=match_limit then 'completed' else status end
              where id=v_loan.id;
            v_appearance:=null;
          end if;
        end if;
      end loop;
    end loop;
  end if;
  return new;
end;
$$;
revoke all on function private.nexus_record_loan_match_appearances() from public,anon,authenticated;
drop trigger if exists nexus_record_loan_match_appearances on public.matches;
create trigger nexus_record_loan_match_appearances
  after update of status on public.matches
  for each row execute function private.nexus_record_loan_match_appearances();

comment on table public.player_loan_match_appearances is 'Confirmed official match appearances that consume a temporary-loan match allowance.';
