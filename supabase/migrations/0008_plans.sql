-- Plans and challenges made by editors, the plans people follow, and their onboarding answers.

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  kind text not null check (kind in ('plan', 'challenge')),
  level text not null check (level in ('beginner', 'intermediate', 'advanced')),
  featured boolean not null default false,
  status public.content_status not null default 'draft',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.plan_translations (
  plan_id uuid not null references public.plans (id) on delete cascade,
  language public.app_language not null,
  title text not null check (btrim(title) <> '' and char_length(title) <= 120),
  description text check (char_length(description) <= 1000),
  review_status public.review_status not null default 'draft',
  reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (plan_id, language)
);

create table public.plan_days (
  plan_id uuid not null references public.plans (id) on delete cascade,
  day smallint not null check (day between 1 and 90),
  -- Empty for a rest day.
  workout_id uuid references public.workouts (id),
  primary key (plan_id, day)
);
create index plan_days_workout on public.plan_days (workout_id);

create trigger touch_updated_at before update on public.plans
  for each row execute function private.touch_exercise();
create trigger touch_updated_at before update on public.plan_translations
  for each row execute function private.touch_updated_at();

-- Publishing rule -------------------------------------------------------------

create function private.plan_is_complete(plan uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select
    -- At least one workout, and no gap in the days.
    (select count(workout_id) > 0 and count(*) = max(day) from public.plan_days where plan_id = plan)
    and not exists (
      select 1 from public.plan_days d
      join public.workouts w on w.id = d.workout_id
      where d.plan_id = plan and (w.status <> 'published' or w.deleted_at is not null)
    )
    and (
      select count(*) from public.plan_translations
      where plan_id = plan and review_status = 'reviewed'
    ) = 3
$$;
revoke all on function private.plan_is_complete(uuid) from public;

-- Only on the way to being published: a workout that goes offline later leaves the plan up,
-- because people are in the middle of it, and the plan must stay editable meanwhile.
create function private.check_plan_publishable() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not coalesce(private.plan_is_complete(new.id), false) then
    raise exception 'plan_incomplete' using errcode = 'check_violation';
  end if;
  return new;
end
$$;
create trigger check_publishable_on_insert before insert on public.plans
  for each row when (new.status = 'published') execute function private.check_plan_publishable();
create trigger check_publishable before update on public.plans
  for each row when (new.status = 'published' and old.status <> 'published')
  execute function private.check_plan_publishable();

create function private.unpublish_plan_if_incomplete(plan uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.plans where id = plan for update;
  if not coalesce(private.plan_is_complete(plan), false) then
    update public.plans set status = 'draft' where id = plan and status = 'published';
  end if;
end
$$;
revoke all on function private.unpublish_plan_if_incomplete(uuid) from public;

create function private.recheck_plan() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.unpublish_plan_if_incomplete(coalesce(new.plan_id, old.plan_id));
  return null;
end
$$;
create constraint trigger recheck_plan after insert or update or delete on public.plan_days
  deferrable initially deferred
  for each row execute function private.recheck_plan();

-- The same review rule as workout text.
create trigger note_review before update of review_status on public.plan_translations
  for each row execute function private.note_review();

create function private.require_fresh_plan_review() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if (new.plan_id, new.language) is distinct from (old.plan_id, old.language) then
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
create trigger require_fresh_review before insert or update on public.plan_translations
  for each row execute function private.require_fresh_plan_review();
create trigger unpublish_unreviewed after update on public.plan_translations
  for each row when (old.review_status = 'reviewed' and new.review_status = 'draft')
  execute function private.recheck_plan();

-- Sets a plan's whole calendar in one save; null is a rest day. Writes only what changed, so the
-- audit log shows just that. Returns the new version, or null when someone saved since `expected`.
create function public.replace_plan_days(plan uuid, expected timestamptz, days uuid[])
returns timestamptz
language plpgsql set search_path = ''
as $$
declare
  version timestamptz;
begin
  update public.plans set updated_at = clock_timestamp()
  where id = plan and updated_at = expected
  returning updated_at into version;
  if version is null then
    return null;
  end if;

  delete from public.plan_days where plan_id = plan and day > cardinality(days);
  insert into public.plan_days as stored (plan_id, day, workout_id)
  select plan, ordinality::smallint, workout from unnest(days) with ordinality as list (workout, ordinality)
  on conflict (plan_id, day) do update set workout_id = excluded.workout_id
  where stored.workout_id is distinct from excluded.workout_id;
  return version;
end
$$;
revoke all on function public.replace_plan_days(uuid, timestamptz, uuid[]) from public, anon;
grant execute on function public.replace_plan_days(uuid, timestamptz, uuid[]) to authenticated;

-- Access ----------------------------------------------------------------------

alter table public.plans enable row level security;
alter table public.plan_translations enable row level security;
alter table public.plan_days enable row level security;

revoke all on public.plans, public.plan_translations, public.plan_days from anon, authenticated;
grant select on public.plans, public.plan_translations, public.plan_days to anon, authenticated;
grant insert, update on public.plans, public.plan_translations to authenticated;
grant insert, update, delete on public.plan_days to authenticated;
grant all on public.plans, public.plan_translations, public.plan_days to service_role;

create policy "everyone reads published plans" on public.plans
  for select to anon, authenticated using (status = 'published' and deleted_at is null);
create policy "staff read all plans" on public.plans
  for select to authenticated using ((select private.has_role('{editor,admin}')));
create policy "staff add plans" on public.plans
  for insert to authenticated with check ((select private.has_role('{editor,admin}')));
create policy "staff edit plans" on public.plans
  for update to authenticated
  using ((select private.has_role('{editor,admin}')))
  with check ((select private.has_role('{editor,admin}')));

create policy "everyone reads reviewed text of published plans" on public.plan_translations
  for select to anon, authenticated
  using (
    review_status = 'reviewed'
    and exists (
      select 1 from public.plans p
      where p.id = plan_id and p.status = 'published' and p.deleted_at is null
    )
  );
create policy "staff read all plan text" on public.plan_translations
  for select to authenticated using ((select private.has_role('{editor,admin}')));
create policy "staff add plan text" on public.plan_translations
  for insert to authenticated with check ((select private.has_role('{editor,admin}')));
create policy "staff edit plan text" on public.plan_translations
  for update to authenticated
  using ((select private.has_role('{editor,admin}')))
  with check ((select private.has_role('{editor,admin}')));

create policy "everyone reads days of published plans" on public.plan_days
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.plans p
      where p.id = plan_id and p.status = 'published' and p.deleted_at is null
    )
  );
create policy "staff read all plan days" on public.plan_days
  for select to authenticated using ((select private.has_role('{editor,admin}')));
create policy "staff add plan days" on public.plan_days
  for insert to authenticated with check ((select private.has_role('{editor,admin}')));
create policy "staff edit plan days" on public.plan_days
  for update to authenticated
  using ((select private.has_role('{editor,admin}')))
  with check ((select private.has_role('{editor,admin}')));
create policy "staff remove plan days" on public.plan_days
  for delete to authenticated using ((select private.has_role('{editor,admin}')));

-- History ----------------------------------------------------------------------

create trigger audit after insert or update or delete on public.plans
  for each row execute function private.write_audit();
create trigger audit after insert or update or delete on public.plan_translations
  for each row execute function private.write_audit();
create trigger audit after insert or update or delete on public.plan_days
  for each row execute function private.write_audit();

-- As before, plus row names for plan texts and days.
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
      (entry ->> 'plan_id') || ':' || coalesce(entry ->> 'language', entry ->> 'day'),
      (entry ->> 'workout_id') || ':' || (entry ->> 'language')
    ),
    lower(tg_op),
    was,
    now_is
  );
  return null;
end
$$;

-- Plans people follow ------------------------------------------------------------

create table public.user_plans (
  -- Made on the phone, so sending the same plan twice cannot add it twice.
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('plan', 'challenge')),
  -- Empty for a plan made from someone's answers.
  plan_id uuid references public.plans (id) on delete set null,
  -- The name and the days as they were at the start. Later edits of the public plan do not reach
  -- people already in it.
  titles jsonb not null default '{}' check (jsonb_typeof(titles) = 'object' and char_length(titles::text) <= 2000),
  start_date date not null check (start_date between date '2000-01-01' and date '2100-01-01'),
  days uuid[] not null check (cardinality(days) between 1 and 90),
  -- The last day followed, for a plan stopped early.
  ended_on date,
  edited_at timestamptz not null
);
create index user_plans_owner on public.user_plans (user_id);

alter table public.user_plans enable row level security;
revoke all on public.user_plans from anon, authenticated;
grant select, insert, update on public.user_plans to authenticated;
grant all on public.user_plans to service_role;

create policy "read own plans" on public.user_plans
  for select to authenticated using (user_id = (select auth.uid()));
create policy "add own plans" on public.user_plans
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "edit own plans" on public.user_plans
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- The time of an edit as the phone gave it, but never ahead of ours: a clock that runs ahead must
-- not lock later edits out. No time stays null and is refused by the tables.
create function private.edit_time(given text) returns timestamptz
language sql volatile set search_path = ''
as $$ select case when given::timestamptz > clock_timestamp() then clock_timestamp() else given::timestamptz end $$;
revoke all on function private.edit_time(text) from public;
grant execute on function private.edit_time(text) to authenticated;

-- Saves one followed plan for the signed-in person. An edit older than the stored one changes nothing.
create function public.save_user_plan(plan jsonb) returns void
language plpgsql set search_path = ''
as $$
begin
  -- Postgres would also take words such as 'today'.
  if coalesce(plan ->> 'startDate', '') !~ '^\d{4}-\d{2}-\d{2}$' or plan ->> 'endedOn' !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'bad_date' using errcode = 'check_violation';
  end if;

  insert into public.user_plans as stored (id, user_id, kind, plan_id, titles, start_date, days, ended_on, edited_at)
  values (
    (plan ->> 'id')::uuid,
    auth.uid(),
    plan ->> 'kind',
    -- The public plan may be gone, or withdrawn, by the time this arrives.
    (select p.id from public.plans p where p.id = (plan ->> 'planId')::uuid),
    plan -> 'titles',
    (plan ->> 'startDate')::date,
    (select array_agg((day #>> '{}')::uuid order by position)
     from jsonb_array_elements(plan -> 'days') with ordinality as list (day, position)),
    (plan ->> 'endedOn')::date,
    private.edit_time(plan ->> 'editedAt')
  )
  -- What a plan is made of never changes; following it can only stop or go on.
  on conflict (id) do update set ended_on = excluded.ended_on, edited_at = excluded.edited_at
  where stored.edited_at <= excluded.edited_at;
end
$$;
revoke all on function public.save_user_plan(jsonb) from public, anon;
grant execute on function public.save_user_plan(jsonb) to authenticated;

-- Onboarding answers -------------------------------------------------------------

alter table public.profiles add column answered_at timestamptz;
grant update (answered_at) on public.profiles to authenticated;

create function public.save_answers(answers jsonb) returns void
language plpgsql set search_path = ''
as $$
begin
  if answers ->> 'editedAt' is null
    or coalesce(answers ->> 'goal', '') not in ('build-muscle', 'lose-weight', 'stay-fit', 'mobility')
  then
    raise exception 'bad_answers' using errcode = 'check_violation';
  end if;

  update public.profiles set
    goal = answers ->> 'goal',
    level = answers ->> 'level',
    days_per_week = (answers ->> 'daysPerWeek')::smallint,
    focus_areas = array(select jsonb_array_elements_text(answers -> 'focusAreas')),
    equipment = array(select jsonb_array_elements_text(answers -> 'equipment')),
    language = (answers ->> 'language')::public.app_language,
    answered_at = private.edit_time(answers ->> 'editedAt')
  where id = auth.uid()
    and (answered_at is null or answered_at <= private.edit_time(answers ->> 'editedAt'));
end
$$;
revoke all on function public.save_answers(jsonb) from public, anon;
grant execute on function public.save_answers(jsonb) to authenticated;
