-- Kalvium mentor dashboard. Run once in the Supabase SQL editor, after 20261204_squads.sql. Safe to re-run.
-- Mentors (Kalvium emails who own a squad) see display names and solve counts only:
-- never email, code, problem titles or problem ids.

create or replace function is_kalvium() returns boolean
language sql stable as $$
  -- Only Google-verified addresses count: with email confirmation off, a password sign-up could claim any address.
  select coalesce(
    (auth.jwt() -> 'app_metadata' -> 'providers') ? 'google'
    and (lower(auth.jwt() ->> 'email') like '%@kalvium.community'
         or lower(auth.jwt() ->> 'email') like '%@kalvium.com'),
    false);
$$;

-- Same signature and return as before; only Kalvium accounts may create squads.
create or replace function create_squad(p_name text) returns table(id uuid, code text)
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- no 0 O 1 I
  new_code text;
  new_id uuid;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if not is_kalvium() then raise exception 'Only Kalvium accounts can create squads'; end if;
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

create or replace function mentor_overview()
returns table(squad_id uuid, squad_name text, code text, members int, solves_total int, solves_7d int, unaided_share numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not is_kalvium() then raise exception 'Only Kalvium accounts can use mentor tools'; end if;
  return query
    select q.id, q.name, q.code,
           (select count(*) from squad_members m where m.squad_id = q.id)::int,
           coalesce(agg.total, 0)::int,
           coalesce(agg.week, 0)::int,
           case when coalesce(agg.total, 0) = 0 then 0 else agg.own::numeric / agg.total end
    from squads q
    left join lateral (
      select count(s.problem_id) as total,
             count(s.problem_id) filter (where s.solved_at >= now() - interval '7 days') as week,
             count(s.problem_id) filter (where coalesce(s.unaided, false) or coalesce(s.max_level, 0) = 0) as own
      from squad_members m
      join solved s on s.user_id = m.user_id
      where m.squad_id = q.id
    ) agg on true
    where q.owner = auth.uid()
    order by q.created_at;
end;
$$;

create or replace function mentor_squad_members(p_squad uuid)
returns table(user_id uuid, display_name text, points numeric, solved int, unaided int, solves_7d int, last_solved_at timestamptz, by_site jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not is_kalvium() then raise exception 'Only Kalvium accounts can use mentor tools'; end if;
  if not exists (select 1 from squads q where q.id = p_squad and q.owner = auth.uid()) then
    raise exception 'Not your squad';
  end if;
  return query
    select m.user_id,
           coalesce(p.display_name, 'Student'),
           coalesce(sum(solve_points(s.unaided, s.max_level)), 0)::numeric,
           count(s.problem_id)::int,
           (count(s.problem_id) filter (where coalesce(s.unaided, false) or coalesce(s.max_level, 0) = 0))::int,
           (count(s.problem_id) filter (where s.solved_at >= now() - interval '7 days'))::int,
           max(s.solved_at),
           jsonb_build_object(
             'dojo', count(s.problem_id) filter (where s.site = 'dojo'),
             'leetcode', count(s.problem_id) filter (where s.site = 'leetcode'),
             'hackerrank', count(s.problem_id) filter (where s.site = 'hackerrank'))
    from squad_members m
    left join profiles p on p.id = m.user_id
    left join solved s on s.user_id = m.user_id
    where m.squad_id = p_squad
    group by m.user_id, p.display_name
    order by 3 desc, 4 desc, 2;
end;
$$;

create or replace function mentor_remove_member(p_squad uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not is_kalvium() then raise exception 'Only Kalvium accounts can use mentor tools'; end if;
  if not exists (select 1 from squads q where q.id = p_squad and q.owner = auth.uid()) then
    raise exception 'Not your squad';
  end if;
  if p_user = auth.uid() then raise exception 'You cannot remove yourself'; end if;
  delete from squad_members where squad_id = p_squad and user_id = p_user;
end;
$$;

revoke all on function is_kalvium(), create_squad(text), mentor_overview(), mentor_squad_members(uuid), mentor_remove_member(uuid, uuid) from public, anon;
grant execute on function is_kalvium(), create_squad(text), mentor_overview(), mentor_squad_members(uuid), mentor_remove_member(uuid, uuid) to authenticated;
