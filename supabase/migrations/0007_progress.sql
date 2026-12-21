-- Weight and body measurements, and which muscles a person trained lately.

create table public.body_metrics (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The phone's own calendar day. One row a day; a row with no values is a cleared day.
  date date not null check (date >= date '2000-01-01'),
  weight_kg numeric(5, 2) check (weight_kg between 20 and 400),
  waist_cm numeric(4, 1) check (waist_cm between 10 and 300),
  chest_cm numeric(4, 1) check (chest_cm between 10 and 300),
  hips_cm numeric(4, 1) check (hips_cm between 10 and 300),
  arm_cm numeric(4, 1) check (arm_cm between 10 and 300),
  thigh_cm numeric(4, 1) check (thigh_cm between 10 and 300),
  -- When the person made the edit, which can be long before it arrives.
  edited_at timestamptz not null,
  primary key (user_id, date)
);

alter table public.body_metrics enable row level security;
revoke all on public.body_metrics from anon, authenticated;
grant select, insert, update on public.body_metrics to authenticated;
grant all on public.body_metrics to service_role;

-- Private to the owner: unlike profiles, staff get no policy here.
create policy "read own body metrics" on public.body_metrics
  for select to authenticated using (user_id = (select auth.uid()));
create policy "add own body metrics" on public.body_metrics
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "edit own body metrics" on public.body_metrics
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Saves one day for the signed-in person. An edit older than the stored one changes nothing.
create function public.save_body_metric(metric jsonb) returns void
language plpgsql set search_path = ''
as $$
begin
  -- Postgres would also take words such as 'today'.
  if coalesce(metric ->> 'date', '') !~ '^\d{4}-\d{2}-\d{2}$'
    -- Somewhere on Earth it can already be tomorrow, but no later.
    or (metric ->> 'date')::date > (now() at time zone 'utc')::date + 1
  then
    raise exception 'bad_date' using errcode = 'check_violation';
  end if;

  insert into public.body_metrics as stored
    (user_id, date, weight_kg, waist_cm, chest_cm, hips_cm, arm_cm, thigh_cm, edited_at)
  values (
    auth.uid(),
    (metric ->> 'date')::date,
    (metric ->> 'weightKg')::numeric,
    (metric ->> 'waistCm')::numeric,
    (metric ->> 'chestCm')::numeric,
    (metric ->> 'hipsCm')::numeric,
    (metric ->> 'armCm')::numeric,
    (metric ->> 'thighCm')::numeric,
    -- A phone clock that runs ahead must not lock later edits out. No time at all stays null and is refused.
    case when (metric ->> 'editedAt')::timestamptz > clock_timestamp() then clock_timestamp()
      else (metric ->> 'editedAt')::timestamptz end
  )
  on conflict (user_id, date) do update set
    weight_kg = excluded.weight_kg,
    waist_cm = excluded.waist_cm,
    chest_cm = excluded.chest_cm,
    hips_cm = excluded.hips_cm,
    arm_cm = excluded.arm_cm,
    thigh_cm = excluded.thigh_cm,
    edited_at = excluded.edited_at
  where stored.edited_at <= excluded.edited_at;
end
$$;
revoke all on function public.save_body_metric(jsonb) from public, anon;
grant execute on function public.save_body_metric(jsonb) to authenticated;

-- The caller's own finished exercises since a day, with their muscles. Runs with database rights
-- because an exercise that went back to draft is hidden from people who already did it.
create function public.trained_exercises(since date)
returns table (log_id uuid, local_date date, primary_muscles text[], secondary_muscles text[])
language sql stable security definer set search_path = ''
as $$
  select l.id, l.local_date, e.primary_muscles, e.secondary_muscles
  from public.workout_logs l
  join public.exercise_logs x on x.workout_log_id = l.id and not x.skipped
  join public.exercises e on e.id = x.exercise_id
  where l.user_id = (select auth.uid()) and l.local_date >= since
$$;
revoke all on function public.trained_exercises(date) from public, anon;
grant execute on function public.trained_exercises(date) to authenticated;
