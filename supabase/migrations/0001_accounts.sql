-- Accounts. Role and paid status live outside `profiles` so nobody can edit their own.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create type public.app_role as enum ('user', 'editor', 'admin');
create type public.app_language as enum ('uz', 'ru', 'en');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  language public.app_language not null default 'uz',
  goal text,
  level text check (level in ('beginner', 'intermediate', 'advanced')),
  days_per_week smallint check (days_per_week between 1 and 7),
  focus_areas text[] not null default '{}',
  equipment text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null default 'user'
);

create table public.account_flags (
  user_id uuid primary key references auth.users (id) on delete cascade,
  is_premium boolean not null default false,
  disabled boolean not null default false
);

-- The one place that decides what someone may do. Disabled accounts have no role.
create function private.has_role(allowed public.app_role[]) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles r
    join public.account_flags f on f.user_id = r.user_id
    where r.user_id = (select auth.uid())
      and r.role = any (allowed)
      and not f.disabled
  )
$$;
revoke all on function private.has_role(public.app_role[]) from public;
grant execute on function private.has_role(public.app_role[]) to authenticated, service_role;

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end
$$;

create trigger touch_updated_at before update on public.profiles
  for each row execute function private.touch_updated_at();

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.user_roles (user_id) values (new.id);
  insert into public.account_flags (user_id) values (new.id);
  return new;
end
$$;
revoke all on function private.handle_new_user() from public;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.account_flags enable row level security;

-- Supabase may grant everything by default, so start from nothing.
revoke all on public.profiles, public.user_roles, public.account_flags from anon, authenticated;
grant select on public.profiles, public.user_roles, public.account_flags to authenticated;
grant update (display_name, language, goal, level, days_per_week, focus_areas, equipment)
  on public.profiles to authenticated;
grant update (role) on public.user_roles to authenticated;
grant update (is_premium, disabled) on public.account_flags to authenticated;
grant all on public.profiles, public.user_roles, public.account_flags to service_role;

create policy "read own profile, admins read all" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.has_role('{admin}')));
create policy "edit own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) and (select private.has_role('{user,editor,admin}')))
  with check (id = (select auth.uid()));

create policy "read own role, admins read all" on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.has_role('{admin}')));
create policy "admins change roles" on public.user_roles
  for update to authenticated
  using ((select private.has_role('{admin}')))
  with check ((select private.has_role('{admin}')));

create policy "read own flags, admins read all" on public.account_flags
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.has_role('{admin}')));
create policy "admins change flags" on public.account_flags
  for update to authenticated
  using ((select private.has_role('{admin}')))
  with check ((select private.has_role('{admin}')));
