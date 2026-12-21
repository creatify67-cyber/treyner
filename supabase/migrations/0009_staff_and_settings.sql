-- The app's settings, a sign-in code for staff, disabled accounts, and what admins may know about people.

create table public.app_settings (
  id text primary key default 'app' check (id = 'app'),
  default_rest_seconds smallint not null default 30 check (default_rest_seconds between 0 and 300),
  -- Only what differs from the defaults in src/lib/settings.
  flags jsonb not null default '{}' check (jsonb_typeof(flags) = 'object' and char_length(flags::text) <= 2000),
  texts jsonb not null default '{}' check (jsonb_typeof(texts) = 'object' and char_length(texts::text) <= 50000),
  -- Changed only through set_staff_code_required().
  staff_code_required boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.app_settings default values;

create trigger touch_updated_at before update on public.app_settings
  for each row execute function private.touch_updated_at();
create trigger audit after insert or update or delete on public.app_settings
  for each row execute function private.write_audit();

alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant select (id, default_rest_seconds, flags, texts, updated_at) on public.app_settings to anon;
grant select on public.app_settings to authenticated;
grant update (default_rest_seconds, flags, texts) on public.app_settings to authenticated;
grant all on public.app_settings to service_role;

create policy "everyone reads the settings" on public.app_settings
  for select to anon, authenticated using (true);
create policy "admins change the settings" on public.app_settings
  for update to authenticated
  using ((select private.has_role('{admin}')))
  with check ((select private.has_role('{admin}')));

-- The sign-in code --------------------------------------------------------------

-- What a member of staff still has to do: 'ok' nothing, 'needed' give a code, 'setup' add an authenticator.
create function private.code_state() returns text
language sql stable security definer set search_path = ''
as $$
  select case
    when (select auth.jwt()) ->> 'aal' = 'aal2' then 'ok'
    when exists (
      select 1 from auth.mfa_factors f where f.user_id = (select auth.uid()) and f.status = 'verified'
    ) then 'needed'
    when (select staff_code_required from public.app_settings) then 'setup'
    else 'ok'
  end
$$;
revoke all on function private.code_state() from public;

-- As before, and staff who still owe a code count as ordinary users.
create or replace function private.has_role(allowed public.app_role[]) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles r
    join public.account_flags f on f.user_id = r.user_id
    where r.user_id = (select auth.uid())
      and not f.disabled
      and case when r.role = 'user' or private.code_state() = 'ok' then r.role else 'user' end = any (allowed)
  )
$$;

-- For functions that run with database rights and so have to ask for themselves.
create function private.require_role(allowed public.app_role[]) returns void
language plpgsql stable set search_path = ''
as $$
begin
  if not private.has_role(allowed) then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
end
$$;
revoke all on function private.require_role(public.app_role[]) from public;

-- Who the signed-in person is to the app.
create function public.my_access() returns table (role public.app_role, disabled boolean, code text)
language sql stable security definer set search_path = ''
as $$
  select r.role, f.disabled, case when r.role = 'user' then 'ok' else private.code_state() end
  from public.user_roles r
  join public.account_flags f on f.user_id = r.user_id
  where r.user_id = (select auth.uid())
$$;
revoke all on function public.my_access() from public, anon;
grant execute on function public.my_access() to authenticated;

-- Asks a code of all staff, or stops. Only somebody who has just given one can start it,
-- so whoever does can also get back in.
create function public.set_staff_code_required(required boolean) returns timestamptz
language plpgsql security definer set search_path = ''
as $$
declare
  version timestamptz;
begin
  perform private.require_role('{admin}');
  if required and (select auth.jwt()) ->> 'aal' is distinct from 'aal2' then
    raise exception 'code_first' using errcode = 'check_violation';
  end if;
  -- Supabase refuses updates without a condition when they come through its API.
  update public.app_settings set staff_code_required = required where id = 'app' returning updated_at into version;
  return version;
end
$$;
revoke all on function public.set_staff_code_required(boolean) from public, anon;
grant execute on function public.set_staff_code_required(boolean) to authenticated;

-- Roles and disabled accounts -----------------------------------------------------

-- Nobody changes their own role or flags, so whoever makes a change stays an admin.
create function private.guard_account_change() returns trigger
language plpgsql set search_path = ''
as $$
begin
  -- Our own scripts have no signed-in person.
  if (select auth.uid()) is null then
    return new;
  end if;
  if new.user_id = (select auth.uid()) then
    raise exception 'own_account' using errcode = 'check_violation';
  end if;
  -- One at a time, and asked again: two admins demoting each other must not both succeed.
  perform pg_advisory_xact_lock(hashtext('treyner: account change'));
  perform private.require_role('{admin}');
  return new;
end
$$;
revoke all on function private.guard_account_change() from public;
grant execute on function private.require_role(public.app_role[]) to authenticated;
create trigger guard_account_change before update on public.user_roles
  for each row execute function private.guard_account_change();
create trigger guard_account_change before update on public.account_flags
  for each row execute function private.guard_account_change();

create function private.is_active() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.account_flags where user_id = (select auth.uid()) and not disabled)
$$;
revoke all on function private.is_active() from public;
grant execute on function private.is_active() to authenticated;

-- Restrictive: they come on top of the rules that let people reach their own rows.
create policy "not for disabled accounts" on public.workout_logs as restrictive
  for all to authenticated using ((select private.is_active())) with check ((select private.is_active()));
create policy "not for disabled accounts" on public.exercise_logs as restrictive
  for all to authenticated using ((select private.is_active())) with check ((select private.is_active()));
create policy "not for disabled accounts" on public.body_metrics as restrictive
  for all to authenticated using ((select private.is_active())) with check ((select private.is_active()));
create policy "not for disabled accounts" on public.user_plans as restrictive
  for all to authenticated using ((select private.is_active())) with check ((select private.is_active()));

-- As before, and nothing for a disabled account.
create or replace function public.trained_exercises(since date)
returns table (log_id uuid, local_date date, primary_muscles text[], secondary_muscles text[])
language sql stable security definer set search_path = ''
as $$
  select l.id, l.local_date, e.primary_muscles, e.secondary_muscles
  from public.workout_logs l
  join public.exercise_logs x on x.workout_log_id = l.id and not x.skipped
  join public.exercises e on e.id = x.exercise_id
  where l.user_id = (select auth.uid()) and l.local_date >= since and (select private.is_active())
$$;

-- What admins may know about people -------------------------------------------------
--
-- Weight and measurements are private. Calories are worked out from weight, so they would give it
-- away; that is why staff have no access to workout_logs itself, only to these functions.

create function private.people()
returns table (
  id uuid, email text, display_name text, role public.app_role, disabled boolean,
  joined timestamptz, last_sign_in timestamptz, workouts bigint, last_workout date
)
language sql stable security definer set search_path = ''
as $$
  select u.id, u.email::text, p.display_name, r.role, f.disabled, u.created_at, u.last_sign_in_at,
    coalesce(l.workouts, 0), l.last_workout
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

-- Newest first, fifty a page. `total` is the number of people that match.
create function public.admin_users(search text, only_role public.app_role, only_disabled boolean, page integer)
returns table (
  id uuid, email text, display_name text, role public.app_role, disabled boolean,
  joined timestamptz, last_sign_in timestamptz, workouts bigint, last_workout date, total bigint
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
    where (wanted = '' or position(wanted in lower(p.email)) > 0 or position(wanted in lower(p.display_name)) > 0)
      and (only_role is null or p.role = only_role)
      and (only_disabled is null or p.disabled = only_disabled)
    order by p.joined desc, p.id
    limit 50 offset (greatest(page, 1) - 1) * 50;
end
$$;

create function public.admin_user(target uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_role('{admin}');
  return (
    select jsonb_build_object(
      'id', p.id, 'email', p.email, 'displayName', p.display_name, 'role', p.role, 'disabled', p.disabled,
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

-- Everybody, for a spreadsheet. Personal data leaves the app here, so it is written down.
create function public.export_users() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  everybody jsonb;
begin
  perform private.require_role('{admin}');
  select coalesce(jsonb_agg(to_jsonb(p) order by p.joined, p.id), '[]') into everybody from private.people() p;
  insert into public.audit_log (actor, table_name, row_id, action, after)
  values (auth.uid(), 'users', 'all', 'export', jsonb_build_object('count', jsonb_array_length(everybody)));
  return everybody;
end
$$;

-- Newest first, fifty a page.
create function public.admin_audit(only_table text, only_action text, who text, page integer)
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
    select a.id, a.created_at, a.actor, u.email::text, a.table_name, a.row_id, a.action, a.before, a.after, count(*) over ()
    from public.audit_log a
    left join auth.users u on u.id = a.actor
    where (only_table is null or a.table_name = only_table)
      and (only_action is null or a.action = only_action)
      and (wanted = '' or position(wanted in lower(u.email)) > 0)
    order by a.id desc
    limit 50 offset (greatest(page, 1) - 1) * 50;
end
$$;

revoke all on function public.admin_users(text, public.app_role, boolean, integer) from public, anon;
revoke all on function public.admin_user(uuid) from public, anon;
revoke all on function public.export_users() from public, anon;
revoke all on function public.admin_audit(text, text, text, integer) from public, anon;
grant execute on function public.admin_users(text, public.app_role, boolean, integer) to authenticated;
grant execute on function public.admin_user(uuid) to authenticated;
grant execute on function public.export_users() to authenticated;
grant execute on function public.admin_audit(text, text, text, integer) to authenticated;
