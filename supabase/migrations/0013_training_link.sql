-- A person may let their own Three Stops site read which muscles they trained. Read-only, one link each, off at any time.

create table public.training_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Only a fingerprint: the code itself is shown once and kept nowhere here.
  code_hash bytea not null unique,
  created_at timestamptz not null default now()
);
alter table public.training_links enable row level security;
revoke all on public.training_links from anon, authenticated;
grant select (user_id, created_at), delete on public.training_links to authenticated;
grant all on public.training_links to service_role;
create policy "see own training link" on public.training_links
  for select to authenticated using (user_id = (select auth.uid()));
create policy "switch off own training link" on public.training_links
  for delete to authenticated using (user_id = (select auth.uid()));

-- Makes a new code for the person asking. An older code stops working.
create function public.create_training_link() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  -- Two random UUIDs: 244 random bits, far too many to guess.
  code text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.training_links (user_id, code_hash) values (me, sha256(convert_to(code, 'UTF8')))
  on conflict (user_id) do update set code_hash = excluded.code_hash, created_at = now();
  return code;
end
$$;
revoke all on function public.create_training_link() from public, anon;
grant execute on function public.create_training_link() to authenticated;

-- What a code opens: days, minutes and muscles since a day, at most 90 days back. No name, email or body data.
-- Null for a wrong code, a switched-off link or a disabled account.
create function public.shared_training(code text, since date) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'daysPerWeek', p.days_per_week,
    'workouts', coalesce((
      select jsonb_agg(jsonb_build_object('day', l.local_date, 'minutes', round(l.duration_seconds / 60.0)) order by l.local_date)
      from public.workout_logs l
      where l.user_id = k.user_id and l.local_date >= greatest(since, current_date - 90)
    ), '[]'),
    'exercises', coalesce((
      select jsonb_agg(jsonb_build_object('day', l.local_date, 'main', e.primary_muscles, 'helpers', e.secondary_muscles) order by l.local_date)
      from public.workout_logs l
      join public.exercise_logs x on x.workout_log_id = l.id and not x.skipped
      join public.exercises e on e.id = x.exercise_id
      where l.user_id = k.user_id and l.local_date >= greatest(since, current_date - 90)
    ), '[]')
  )
  from public.training_links k
  join public.profiles p on p.id = k.user_id
  join public.account_flags f on f.user_id = k.user_id and not f.disabled
  where k.code_hash = sha256(convert_to(code, 'UTF8'))
$$;
revoke all on function public.shared_training(text, date) from public;
grant execute on function public.shared_training(text, date) to anon, authenticated;
