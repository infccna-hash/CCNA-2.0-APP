-- Neon Grid: accounts, cloud saves and the weekly league.
-- Run once in the Supabase SQL editor (Database → SQL Editor → New query → paste → Run).

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  callsign text not null check (char_length(callsign) between 1 and 16),
  xp integer not null default 0,
  save jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.weekly_xp (
  user_id uuid not null references public.profiles on delete cascade,
  week_start date not null,
  xp integer not null default 0,
  primary key (user_id, week_start)
);

alter table public.profiles enable row level security;
alter table public.weekly_xp enable row level security;

-- Players read and write only their own profile row. Nobody touches weekly_xp directly.
drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles for select using (auth.uid() = id);
drop policy if exists "own profile insert" on public.profiles;
create policy "own profile insert" on public.profiles for insert with check (auth.uid() = id and xp = 0);
drop policy if exists "own profile update" on public.profiles;
create policy "own profile update" on public.profiles for update using (auth.uid() = id);

-- XP only rises through this function, capped per call so a tampered client cannot jump the board.
create or replace function public.add_xp(amount integer)
returns void language plpgsql security definer set search_path = public as $$
declare wk date := date_trunc('week', now() at time zone 'utc')::date;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if amount < 1 or amount > 60 then raise exception 'bad amount'; end if;
  update profiles set xp = xp + amount, updated_at = now() where id = auth.uid();
  insert into weekly_xp (user_id, week_start, xp) values (auth.uid(), wk, amount)
  on conflict (user_id, week_start) do update set xp = weekly_xp.xp + excluded.xp;
end $$;

-- Stop the client from editing xp through the profile update policy.
create or replace function public.keep_xp() returns trigger language plpgsql as $$
begin
  if current_user = 'authenticated' then new.xp := old.xp; end if;
  return new;
end $$;
drop trigger if exists keep_xp on public.profiles;
create trigger keep_xp before update on public.profiles for each row execute function public.keep_xp();

-- This week's top 30, readable by anyone signed in. Shows callsigns and XP only.
create or replace function public.weekly_leaderboard()
returns table (callsign text, xp integer, is_me boolean)
language sql security definer set search_path = public stable as $$
  select p.callsign, w.xp, p.id = auth.uid()
  from weekly_xp w join profiles p on p.id = w.user_id
  where w.week_start = date_trunc('week', now() at time zone 'utc')::date
  order by w.xp desc, p.callsign
  limit 30
$$;

revoke all on function public.add_xp(integer) from public, anon;
grant execute on function public.add_xp(integer) to authenticated;
revoke all on function public.weekly_leaderboard() from public, anon;
grant execute on function public.weekly_leaderboard() to authenticated;
