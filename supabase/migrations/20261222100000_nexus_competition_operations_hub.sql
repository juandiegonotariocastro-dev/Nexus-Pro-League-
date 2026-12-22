-- NEXUS competition operations: versioned rules, announcements, discipline, scouting, loans and notifications.
-- This migration is committed to the feature branch only; it is not applied to production here.

create table if not exists public.competition_rules (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  version integer not null check (version > 0),
  title text not null check (length(trim(title)) between 3 and 160),
  body text not null check (length(trim(body)) between 10 and 20000),
  effective_at timestamptz not null default now(),
  published boolean not null default false,
  source_reference_url text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (competition_id, version),
  check (source_reference_url is null or source_reference_url ~ '^https://')
);
create index if not exists competition_rules_public_idx
  on public.competition_rules(competition_id, published, version desc);

create table if not exists public.competition_rule_acceptances (
  id uuid primary key default gen_random_uuid(),
  rule_id uuid not null references public.competition_rules(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  accepted_at timestamptz not null default now(),
  unique (rule_id, profile_id)
);
create index if not exists competition_rule_acceptances_profile_idx
  on public.competition_rule_acceptances(profile_id, accepted_at desc);

create table if not exists public.competition_announcements (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(id) on delete cascade,
  author_profile_id uuid not null references public.profiles(id),
  title text not null check (length(trim(title)) between 3 and 160),
  body text not null check (length(trim(body)) between 5 and 12000),
  announcement_type text not null default 'general'
    check (announcement_type in ('general','schedule','discipline','registration','result','maintenance')),
  pinned boolean not null default false,
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists competition_announcements_feed_idx
  on public.competition_announcements(competition_id, published, pinned desc, created_at desc);

create table if not exists public.disciplinary_cases (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid references public.competitions(id) on delete set null,
  match_id uuid references public.matches(id) on delete set null,
  profile_id uuid not null references public.profiles(id),
  team_id uuid references public.teams(id) on delete set null,
  reported_by uuid not null references public.profiles(id),
  category text not null check (category in ('fair_play','eligibility','abusive_behavior','match_abandonment','cheating','other')),
  details text not null check (length(trim(details)) between 10 and 6000),
  evidence_url text,
  status text not null default 'open'
    check (status in ('open','under_review','decided','dismissed','appealed')),
  decision text,
  ban_matches integer not null default 0 check (ban_matches between 0 and 99),
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (evidence_url is null or evidence_url ~ '^https://')
);
create index if not exists disciplinary_cases_competition_idx
  on public.disciplinary_cases(competition_id, created_at desc);
create index if not exists disciplinary_cases_profile_idx
  on public.disciplinary_cases(profile_id, status);

create table if not exists public.disciplinary_appeals (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.disciplinary_cases(id) on delete cascade,
  appellant_profile_id uuid not null references public.profiles(id),
  reason text not null check (length(trim(reason)) between 10 and 5000),
  evidence_url text,
  status text not null default 'pending'
    check (status in ('pending','accepted','rejected')),
  resolution text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (evidence_url is null or evidence_url ~ '^https://')
);
create index if not exists disciplinary_appeals_case_idx
  on public.disciplinary_appeals(case_id, created_at desc);

create table if not exists public.scouting_profiles (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  position text not null,
  platform text not null default 'crossplay'
    check (platform in ('crossplay','playstation','xbox','pc')),
  availability text not null default 'available'
    check (availability in ('available','weekends','evenings','trial_only')),
  level_note text,
  bio text,
  status text not null default 'active' check (status in ('active','paused','closed')),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (level_note is null or length(level_note) <= 120),
  check (bio is null or length(bio) <= 1000)
);
create index if not exists scouting_profiles_search_idx
  on public.scouting_profiles(status, platform, position);

create table if not exists public.scouting_requests (
  id uuid primary key default gen_random_uuid(),
  scouting_profile_id uuid not null references public.scouting_profiles(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  requested_by uuid not null references public.profiles(id),
  message text not null check (length(trim(message)) between 5 and 2000),
  status text not null default 'pending'
    check (status in ('pending','accepted','rejected','cancelled')),
  response text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (scouting_profile_id, team_id, status)
);
create index if not exists scouting_requests_team_idx
  on public.scouting_requests(team_id, status, created_at desc);

create table if not exists public.player_loans (
  id uuid primary key default gen_random_uuid(),
  season_id uuid references public.seasons(id) on delete set null,
  competition_id uuid references public.competitions(id) on delete set null,
  player_id uuid not null references public.profiles(id),
  from_team_id uuid not null references public.teams(id),
  to_team_id uuid not null references public.teams(id),
  requested_by uuid not null references public.profiles(id),
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','cancelled','completed')),
  starts_at timestamptz,
  ends_at timestamptz,
  match_limit integer not null default 1 check (match_limit between 1 and 20),
  matches_used integer not null default 0 check (matches_used between 0 and match_limit),
  terms text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check (from_team_id <> to_team_id),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  check (terms is null or length(terms) <= 2000)
);
create index if not exists player_loans_player_status_idx
  on public.player_loans(player_id, status, starts_at, ends_at);
create index if not exists player_loans_team_status_idx
  on public.player_loans(to_team_id, status, created_at desc);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  notification_type text not null,
  title text not null check (length(trim(title)) between 2 and 140),
  body text not null check (length(trim(body)) between 2 and 1200),
  reference_id uuid,
  href text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (profile_id, notification_type, reference_id),
  check (href is null or href like '/%')
);
create index if not exists notifications_inbox_idx
  on public.notifications(profile_id, read_at, created_at desc);

-- RLS is mandatory for every exposed table.
alter table public.competition_rules enable row level security;
alter table public.competition_rule_acceptances enable row level security;
alter table public.competition_announcements enable row level security;
alter table public.disciplinary_cases enable row level security;
alter table public.disciplinary_appeals enable row level security;
alter table public.scouting_profiles enable row level security;
alter table public.scouting_requests enable row level security;
alter table public.player_loans enable row level security;
alter table public.notifications enable row level security;

grant select on public.competition_rules, public.competition_announcements, public.scouting_profiles to anon, authenticated;
grant select, insert on public.competition_rule_acceptances to authenticated;
grant select, insert, update, delete on public.competition_rules, public.competition_announcements to authenticated;
grant select, insert, update on public.disciplinary_cases, public.disciplinary_appeals to authenticated;
grant select, insert, update, delete on public.scouting_profiles to authenticated;
grant select, insert on public.scouting_requests to authenticated;
grant update(status,response,updated_at) on public.scouting_requests to authenticated;
grant select, insert on public.player_loans to authenticated;
grant update(status,reviewed_by,reviewed_at) on public.player_loans to authenticated;
grant select, update on public.notifications to authenticated;

drop policy if exists competition_rules_public_read on public.competition_rules;
create policy competition_rules_public_read on public.competition_rules
  for select to anon, authenticated using (published or (select private.is_nexus_admin()));
drop policy if exists competition_rules_admin_write on public.competition_rules;
create policy competition_rules_admin_write on public.competition_rules
  for all to authenticated using ((select private.is_nexus_admin()))
  with check ((select private.is_nexus_admin()));

drop policy if exists competition_rule_acceptances_read on public.competition_rule_acceptances;
create policy competition_rule_acceptances_read on public.competition_rule_acceptances
  for select to authenticated using (profile_id=(select auth.uid()) or (select private.is_nexus_admin()));
drop policy if exists competition_rule_acceptances_insert on public.competition_rule_acceptances;
create policy competition_rule_acceptances_insert on public.competition_rule_acceptances
  for insert to authenticated with check (
    profile_id=(select auth.uid()) and exists (
      select 1 from public.competition_rules r where r.id=rule_id and r.published
    )
  );

drop policy if exists competition_announcements_public_read on public.competition_announcements;
create policy competition_announcements_public_read on public.competition_announcements
  for select to anon, authenticated using (published or (select private.is_nexus_admin()));
drop policy if exists competition_announcements_admin_write on public.competition_announcements;
create policy competition_announcements_admin_write on public.competition_announcements
  for all to authenticated using ((select private.is_nexus_admin()))
  with check ((select private.is_nexus_admin()));

drop policy if exists disciplinary_cases_involved_read on public.disciplinary_cases;
create policy disciplinary_cases_involved_read on public.disciplinary_cases
  for select to authenticated using (
    (select private.is_nexus_admin()) or profile_id=(select auth.uid())
    or (team_id is not null and (select private.is_team_coach(team_id)))
  );
drop policy if exists disciplinary_cases_report_insert on public.disciplinary_cases;
create policy disciplinary_cases_report_insert on public.disciplinary_cases
  for insert to authenticated with check (
    reported_by=(select auth.uid()) and (
      (select private.is_nexus_admin()) or
      (team_id is not null and (select private.is_team_coach(team_id)))
    )
  );
drop policy if exists disciplinary_cases_admin_update on public.disciplinary_cases;
create policy disciplinary_cases_admin_update on public.disciplinary_cases
  for update to authenticated using ((select private.is_nexus_admin()))
  with check ((select private.is_nexus_admin()));

drop policy if exists disciplinary_appeals_involved_read on public.disciplinary_appeals;
create policy disciplinary_appeals_involved_read on public.disciplinary_appeals
  for select to authenticated using (
    appellant_profile_id=(select auth.uid()) or (select private.is_nexus_admin())
    or exists (
      select 1 from public.disciplinary_cases c
      where c.id=case_id and c.team_id is not null
        and (select private.is_team_coach(c.team_id))
    )
  );
drop policy if exists disciplinary_appeals_self_insert on public.disciplinary_appeals;
create policy disciplinary_appeals_self_insert on public.disciplinary_appeals
  for insert to authenticated with check (
    appellant_profile_id=(select auth.uid()) and exists (
      select 1 from public.disciplinary_cases c
      where c.id=case_id and c.profile_id=(select auth.uid())
        and c.status in ('open','under_review','decided','appealed')
    )
  );
drop policy if exists disciplinary_appeals_admin_update on public.disciplinary_appeals;
create policy disciplinary_appeals_admin_update on public.disciplinary_appeals
  for update to authenticated using ((select private.is_nexus_admin()))
  with check ((select private.is_nexus_admin()));

drop policy if exists scouting_profiles_public_read on public.scouting_profiles;
create policy scouting_profiles_public_read on public.scouting_profiles
  for select to anon, authenticated using (status='active' or profile_id=(select auth.uid()));
drop policy if exists scouting_profiles_self_write on public.scouting_profiles;
create policy scouting_profiles_self_write on public.scouting_profiles
  for all to authenticated using (profile_id=(select auth.uid()))
  with check (profile_id=(select auth.uid()));

drop policy if exists scouting_requests_involved_read on public.scouting_requests;
create policy scouting_requests_involved_read on public.scouting_requests
  for select to authenticated using (
    (select private.is_nexus_admin()) or requested_by=(select auth.uid())
    or exists (select 1 from public.scouting_profiles sp where sp.id=scouting_profile_id and sp.profile_id=(select auth.uid()))
    or (select private.is_team_coach(team_id))
  );
drop policy if exists scouting_requests_team_insert on public.scouting_requests;
create policy scouting_requests_team_insert on public.scouting_requests
  for insert to authenticated with check (
    requested_by=(select auth.uid()) and (select private.is_team_coach(team_id))
  );
drop policy if exists scouting_requests_player_update on public.scouting_requests;
create policy scouting_requests_player_update on public.scouting_requests
  for update to authenticated using (
    (select private.is_nexus_admin()) or exists (
      select 1 from public.scouting_profiles sp
      where sp.id=scouting_profile_id and sp.profile_id=(select auth.uid())
    )
  ) with check (
    (select private.is_nexus_admin()) or exists (
      select 1 from public.scouting_profiles sp
      where sp.id=scouting_profile_id and sp.profile_id=(select auth.uid())
    )
  );

drop policy if exists player_loans_involved_read on public.player_loans;
create policy player_loans_involved_read on public.player_loans
  for select to authenticated using (
    (select private.is_nexus_admin()) or player_id=(select auth.uid())
    or (select private.is_team_coach(from_team_id))
    or (select private.is_team_coach(to_team_id))
  );
drop policy if exists player_loans_coach_insert on public.player_loans;
create policy player_loans_coach_insert on public.player_loans
  for insert to authenticated with check (
    requested_by=(select auth.uid()) and (
      (select private.is_nexus_admin()) or (
        (select private.is_team_coach(from_team_id)) and exists (
          select 1 from public.team_members tm
          where tm.team_id=from_team_id and tm.profile_id=player_id
            and tm.membership_role not in ('coach','dt')
        )
      )
    )
  );
drop policy if exists player_loans_admin_update on public.player_loans;
create policy player_loans_admin_update on public.player_loans
  for update to authenticated using ((select private.is_nexus_admin()))
  with check ((select private.is_nexus_admin()));

drop policy if exists notifications_self_read on public.notifications;
create policy notifications_self_read on public.notifications
  for select to authenticated using (profile_id=(select auth.uid()));
drop policy if exists notifications_self_update on public.notifications;
create policy notifications_self_update on public.notifications
  for update to authenticated using (profile_id=(select auth.uid()))
  with check (profile_id=(select auth.uid()));

-- Announcements and disciplinary decisions create an inbox item for the relevant users.
create or replace function private.nexus_notify_competition_announcement()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  if new.published then
    insert into public.notifications(profile_id,notification_type,title,body,reference_id,href)
    select distinct tm.profile_id,'competition_announcement',new.title,
      left(new.body,1000),new.id,'/competitions/'||new.competition_id::text
    from public.competition_entries ce
    join public.team_members tm on tm.team_id=ce.team_id
    where ce.competition_id=new.competition_id
    on conflict (profile_id,notification_type,reference_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.nexus_notify_competition_announcement() from public, anon, authenticated;
drop trigger if exists nexus_competition_announcement_notification on public.competition_announcements;
create trigger nexus_competition_announcement_notification
  after insert on public.competition_announcements
  for each row execute function private.nexus_notify_competition_announcement();

create or replace function private.nexus_notify_disciplinary_case()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  insert into public.notifications(profile_id,notification_type,title,body,reference_id,href)
  values (new.profile_id,'disciplinary_case','Nueva incidencia disciplinaria',
    left(new.details,1000),new.id,'/discipline/'||new.id::text)
  on conflict (profile_id,notification_type,reference_id) do nothing;
  return new;
end;
$$;
revoke all on function private.nexus_notify_disciplinary_case() from public, anon, authenticated;
drop trigger if exists nexus_disciplinary_case_notification on public.disciplinary_cases;
create trigger nexus_disciplinary_case_notification
  after insert on public.disciplinary_cases
  for each row execute function private.nexus_notify_disciplinary_case();

create or replace function private.nexus_notify_appeal_resolution()
returns trigger
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
begin
  if new.status is distinct from old.status and new.status in ('accepted','rejected') then
    insert into public.notifications(profile_id,notification_type,title,body,reference_id,href)
    values (new.appellant_profile_id,'appeal_resolution','Tu apelación fue resuelta',
      coalesce(new.resolution,'Consulta el expediente para ver la resolución.'),new.id,'/discipline/'||new.case_id::text)
    on conflict (profile_id,notification_type,reference_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function private.nexus_notify_appeal_resolution() from public, anon, authenticated;
drop trigger if exists nexus_appeal_resolution_notification on public.disciplinary_appeals;
create trigger nexus_appeal_resolution_notification
  after update on public.disciplinary_appeals
  for each row execute function private.nexus_notify_appeal_resolution();

comment on table public.competition_rules is 'Versioned official rules for each NEXUS competition.';
comment on table public.competition_announcements is 'Moderated official announcements attached to existing competitions.';
comment on table public.disciplinary_cases is 'Auditable disciplinary case records; uses existing profile and match identities.';
comment on table public.disciplinary_appeals is 'Appeals against disciplinary case decisions.';
comment on table public.scouting_profiles is 'Player opt-in scouting availability, not a duplicate player directory.';
comment on table public.scouting_requests is 'Tryout requests linked to an opt-in scouting profile and an existing team.';
comment on table public.player_loans is 'Temporary player loan records linked to existing players and clubs; does not silently alter permanent memberships.';
comment on table public.notifications is 'User-owned operational inbox notifications.';
