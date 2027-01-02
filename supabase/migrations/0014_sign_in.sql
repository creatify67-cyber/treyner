-- Signing in without an email, agreeing after the first sign-in, and "Sign in with Treyner" for other apps.

-- Who is asking ------------------------------------------------------------------

-- Another app's token carries the same person and the same database role as the person's own. Only
-- `client_id` tells them apart: Supabase puts it in every token it makes for an app, and in no other.
create function private.is_person() returns boolean
language sql stable set search_path = ''
as $$ select nullif((select auth.jwt()) ->> 'client_id', '') is null $$;
revoke all on function private.is_person() from public;
grant execute on function private.is_person() to authenticated;

-- The text people have to agree to now. The same date is in src/lib/privacy/policy.ts; a test compares them.
create function private.privacy_version() returns text
language sql immutable set search_path = ''
as $$ select '2027-01-02' $$;
revoke all on function private.privacy_version() from public;

create function private.has_agreed(who uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.consents where user_id = who and version = private.privacy_version())
$$;
revoke all on function private.has_agreed(uuid) from public;

-- As before, and only for the person themselves, once they agreed.
create or replace function private.has_role(allowed public.app_role[]) returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_person() and private.has_agreed((select auth.uid())) and exists (
    select 1
    from public.user_roles r
    join public.account_flags f on f.user_id = r.user_id
    where r.user_id = (select auth.uid())
      and not f.disabled
      and case when r.role = 'user' or private.code_state() = 'ok' then r.role else 'user' end = any (allowed)
  )
$$;

create or replace function private.is_active() returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.is_person() and private.has_agreed((select auth.uid()))
    and exists (select 1 from public.account_flags where user_id = (select auth.uid()) and not disabled)
$$;

-- One more column, which a function can only get by being made again.
drop function public.my_access();
create function public.my_access() returns table (role public.app_role, disabled boolean, code text, agreed boolean)
language sql stable security definer set search_path = ''
as $$
  select r.role, f.disabled, case when r.role = 'user' then 'ok' else private.code_state() end, private.has_agreed(r.user_id)
  from public.user_roles r
  join public.account_flags f on f.user_id = r.user_id
  where r.user_id = (select auth.uid()) and private.is_person()
$$;
revoke all on function public.my_access() from public, anon;
grant execute on function public.my_access() to authenticated;

-- Agreeing -----------------------------------------------------------------------

-- Writes down that the person asking agreed. Only to the text in force: a page left open since before a change cannot.
create function public.agree(to_version text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not private.is_person() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  if to_version is distinct from private.privacy_version() then
    raise exception 'old_version' using errcode = 'check_violation';
  end if;
  insert into public.consents (user_id, version) values ((select auth.uid()), to_version) on conflict do nothing;
end
$$;
revoke all on function public.agree(text) from public, anon;
grant execute on function public.agree(text) to authenticated;

-- Removes accounts that were opened and never agreed to anything. Only ones made after this file ran:
-- older accounts can lack a consent because nobody asked them.
do $$
begin
  execute format($make$
    create function private.remove_never_agreed() returns integer
    language plpgsql security definer set search_path = ''
    as $body$
    declare
      removed integer;
    begin
      delete from auth.users u
      where u.created_at > %L::timestamptz and u.created_at < now() - interval '7 days'
        and not exists (select 1 from public.consents c where c.user_id = u.id)
        and exists (select 1 from public.user_roles r where r.user_id = u.id and r.role = 'user');
      get diagnostics removed = row_count;
      return removed;
    end
    $body$
  $make$, now());
end
$$;
revoke all on function private.remove_never_agreed() from public;

-- Every night. The test database has no scheduler.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('remove accounts that never agreed', '17 21 * * *', 'select private.remove_never_agreed()');
  end if;
end
$$;

-- Other apps see nothing ------------------------------------------------------------
--
-- Restrictive, so these come on top of every rule that lets somebody in, staff included.
-- A new table needs the same rule; tests/db/apps.test.ts fails without it.
do $$
declare
  name text;
begin
  for name in select c.oid::regclass::text from pg_class c where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace loop
    execute format(
      'create policy "not for other apps" on %s as restrictive for all to authenticated
       using ((select private.is_person())) with check ((select private.is_person()))', name);
  end loop;
end
$$;
create policy "not for other apps" on storage.objects as restrictive
  for all to authenticated using ((select private.is_person())) with check ((select private.is_person()));

-- These run with database rights, so the rules above do not reach them.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null or not private.is_person() then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  -- Otherwise the last admin could leave the app without one.
  if exists (select 1 from public.user_roles where user_id = me and role <> 'user') then
    raise exception 'staff_account' using errcode = 'check_violation';
  end if;
  delete from auth.users where id = me;
end
$$;

create or replace function public.create_training_link() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  -- Two random UUIDs: 244 random bits, far too many to guess.
  code text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if me is null or not private.is_active() then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.training_links (user_id, code_hash) values (me, sha256(convert_to(code, 'UTF8')))
  on conflict (user_id) do update set code_hash = excluded.code_hash, created_at = now();
  return code;
end
$$;

-- What an app may see, if the person says so -------------------------------------------

-- Signing in to an app and sharing workouts with it are two choices. No row means "not shared".
create table public.app_sharing (
  user_id uuid not null references auth.users (id) on delete cascade,
  app uuid not null references auth.oauth_clients (id) on delete cascade,
  training boolean not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, app)
);
create index app_sharing_by_app on public.app_sharing (app);
alter table public.app_sharing enable row level security;
revoke all on public.app_sharing from anon, authenticated;
grant select, delete on public.app_sharing to authenticated;
grant insert (user_id, app, training), update (user_id, app, training) on public.app_sharing to authenticated;
grant all on public.app_sharing to service_role;
create policy "see own sharing" on public.app_sharing
  for select to authenticated using (user_id = (select auth.uid()));
create policy "choose own sharing" on public.app_sharing
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change own sharing" on public.app_sharing
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "forget own sharing" on public.app_sharing
  for delete to authenticated using (user_id = (select auth.uid()));
create policy "not for disabled accounts" on public.app_sharing as restrictive
  for all to authenticated using ((select private.is_active())) with check ((select private.is_active()));
create policy "not for other apps" on public.app_sharing as restrictive
  for all to authenticated using ((select private.is_person())) with check ((select private.is_person()));
create trigger touch_updated_at before update on public.app_sharing
  for each row execute function private.touch_updated_at();

-- Days, minutes, muscles and the weekly goal since a day, at most 90 days back. Nothing else may ever be added here
-- without asking people again. For both ways of sharing.
create function private.training_of(person uuid, since date) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'daysPerWeek', (select p.days_per_week from public.profiles p where p.id = person),
    'workouts', coalesce((
      select jsonb_agg(jsonb_build_object('day', l.local_date, 'minutes', round(l.duration_seconds / 60.0)) order by l.local_date)
      from public.workout_logs l
      where l.user_id = person and l.local_date >= greatest(since, current_date - 90)
    ), '[]'),
    'exercises', coalesce((
      select jsonb_agg(jsonb_build_object('day', l.local_date, 'main', e.primary_muscles, 'helpers', e.secondary_muscles) order by l.local_date)
      from public.workout_logs l
      join public.exercise_logs x on x.workout_log_id = l.id and not x.skipped
      join public.exercises e on e.id = x.exercise_id
      where l.user_id = person and l.local_date >= greatest(since, current_date - 90)
    ), '[]')
  )
$$;
revoke all on function private.training_of(uuid, date) from public;

-- As before. Stays until the new way is proven.
create or replace function public.shared_training(code text, since date) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select private.training_of(k.user_id, since)
  from public.training_links k
  join public.account_flags f on f.user_id = k.user_id and not f.disabled
  where k.code_hash = sha256(convert_to(code, 'UTF8'))
$$;

-- The one thing another app's token opens. Null once the person disconnected the app or the account is disabled:
-- a token lives for an hour, so its session is looked up every time. {"sharing": false} when they said no.
create function public.my_training(since date) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case
    when s.training and private.has_agreed(session.user_id)
      then jsonb_build_object('sharing', true) || private.training_of(session.user_id, since)
    else jsonb_build_object('sharing', false)
  end
  from auth.sessions session
  join public.account_flags f on f.user_id = session.user_id and not f.disabled
  left join public.app_sharing s on s.user_id = session.user_id and s.app = session.oauth_client_id
  where session.id = ((select auth.jwt()) ->> 'session_id')::uuid
    and session.user_id = (select auth.uid())
    and session.oauth_client_id = (nullif((select auth.jwt()) ->> 'client_id', ''))::uuid
$$;
revoke all on function public.my_training(date) from public, anon;
grant execute on function public.my_training(date) to authenticated;

-- The email of somebody who came with Telegram and added Google later -----------------------
--
-- Supabase means to copy it to the account and does not (Auth 2.200: UpdateUserEmailFromIdentities stops at
-- the Telegram identity, whose email is as empty as the account's). Without one, staff cannot add an
-- authenticator. Only an email the service itself verified, and never one that another account has.
create function public.take_verified_email() returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  found_email text;
begin
  if me is null or not private.is_person() then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select lower(i.identity_data ->> 'email') into found_email
  from auth.identities i
  where i.user_id = me and i.provider <> 'email' and i.identity_data ->> 'email_verified' = 'true'
    and coalesce(i.identity_data ->> 'email', '') <> ''
  order by i.created_at limit 1;
  if found_email is null or exists (select 1 from auth.users where lower(email) = found_email) then
    return false;
  end if;
  update auth.users set email = found_email, email_confirmed_at = coalesce(email_confirmed_at, now())
  where id = me and coalesce(email, '') = '';
  return found;
end
$$;
revoke all on function public.take_verified_email() from public, anon;
grant execute on function public.take_verified_email() to authenticated;

-- People without an email, for admins --------------------------------------------------

-- The name Telegram or Google gave.
create function private.given_name(meta jsonb) returns text
language sql immutable set search_path = ''
as $$ select nullif(btrim(left(coalesce(meta ->> 'full_name', meta ->> 'name', ''), 80)), '') $$;
revoke all on function private.given_name(jsonb) from public;

drop function public.admin_users(text, public.app_role, boolean, integer);
drop function private.people();

create function private.people()
returns table (
  id uuid, email text, display_name text, role public.app_role, disabled boolean,
  joined timestamptz, last_sign_in timestamptz, workouts bigint, last_workout date, ways text[]
)
language sql stable security definer set search_path = ''
as $$
  select u.id, nullif(u.email::text, ''), coalesce(p.display_name, private.given_name(u.raw_user_meta_data)), r.role, f.disabled,
    u.created_at, u.last_sign_in_at, coalesce(l.workouts, 0), l.last_workout,
    array(select distinct i.provider from auth.identities i where i.user_id = u.id order by 1)
  from auth.users u
  join public.profiles p on p.id = u.id
  join public.user_roles r on r.user_id = u.id
  join public.account_flags f on f.user_id = u.id
  left join (
    select user_id, count(*) as workouts, max(local_date) as last_workout
    from public.workout_logs group by user_id
  ) l on l.user_id = u.id
$$;
revoke all on function private.people() from public;

create function public.admin_users(search text, only_role public.app_role, only_disabled boolean, page integer)
returns table (
  id uuid, email text, display_name text, role public.app_role, disabled boolean,
  joined timestamptz, last_sign_in timestamptz, workouts bigint, last_workout date, ways text[], total bigint
)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  wanted text := lower(btrim(coalesce(search, '')));
begin
  perform private.require_role('{admin}');
  return query
    select p.*, count(*) over ()
    from private.people() p
    where (wanted = '' or position(wanted in lower(p.email)) > 0 or position(wanted in lower(p.display_name)) > 0 or p.id::text = wanted)
      and (only_role is null or p.role = only_role)
      and (only_disabled is null or p.disabled = only_disabled)
    order by p.joined desc, p.id
    limit 50 offset (greatest(page, 1) - 1) * 50;
end
$$;
revoke all on function public.admin_users(text, public.app_role, boolean, integer) from public, anon;
grant execute on function public.admin_users(text, public.app_role, boolean, integer) to authenticated;

-- As before, plus the ways the person signs in.
create or replace function public.admin_user(target uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_role('{admin}');
  return (
    select jsonb_build_object(
      'id', p.id, 'email', p.email, 'displayName', p.display_name, 'role', p.role, 'disabled', p.disabled, 'ways', p.ways,
      'joined', p.joined, 'lastSignIn', p.last_sign_in, 'workouts', p.workouts,
      'language', profile.language, 'goal', profile.goal, 'level', profile.level,
      'daysPerWeek', profile.days_per_week, 'focusAreas', profile.focus_areas, 'equipment', profile.equipment,
      'history', coalesce((
        select jsonb_agg(jsonb_build_object('title', l.title, 'localDate', l.local_date, 'durationSeconds', l.duration_seconds))
        from (
          select title, local_date, duration_seconds from public.workout_logs
          where user_id = target order by started_at desc limit 100
        ) l
      ), '[]')
    )
    from private.people() p
    join public.profiles profile on profile.id = p.id
    where p.id = target
  );
end
$$;

-- As before, with the name of somebody who has no email.
create or replace function public.admin_audit(only_table text, only_action text, who text, page integer)
returns table (
  id bigint, created_at timestamptz, actor uuid, actor_email text, table_name text, row_id text,
  action text, before jsonb, after jsonb, total bigint
)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  wanted text := lower(btrim(coalesce(who, '')));
begin
  perform private.require_role('{admin}');
  return query
    select a.id, a.created_at, a.actor, coalesce(nullif(u.email::text, ''), private.given_name(u.raw_user_meta_data), u.id::text),
      a.table_name, a.row_id, a.action, a.before, a.after, count(*) over ()
    from public.audit_log a
    left join auth.users u on u.id = a.actor
    where (only_table is null or a.table_name = only_table)
      and (only_action is null or a.action = only_action)
      and (wanted = '' or position(wanted in lower(u.email)) > 0 or position(wanted in lower(private.given_name(u.raw_user_meta_data))) > 0)
    order by a.id desc
    limit 50 offset (greatest(page, 1) - 1) * 50;
end
$$;
