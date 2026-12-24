-- NEXUS player profile identity and public follow counters.
alter table public.profiles
  add column if not exists nationality text,
  add column if not exists platform text not null default 'Xbox';

create table if not exists public.player_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followed_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint player_follows_pkey primary key (follower_id, followed_id),
  constraint player_follows_no_self_follow check (follower_id <> followed_id)
);

create index if not exists player_follows_followed_id_idx
  on public.player_follows (followed_id);

alter table public.player_follows enable row level security;

drop policy if exists "Player follows are publicly readable" on public.player_follows;
create policy "Player follows are publicly readable"
  on public.player_follows for select
  to anon, authenticated
  using (true);

drop policy if exists "Players can follow from their own account" on public.player_follows;
create policy "Players can follow from their own account"
  on public.player_follows for insert
  to authenticated
  with check (
    follower_id = (select auth.uid())
    and follower_id <> followed_id
  );

drop policy if exists "Players can unfollow from their own account" on public.player_follows;
create policy "Players can unfollow from their own account"
  on public.player_follows for delete
  to authenticated
  using (follower_id = (select auth.uid()));

grant select on public.player_follows to anon, authenticated;
grant insert, delete on public.player_follows to authenticated;
