-- Workouts built from published exercises, and the workouts people finish.

create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  level text not null check (level in ('beginner', 'intermediate', 'advanced')),
  goal text not null check (goal in ('build-muscle', 'lose-weight', 'stay-fit', 'mobility')),
  body_area text not null check (body_area in ('full-body', 'upper', 'lower', 'core')),
  status public.content_status not null default 'draft',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workout_translations (
  workout_id uuid not null references public.workouts (id) on delete cascade,
  language public.app_language not null,
  title text not null check (btrim(title) <> '' and char_length(title) <= 120),
  description text check (char_length(description) <= 1000),
  review_status public.review_status not null default 'draft',
  reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (workout_id, language)
);

create table public.workout_items (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts (id) on delete cascade,
  position smallint not null check (position between 0 and 39),
  exercise_id uuid not null references public.exercises (id),
  reps smallint check (reps between 1 and 100),
  seconds smallint check (seconds between 5 and 600),
  rest_seconds smallint not null default 30 check (rest_seconds between 0 and 300),
  check ((reps is null) <> (seconds is null)),
  unique (workout_id, position) deferrable initially deferred
);
create index workout_items_exercise on public.workout_items (exercise_id);

-- Edits move `updated_at`; publishing alone does not.
create trigger touch_updated_at before update on public.workouts
  for each row execute function private.touch_exercise();
create trigger touch_updated_at before update on public.workout_translations
  for each row execute function private.touch_updated_at();

-- Publishing rule -------------------------------------------------------------

create function private.workout_is_complete(workout uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.workout_items where workout_id = workout)
    and not exists (
      select 1 from public.workout_items i
      join public.exercises e on e.id = i.exercise_id
      where i.workout_id = workout and (e.status <> 'published' or e.deleted_at is not null)
    )
    and (
      select count(*) from public.workout_translations
      where workout_id = workout and review_status = 'reviewed'
    ) = 3
$$;
revoke all on function private.workout_is_complete(uuid) from public;

create function private.check_workout_publishable() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'published' and not private.workout_is_complete(new.id) then
    raise exception 'workout_incomplete' using errcode = 'check_violation';
  end if;
  return new;
end
$$;
create trigger check_publishable before insert or update on public.workouts
  for each row execute function private.check_workout_publishable();

-- Takes a workout offline when it no longer meets the rule.
create function private.unpublish_workout_if_incomplete(workout uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.workouts where id = workout for update;
  if not private.workout_is_complete(workout) then
    update public.workouts set status = 'draft' where id = workout and status = 'published';
  end if;
end
$$;
revoke all on function private.unpublish_workout_if_incomplete(uuid) from public;

-- Item changes are checked when the save ends, so replacing the whole list never trips it.
create function private.recheck_workout_items() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.unpublish_workout_if_incomplete(coalesce(new.workout_id, old.workout_id));
  return null;
end
$$;
create constraint trigger recheck_workout after insert or update or delete on public.workout_items
  deferrable initially deferred
  for each row execute function private.recheck_workout_items();

create function private.unpublish_workouts_of_exercise() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.workouts set status = 'draft'
  where status = 'published'
    and id in (select workout_id from public.workout_items where exercise_id = new.id);
  return null;
end
$$;
create trigger unpublish_workouts after update on public.exercises
  for each row when (
    (old.status = 'published' and new.status <> 'published')
    or (old.deleted_at is null and new.deleted_at is not null)
  )
  execute function private.unpublish_workouts_of_exercise();

-- Same review rule as exercise text: a changed text goes back to draft
-- unless the same save sets `review_status`.
create trigger note_review before update of review_status on public.workout_translations
  for each row execute function private.note_review();

create function private.require_fresh_workout_review() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if (new.workout_id, new.language) is distinct from (old.workout_id, old.language) then
      raise exception 'a translation cannot be moved';
    end if;
    if new.reviewed_at is not null
      and (new.title, new.description) is distinct from (old.title, old.description)
    then
      new.review_status := 'draft';
    end if;
  end if;
  if new.review_status = 'draft' then
    new.reviewed_at := null;
  else
    new.reviewed_at := coalesce(new.reviewed_at, clock_timestamp());
  end if;
  return new;
end
$$;
create trigger require_fresh_review before insert or update on public.workout_translations
  for each row execute function private.require_fresh_workout_review();

create function private.unpublish_workout_unreviewed() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.unpublish_workout_if_incomplete(new.workout_id);
  return null;
end
$$;
create trigger unpublish_unreviewed after update on public.workout_translations
  for each row when (old.review_status = 'reviewed' and new.review_status = 'draft')
  execute function private.unpublish_workout_unreviewed();

-- Replaces a workout's whole list in one save. Returns the new version, or null when
-- someone saved the workout since `expected`.
create function public.replace_workout_items(workout uuid, expected timestamptz, items jsonb)
returns timestamptz
language plpgsql set search_path = ''
as $$
declare
  version timestamptz;
begin
  update public.workouts set updated_at = clock_timestamp()
  where id = workout and updated_at = expected
  returning updated_at into version;
  if version is null then
    return null;
  end if;

  delete from public.workout_items where workout_id = workout;
  insert into public.workout_items (workout_id, position, exercise_id, reps, seconds, rest_seconds)
  select workout, (ordinality - 1)::smallint, (item ->> 'exerciseId')::uuid,
    (item ->> 'reps')::smallint, (item ->> 'seconds')::smallint, (item ->> 'restSeconds')::smallint
  from jsonb_array_elements(items) with ordinality as list (item, ordinality);
  return version;
end
$$;
revoke all on function public.replace_workout_items(uuid, timestamptz, jsonb) from public, anon;
grant execute on function public.replace_workout_items(uuid, timestamptz, jsonb) to authenticated;

-- Access ----------------------------------------------------------------------

alter table public.workouts enable row level security;
alter table public.workout_translations enable row level security;
alter table public.workout_items enable row level security;

revoke all on public.workouts, public.workout_translations, public.workout_items from anon, authenticated;
grant select on public.workouts, public.workout_translations, public.workout_items to anon, authenticated;
grant insert, update on public.workouts, public.workout_translations to authenticated;
grant insert, update, delete on public.workout_items to authenticated;
grant all on public.workouts, public.workout_translations, public.workout_items to service_role;

create policy "everyone reads published workouts" on public.workouts
  for select to anon, authenticated using (status = 'published' and deleted_at is null);
create policy "staff read all workouts" on public.workouts
  for select to authenticated using ((select private.has_role('{editor,admin}')));
create policy "staff add workouts" on public.workouts
  for insert to authenticated with check ((select private.has_role('{editor,admin}')));
create policy "staff edit workouts" on public.workouts
  for update to authenticated
  using ((select private.has_role('{editor,admin}')))
  with check ((select private.has_role('{editor,admin}')));

create policy "everyone reads reviewed text of published workouts" on public.workout_translations
  for select to anon, authenticated
  using (
    review_status = 'reviewed'
    and exists (
      select 1 from public.workouts w
      where w.id = workout_id and w.status = 'published' and w.deleted_at is null
    )
  );
create policy "staff read all workout text" on public.workout_translations
  for select to authenticated using ((select private.has_role('{editor,admin}')));
create policy "staff add workout text" on public.workout_translations
  for insert to authenticated with check ((select private.has_role('{editor,admin}')));
create policy "staff edit workout text" on public.workout_translations
  for update to authenticated
  using ((select private.has_role('{editor,admin}')))
  with check ((select private.has_role('{editor,admin}')));

create policy "everyone reads items of published workouts" on public.workout_items
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.workouts w
      where w.id = workout_id and w.status = 'published' and w.deleted_at is null
    )
  );
create policy "staff read all items" on public.workout_items
  for select to authenticated using ((select private.has_role('{editor,admin}')));
create policy "staff add items" on public.workout_items
  for insert to authenticated with check ((select private.has_role('{editor,admin}')));
create policy "staff edit items" on public.workout_items
  for update to authenticated
  using ((select private.has_role('{editor,admin}')))
  with check ((select private.has_role('{editor,admin}')));
create policy "staff remove items" on public.workout_items
  for delete to authenticated using ((select private.has_role('{editor,admin}')));

-- History --------------------------------------------------------------------

create trigger audit after insert or update or delete on public.workouts
  for each row execute function private.write_audit();
create trigger audit after insert or update or delete on public.workout_translations
  for each row execute function private.write_audit();
create trigger audit after insert or update or delete on public.workout_items
  for each row execute function private.write_audit();

-- As before, plus a row name for workout text.
create or replace function private.write_audit() returns trigger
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
      (entry ->> 'exercise_id') || ':' || (entry ->> 'language'),
      (entry ->> 'workout_id') || ':' || (entry ->> 'language')
    ),
    lower(tg_op),
    was,
    now_is
  );
  return null;
end
$$;

-- Library view ----------------------------------------------------------------

-- security_invoker: the reader's own row rules still apply.
create view public.workout_catalog with (security_invoker = true) as
select
  w.id, w.slug, w.level, w.goal, w.body_area, w.updated_at,
  (
    select coalesce(round(sum(
      coalesce(
        i.seconds::numeric,
        i.reps * ((e.tempo ->> 'down')::numeric + (e.tempo ->> 'hold')::numeric + (e.tempo ->> 'up')::numeric)
      )
      + case when i.position = (select max(position) from public.workout_items where workout_id = w.id)
          then 0 else i.rest_seconds end
    )), 0)::integer
    from public.workout_items i join public.exercises e on e.id = i.exercise_id
    where i.workout_id = w.id
  ) as duration_seconds,
  (select count(*)::integer from public.workout_items where workout_id = w.id) as exercise_count,
  array(
    select distinct unnest(e.equipment) as item
    from public.workout_items i join public.exercises e on e.id = i.exercise_id
    where i.workout_id = w.id order by item
  ) as equipment,
  array(
    select distinct unnest(e.primary_muscles) as item
    from public.workout_items i join public.exercises e on e.id = i.exercise_id
    where i.workout_id = w.id order by item
  ) as primary_muscles,
  (
    select e.art_frames[cardinality(e.art_frames)]
    from public.workout_items i join public.exercises e on e.id = i.exercise_id
    where i.workout_id = w.id order by i.position limit 1
  ) as cover_frame,
  uz.title as title_uz, ru.title as title_ru, en.title as title_en,
  private.search_key(concat_ws(' ', uz.title, ru.title, en.title, w.slug)) as search
from public.workouts w
left join public.workout_translations uz on uz.workout_id = w.id and uz.language = 'uz'
left join public.workout_translations ru on ru.workout_id = w.id and ru.language = 'ru'
left join public.workout_translations en on en.workout_id = w.id and en.language = 'en'
where w.status = 'published' and w.deleted_at is null;

revoke all on public.workout_catalog from anon, authenticated;
grant select on public.workout_catalog to anon, authenticated, service_role;
-- Visitors search the library, so they may run the search helper, and nothing else in `private`.
grant usage on schema private to anon;
grant execute on function private.search_key(text) to anon;

-- Finished workouts -------------------------------------------------------------

create table public.workout_logs (
  -- Made on the phone, so sending the same log twice cannot add it twice.
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_id uuid references public.workouts (id) on delete set null,
  title text not null check (btrim(title) <> '' and char_length(title) <= 120),
  started_at timestamptz not null,
  -- The phone's own calendar day, so streaks follow the person's day.
  local_date date not null,
  duration_seconds integer not null check (duration_seconds between 0 and 86400),
  kcal numeric(7, 1) not null check (kcal >= 0 and kcal < 10000),
  created_at timestamptz not null default now(),
  -- Time zones are at most 14 hours from UTC, so the day is at most one off.
  check (local_date between (started_at at time zone 'utc')::date - 1 and (started_at at time zone 'utc')::date + 1)
);
create index workout_logs_by_day on public.workout_logs (user_id, local_date desc);

create table public.exercise_logs (
  id uuid primary key default gen_random_uuid(),
  workout_log_id uuid not null references public.workout_logs (id) on delete cascade,
  position smallint not null check (position between 0 and 99),
  exercise_id uuid not null references public.exercises (id),
  reps_done smallint check (reps_done between 0 and 1000),
  seconds_done integer check (seconds_done between 0 and 86400),
  skipped boolean not null default false,
  unique (workout_log_id, position)
);

alter table public.workout_logs enable row level security;
alter table public.exercise_logs enable row level security;

revoke all on public.workout_logs, public.exercise_logs from anon, authenticated;
grant select, insert on public.workout_logs, public.exercise_logs to authenticated;
grant all on public.workout_logs, public.exercise_logs to service_role;

create policy "read own logs" on public.workout_logs
  for select to authenticated using (user_id = (select auth.uid()));
create policy "add own logs" on public.workout_logs
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "read own exercise logs" on public.exercise_logs
  for select to authenticated
  using (exists (select 1 from public.workout_logs l where l.id = workout_log_id and l.user_id = (select auth.uid())));
create policy "add own exercise logs" on public.exercise_logs
  for insert to authenticated
  with check (exists (select 1 from public.workout_logs l where l.id = workout_log_id and l.user_id = (select auth.uid())));

-- Saves a finished workout and its exercises in one go for the signed-in person.
-- Returns false when that id was saved before, by anyone.
create function public.save_workout_log(log jsonb) returns boolean
language plpgsql set search_path = ''
as $$
declare
  added integer;
begin
  -- Postgres would also take words such as 'today'.
  if coalesce(log ->> 'localDate', '') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'bad_local_date' using errcode = 'check_violation';
  end if;

  insert into public.workout_logs (id, user_id, workout_id, title, started_at, local_date, duration_seconds, kcal)
  values (
    (log ->> 'id')::uuid,
    auth.uid(),
    -- A workout taken offline since keeps the log, without the link.
    (select id from public.workouts where id = (log ->> 'workoutId')::uuid),
    log ->> 'title',
    (log ->> 'startedAt')::timestamptz,
    (log ->> 'localDate')::date,
    (log ->> 'durationSeconds')::integer,
    (log ->> 'kcal')::numeric
  )
  on conflict (id) do nothing;
  get diagnostics added = row_count;
  if added = 0 then
    return false;
  end if;

  insert into public.exercise_logs (workout_log_id, position, exercise_id, reps_done, seconds_done, skipped)
  select (log ->> 'id')::uuid, (item ->> 'position')::smallint, (item ->> 'exerciseId')::uuid,
    (item ->> 'repsDone')::smallint, (item ->> 'secondsDone')::integer,
    coalesce((item ->> 'skipped')::boolean, false)
  from jsonb_array_elements(coalesce(log -> 'exercises', '[]')) as item;
  return true;
end
$$;
revoke all on function public.save_workout_log(jsonb) from public, anon;
grant execute on function public.save_workout_log(jsonb) to authenticated;
