-- Exercises and their text. Nothing is published without art and reviewed uz, ru and en text.

create type public.content_status as enum ('draft', 'published');
create type public.review_status as enum ('draft', 'reviewed');

create function private.all_filled(items text[]) returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(bool_and(btrim(coalesce(item, '')) <> ''), true) from unnest(items) as item
$$;
revoke all on function private.all_filled(text[]) from public;
grant execute on function private.all_filled(text[]) to authenticated, service_role;

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  source text not null check (source in ('repdb', 'free-exercise-db', 'treyner')),
  source_id text,
  category text,
  level text check (level in ('beginner', 'intermediate', 'advanced')),
  equipment text[] not null default '{}',
  primary_muscles text[] not null default '{}',
  secondary_muscles text[] not null default '{}',
  met numeric(4, 1) check (met > 0),
  art_source text,
  art_frames text[] not null default '{}',
  -- Seconds spent moving into the effort, holding it and returning.
  tempo jsonb not null default '{"down": 2, "hold": 1, "up": 1}',
  status public.content_status not null default 'draft',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, source_id)
);

create table public.exercise_translations (
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  language public.app_language not null,
  name text not null,
  instructions text[] not null default '{}',
  cues text[] not null default '{}',
  common_mistake text,
  breathing_cue text,
  phase_labels text[] not null default '{}',
  review_status public.review_status not null default 'draft',
  reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (exercise_id, language),
  constraint reviewed_text_is_complete check (
    review_status = 'draft'
    or (
      btrim(name) <> ''
      and cardinality(cues) = 3
      and private.all_filled(cues)
      and btrim(coalesce(common_mistake, '')) <> ''
      and btrim(coalesce(breathing_cue, '')) <> ''
    )
  )
);

create trigger touch_updated_at before update on public.exercises
  for each row execute function private.touch_updated_at();
create trigger touch_updated_at before update on public.exercise_translations
  for each row execute function private.touch_updated_at();

create function private.check_exercise_publishable() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status = 'published' and (
    cardinality(new.art_frames) = 0
    or not private.all_filled(new.art_frames)
    or (
      select count(*) from public.exercise_translations t
      where t.exercise_id = new.id and t.review_status = 'reviewed'
    ) < 3
  ) then
    raise exception 'exercise_incomplete' using errcode = 'check_violation';
  end if;
  return new;
end
$$;

create trigger check_publishable before insert or update on public.exercises
  for each row execute function private.check_exercise_publishable();

-- Changed text needs a fresh review, given by setting `review_status` in the same save.
-- This trigger runs only when a save sets `review_status`, and clears `reviewed_at` to say so.
create function private.note_review() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.reviewed_at := null;
  return new;
end
$$;

-- Runs before `require_fresh_review`: triggers fire in name order.
create trigger note_review before update of review_status on public.exercise_translations
  for each row execute function private.note_review();

create function private.require_fresh_review() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if (new.exercise_id, new.language) is distinct from (old.exercise_id, old.language) then
      raise exception 'a translation cannot be moved';
    end if;
    if new.reviewed_at is not null
      and (new.name, new.instructions, new.cues, new.common_mistake, new.breathing_cue, new.phase_labels)
        is distinct from
        (old.name, old.instructions, old.cues, old.common_mistake, old.breathing_cue, old.phase_labels)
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

create trigger require_fresh_review before insert or update on public.exercise_translations
  for each row execute function private.require_fresh_review();

create function private.unpublish_unreviewed() returns trigger
language plpgsql set search_path = ''
as $$
begin
  -- Wait for anyone publishing this exercise right now, then look again.
  perform 1 from public.exercises where id = new.exercise_id for update;
  update public.exercises set status = 'draft'
    where id = new.exercise_id and status = 'published';
  return null;
end
$$;

create trigger unpublish_unreviewed after update on public.exercise_translations
  for each row when (old.review_status = 'reviewed' and new.review_status = 'draft')
  execute function private.unpublish_unreviewed();

alter table public.exercises enable row level security;
alter table public.exercise_translations enable row level security;

revoke all on public.exercises, public.exercise_translations from anon, authenticated;
grant select on public.exercises, public.exercise_translations to anon, authenticated;
grant insert, update on public.exercises, public.exercise_translations to authenticated;
grant all on public.exercises, public.exercise_translations to service_role;

create policy "everyone reads published exercises" on public.exercises
  for select to anon, authenticated
  using (status = 'published' and deleted_at is null);
create policy "staff read all exercises" on public.exercises
  for select to authenticated using ((select private.has_role('{editor,admin}')));
create policy "staff add exercises" on public.exercises
  for insert to authenticated with check ((select private.has_role('{editor,admin}')));
create policy "staff edit exercises" on public.exercises
  for update to authenticated
  using ((select private.has_role('{editor,admin}')))
  with check ((select private.has_role('{editor,admin}')));

create policy "everyone reads reviewed text of published exercises" on public.exercise_translations
  for select to anon, authenticated
  using (
    review_status = 'reviewed'
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id and e.status = 'published' and e.deleted_at is null
    )
  );
create policy "staff read all text" on public.exercise_translations
  for select to authenticated using ((select private.has_role('{editor,admin}')));
create policy "staff add text" on public.exercise_translations
  for insert to authenticated with check ((select private.has_role('{editor,admin}')));
create policy "staff edit text" on public.exercise_translations
  for update to authenticated
  using ((select private.has_role('{editor,admin}')))
  with check ((select private.has_role('{editor,admin}')));
