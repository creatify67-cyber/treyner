-- The dashboard: who opened the app on which day, and the numbers made from it.

create table public.active_days (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The phone's own calendar day.
  day date not null,
  primary key (user_id, day)
);
create index active_days_by_day on public.active_days (day);

alter table public.active_days enable row level security;
revoke all on public.active_days from anon, authenticated;
grant select, insert on public.active_days to authenticated;
grant all on public.active_days to service_role;

-- Private to the owner; staff see counts only.
create policy "read own days" on public.active_days
  for select to authenticated using (user_id = (select auth.uid()));
create policy "add own days" on public.active_days
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "not for disabled accounts" on public.active_days as restrictive
  for all to authenticated using ((select private.is_active())) with check ((select private.is_active()));

-- Notes that the signed-in person opened the app on this day.
create function public.note_visit(day text) returns void
language plpgsql set search_path = ''
as $$
begin
  -- Postgres would also take words such as 'today'.
  if coalesce(note_visit.day, '') !~ '^\d{4}-\d{2}-\d{2}$'
    or abs(note_visit.day::date - (now() at time zone 'utc')::date) > 1
  then
    raise exception 'bad_day' using errcode = 'check_violation';
  end if;
  insert into public.active_days (user_id, day) values (auth.uid(), note_visit.day::date) on conflict do nothing;
end
$$;
revoke all on function public.note_visit(text) from public, anon;
grant execute on function public.note_visit(text) to authenticated;

create index workout_logs_by_local_date on public.workout_logs (local_date);

-- The numbers for the last 7, 30 or 90 days. Sign-ups are counted by the day in Tashkent, visits and
-- workouts by the person's own day. Nothing here points at one person.
create function public.admin_dashboard(days integer) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Tashkent')::date;
  first_day date := today - (days - 1);
begin
  perform private.require_role('{editor,admin}');
  if days is null or days not in (7, 30, 90) then
    raise exception 'bad_period' using errcode = 'check_violation';
  end if;

  return (
    with
    calendar as (select first_day + n as day from generate_series(0, days - 1) as n),
    joined as (select id, (created_at at time zone 'Asia/Tashkent')::date as day from auth.users),
    -- Opened the app or finished a workout; a day counts once.
    active as (
      select user_id, a.day from public.active_days a
      union
      select user_id, local_date from public.workout_logs
    )
    select jsonb_build_object(
      'today', today,
      'people', (select count(*) from joined),
      'newUsers', (
        select jsonb_agg(coalesce(n.count, 0) order by c.day)
        from calendar c left join (select day, count(*) from joined group by day) n on n.day = c.day
      ),
      'active', (
        select jsonb_agg(coalesce(n.count, 0) order by c.day)
        from calendar c left join (select day, count(*) from active where day >= first_day group by day) n on n.day = c.day
      ),
      'workouts', (
        select jsonb_agg(coalesce(n.count, 0) order by c.day)
        from calendar c
        left join (select local_date, count(*) from public.workout_logs where local_date >= first_day group by local_date) n
          on n.local_date = c.day
      ),
      'top', (
        select coalesce(jsonb_agg(
          jsonb_build_object(
            'workoutId', top.workout_id, 'title', top.title, 'count', top.count, 'people', top.people,
            'titles', (
              select jsonb_object_agg(x.language, x.title) from public.workout_translations x
              where x.workout_id = top.workout_id
            )
          ) order by top.count desc, top.people desc, top.title
        ), '[]')
        from (
          select l.workout_id, (array_agg(l.title order by l.started_at desc))[1] as title,
            count(*) as count, count(distinct l.user_id) as people
          from public.workout_logs l
          where l.local_date between first_day and today
          -- A workout deleted since is known only by the name it was done under.
          group by l.workout_id, case when l.workout_id is null then l.title end
          order by count(*) desc, count(distinct l.user_id) desc, title
          limit 10
        ) top
      ),
      'retention', (
        select jsonb_agg(jsonb_build_object('days', span.days, 'joined', span.joined, 'kept', span.kept) order by span.days)
        from (
          select length.days, count(j.id) as joined,
            count(j.id) filter (
              where exists (select 1 from active a where a.user_id = j.id and a.day >= j.day + length.days)
            ) as kept
          from (values (7), (30)) as length (days)
          left join joined j on j.day <= today - length.days
          group by length.days
        ) span
      )
    )
  );
end
$$;
revoke all on function public.admin_dashboard(integer) from public, anon;
grant execute on function public.admin_dashboard(integer) to authenticated;
