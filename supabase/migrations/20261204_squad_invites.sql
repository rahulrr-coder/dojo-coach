-- Optional invite list per squad. Run once in the Supabase SQL editor, after 20261204_kalvium_mentors.sql. Safe to re-run.
-- A squad with no list is open to anyone with the code. A squad with a list needs the code AND a
-- Google-verified email on the list. Emails are readable only through mentor_get_invites, by the squad's owner.

create table if not exists squad_invites (
  squad_id uuid references squads on delete cascade,
  email text not null check (email = lower(email)),
  added_at timestamptz default now(),
  primary key (squad_id, email)
);
alter table squad_invites enable row level security; -- no policies: only the functions below touch it

-- Replaces the list. Empty array = no list. Returns how many emails were saved.
create or replace function mentor_set_invites(p_squad uuid, p_emails text[]) returns int
language plpgsql security definer set search_path = public as $$
declare
  cleaned text[];
begin
  if auth.uid() is null or not is_kalvium() then raise exception 'Only Kalvium accounts can use mentor tools'; end if;
  if not exists (select 1 from squads q where q.id = p_squad and q.owner = auth.uid()) then
    raise exception 'Not your squad';
  end if;
  select coalesce(array_agg(distinct t.e), '{}') into cleaned
  from (select lower(trim(x)) as e from unnest(coalesce(p_emails, '{}')) x) t
  where t.e ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' and char_length(t.e) <= 254;
  if cardinality(cleaned) > 200 then raise exception 'An invite list can hold at most 200 emails'; end if;
  delete from squad_invites where squad_id = p_squad;
  insert into squad_invites (squad_id, email) select p_squad, unnest(cleaned);
  return cardinality(cleaned);
end;
$$;

create or replace function mentor_get_invites(p_squad uuid) returns table(email text, joined boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not is_kalvium() then raise exception 'Only Kalvium accounts can use mentor tools'; end if;
  if not exists (select 1 from squads q where q.id = p_squad and q.owner = auth.uid()) then
    raise exception 'Not your squad';
  end if;
  return query
    select i.email,
           exists (select 1 from squad_members m join auth.users u on u.id = m.user_id
                   where m.squad_id = i.squad_id and lower(u.email) = i.email)
    from squad_invites i
    where i.squad_id = p_squad
    order by i.email;
end;
$$;

-- Same signature and behaviour as before, plus the invite check for squads that have a list.
create or replace function join_squad(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  sid uuid;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  select s.id into sid from squads s where s.code = upper(trim(p_code));
  if sid is null then raise exception 'Squad not found'; end if;
  if not exists (select 1 from squad_members m where m.squad_id = sid and m.user_id = uid) then
    if exists (select 1 from squad_invites i where i.squad_id = sid)
       and not (coalesce((auth.jwt() -> 'app_metadata' -> 'providers') ? 'google', false)
                and exists (select 1 from squad_invites i
                            where i.squad_id = sid and i.email = lower(auth.jwt() ->> 'email'))) then
      raise exception 'This squad is invite-only. Ask your mentor to add your email.';
    end if;
    if (select count(*) from squad_members m where m.squad_id = sid) >= 50 then
      raise exception 'Squad is full';
    end if;
  end if;
  insert into squad_members (squad_id, user_id) values (sid, uid) on conflict do nothing;
  return sid;
end;
$$;

revoke all on function mentor_set_invites(uuid, text[]), mentor_get_invites(uuid), join_squad(text) from public, anon;
grant execute on function mentor_set_invites(uuid, text[]), mentor_get_invites(uuid), join_squad(text) to authenticated;
