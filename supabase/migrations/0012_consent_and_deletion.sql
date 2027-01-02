-- Agreeing to the privacy policy, and leaving with everything that belongs to one.

-- Kept to be able to show when somebody agreed, and to which text.
create table public.consents (
  user_id uuid not null references auth.users (id) on delete cascade,
  version text not null check (version ~ '^\d{4}-\d{2}-\d{2}$'),
  given_at timestamptz not null default now(),
  primary key (user_id, version)
);
alter table public.consents enable row level security;
revoke all on public.consents from anon, authenticated;
grant select on public.consents to authenticated;
grant all on public.consents to service_role;
create policy "read own consents" on public.consents
  for select to authenticated using (user_id = (select auth.uid()));

-- As before, plus the consent given on the sign-up form. Anything odd there is no consent, never a failed sign-up.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  agreed text := new.raw_user_meta_data ->> 'privacy_version';
begin
  insert into public.profiles (id) values (new.id);
  insert into public.user_roles (user_id) values (new.id);
  insert into public.account_flags (user_id) values (new.id);
  if agreed ~ '^\d{4}-\d{2}-\d{2}$' then
    insert into public.consents (user_id, version) values (new.id, agreed);
  end if;
  return new;
end
$$;

-- Removes the person asking, and with them every row that names them. Cannot be undone.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  -- Otherwise the last admin could leave the app without one.
  if exists (select 1 from public.user_roles where user_id = me and role <> 'user') then
    raise exception 'staff_account' using errcode = 'check_violation';
  end if;
  delete from auth.users where id = me;
end
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
