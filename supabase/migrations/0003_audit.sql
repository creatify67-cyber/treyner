-- Who changed what, and when. Written only by triggers; readable only by admins.

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid,
  table_name text not null,
  row_id text not null,
  action text not null,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default clock_timestamp()
);
create index audit_log_row on public.audit_log (table_name, row_id);

create function private.write_audit() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  was jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  now_is jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  entry jsonb := coalesce(now_is, was);
begin
  -- Sign-ups and bulk imports have no signed-in actor and would only add noise.
  if tg_op = 'INSERT' and auth.uid() is null then
    return null;
  end if;

  insert into public.audit_log (actor, table_name, row_id, action, before, after)
  values (
    auth.uid(),
    tg_table_name,
    coalesce(
      entry ->> 'id',
      entry ->> 'user_id',
      (entry ->> 'exercise_id') || ':' || (entry ->> 'language')
    ),
    lower(tg_op),
    was,
    now_is
  );
  return null;
end
$$;
revoke all on function private.write_audit() from public;

create trigger audit after insert or update or delete on public.user_roles
  for each row execute function private.write_audit();
create trigger audit after insert or update or delete on public.account_flags
  for each row execute function private.write_audit();
create trigger audit after insert or update or delete on public.exercises
  for each row execute function private.write_audit();
create trigger audit after insert or update or delete on public.exercise_translations
  for each row execute function private.write_audit();

alter table public.audit_log enable row level security;
revoke all on public.audit_log from anon, authenticated, service_role;
grant select on public.audit_log to authenticated, service_role;

create policy "admins read the audit log" on public.audit_log
  for select to authenticated using ((select private.has_role('{admin}')));
