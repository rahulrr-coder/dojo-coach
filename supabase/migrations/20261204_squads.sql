-- Squads and leaderboards. Run once in the Supabase SQL editor. Safe to re-run.
-- Exposes only display name and scores to other users: never problems, code or emails.

alter table profiles add column if not exists leaderboard_opt_in boolean not null default false;

create table if not exists squads (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 40),
  code text not null unique,
  owner uuid not null references auth.users on delete cascade,
  created_at timestamptz default now()
);

create table if not exists squad_members (
  squad_id uuid references squads on delete cascade,
  user_id uuid references auth.users on delete cascade,
  joined_at timestamptz default now(),
  primary key (squad_id, user_id)
);

alter table squads enable row level security;
alter table squad_members enable row level security;

-- Membership check as a security definer function, so the policies do not recurse into themselves.
create or replace function is_squad_member(p_squad uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from squad_members where squad_id = p_squad and user_id = auth.uid());
$$;

drop policy if exists squads_select_member on squads;
create policy squads_select_member on squads for select to authenticated
  using (is_squad_member(id));

drop policy if exists squad_members_select_same_squad on squad_members;
create policy squad_members_select_same_squad on squad_members for select to authenticated
  using (is_squad_member(squad_id));

drop policy if exists squad_members_delete_own on squad_members;
create policy squad_members_delete_own on squad_members for delete to authenticated
  using (user_id = auth.uid());

-- 3 on your own, 2 light hint, 1 level 2, 0.5 level 3 or deeper.
create or replace function solve_points(p_unaided boolean, p_max_level int) returns numeric
language sql immutable as $$
  select (case
    when coalesce(p_unaided, false) or coalesce(p_max_level, 0) = 0 then 3
    when p_max_level = 1 then 2
    when p_max_level = 2 then 1
    else 0.5
  end)::numeric;
$$;

create or replace function create_squad(p_name text) returns table(id uuid, code text)
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- no 0 O 1 I
  new_code text;
  new_id uuid;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if (select count(*) from squads s where s.owner = uid) >= 10 then
    raise exception 'You can own at most 10 squads';
  end if;
  loop
    new_code := '';
    for i in 1..6 loop
      new_code := new_code || substr(alphabet, 1 + floor(random() * 32)::int, 1);
    end loop;
    exit when not exists (select 1 from squads s where s.code = new_code);
  end loop;
  insert into squads (name, code, owner) values (trim(p_name), new_code, uid) returning squads.id into new_id;
  insert into squad_members (squad_id, user_id) values (new_id, uid);
  return query select new_id, new_code;
end;
$$;

create or replace function join_squad(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  sid uuid;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  select s.id into sid from squads s where s.code = upper(trim(p_code));
  if sid is null then raise exception 'Squad not found'; end if;
  if not exists (select 1 from squad_members m where m.squad_id = sid and m.user_id = uid)
     and (select count(*) from squad_members m where m.squad_id = sid) >= 50 then
    raise exception 'Squad is full';
  end if;
  insert into squad_members (squad_id, user_id) values (sid, uid) on conflict do nothing;
  return sid;
end;
$$;

create or replace function squad_leaderboard(p_squad uuid)
returns table(user_id uuid, display_name text, points numeric, solved int, unaided int, is_me boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from squad_members m where m.squad_id = p_squad and m.user_id = auth.uid()) then
    raise exception 'Not a member';
  end if;
  return query
    select m.user_id,
           coalesce(p.display_name, 'Student'),
           coalesce(sum(solve_points(s.unaided, s.max_level)), 0)::numeric,
           count(s.problem_id)::int,
           (count(s.problem_id) filter (where coalesce(s.unaided, false) or coalesce(s.max_level, 0) = 0))::int,
           m.user_id = auth.uid()
    from squad_members m
    left join profiles p on p.id = m.user_id
    left join solved s on s.user_id = m.user_id
    where m.squad_id = p_squad
    group by m.user_id, p.display_name
    order by 3 desc, 4 desc, 2;
end;
$$;

create or replace function global_leaderboard()
returns table(rank bigint, display_name text, points numeric, solved int, unaided int, is_me boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  return query
    with scores as (
      select p.id,
             coalesce(p.display_name, 'Student') as name,
             coalesce(sum(solve_points(s.unaided, s.max_level)), 0)::numeric as pts,
             count(s.problem_id)::int as n,
             (count(s.problem_id) filter (where coalesce(s.unaided, false) or coalesce(s.max_level, 0) = 0))::int as un
      from profiles p
      left join solved s on s.user_id = p.id
      where p.leaderboard_opt_in
      group by p.id, p.display_name
    ),
    ranked as (
      select row_number() over (order by sc.pts desc, sc.n desc, sc.name) as r, sc.* from scores sc
    )
    select rk.r, rk.name, rk.pts, rk.n, rk.un, rk.id = auth.uid()
    from ranked rk
    where rk.r <= 20 or rk.id = auth.uid()
    order by rk.r;
end;
$$;

revoke all on function create_squad(text), join_squad(text), squad_leaderboard(uuid), global_leaderboard(), is_squad_member(uuid) from public, anon;
grant execute on function create_squad(text), join_squad(text), squad_leaderboard(uuid), global_leaderboard(), is_squad_member(uuid) to authenticated;
