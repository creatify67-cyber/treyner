-- Announcements shown in the app, and mini-lessons. Both follow the review and publishing rules of
-- workouts and plans: three reviewed texts, and a changed text goes back to draft.

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  -- People with an account are members.
  audience text not null default 'everyone' check (audience in ('everyone', 'members', 'guests')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz check (ends_at > starts_at),
  status public.content_status not null default 'draft',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.announcement_translations (
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  language public.app_language not null,
  title text not null check (btrim(title) <> '' and char_length(title) <= 120),
  body text check (char_length(body) <= 500),
  review_status public.review_status not null default 'draft',
  reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (announcement_id, language)
);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  -- Lessons are listed by this number, then by address.
  position smallint not null default 0 check (position between 0 and 999),
  -- The moving figure, if any.
  exercise_id uuid references public.exercises (id),
  -- The body map; empty takes the muscles of the exercise.
  main_muscles text[] not null default '{}',
  helper_muscles text[] not null default '{}',
  status public.content_status not null default 'draft',
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lessons_exercise on public.lessons (exercise_id);

create table public.lesson_translations (
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  language public.app_language not null,
  title text not null check (btrim(title) <> '' and char_length(title) <= 120),
  body text check (char_length(body) <= 5000),
  review_status public.review_status not null default 'draft',
  reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (lesson_id, language),
  constraint reviewed_text_is_complete check (review_status = 'draft' or btrim(coalesce(body, '')) <> '')
);

create trigger touch_updated_at before update on public.announcements
  for each row execute function private.touch_exercise();
create trigger touch_updated_at before update on public.lessons
  for each row execute function private.touch_exercise();
create trigger touch_updated_at before update on public.announcement_translations
  for each row execute function private.touch_updated_at();
create trigger touch_updated_at before update on public.lesson_translations
  for each row execute function private.touch_updated_at();

-- Review ------------------------------------------------------------------------

create trigger note_review before update of review_status on public.announcement_translations
  for each row execute function private.note_review();
create trigger note_review before update of review_status on public.lesson_translations
  for each row execute function private.note_review();

-- For any text with a title and a body. The argument is the column that points at what it belongs to.
create function private.require_fresh_body_review() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if to_jsonb(new) -> tg_argv[0] is distinct from to_jsonb(old) -> tg_argv[0] or new.language <> old.language then
      raise exception 'a translation cannot be moved';
    end if;
    if new.reviewed_at is not null and (new.title, new.body) is distinct from (old.title, old.body) then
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
create trigger require_fresh_review before insert or update on public.announcement_translations
  for each row execute function private.require_fresh_body_review('announcement_id');
create trigger require_fresh_review before insert or update on public.lesson_translations
  for each row execute function private.require_fresh_body_review('lesson_id');

-- Publishing rules ----------------------------------------------------------------

create function private.announcement_is_complete(announcement uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select count(*) = 3 from public.announcement_translations
  where announcement_id = announcement and review_status = 'reviewed'
$$;
revoke all on function private.announcement_is_complete(uuid) from public;

create function private.lesson_text_is_complete(lesson uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select count(*) = 3 from public.lesson_translations where lesson_id = lesson and review_status = 'reviewed'
$$;
revoke all on function private.lesson_text_is_complete(uuid) from public;

create function private.check_announcement_publishable() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'published' and not private.announcement_is_complete(new.id) then
    raise exception 'announcement_incomplete' using errcode = 'check_violation';
  end if;
  return new;
end
$$;
create trigger check_publishable before insert or update on public.announcements
  for each row execute function private.check_announcement_publishable();

-- The figure must be published when the lesson is. If it goes offline later the lesson stays up
-- without it, and can still be edited.
create function private.check_lesson_publishable() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not private.lesson_text_is_complete(new.id) or exists (
    select 1 from public.exercises e
    where e.id = new.exercise_id and (e.status <> 'published' or e.deleted_at is not null)
  ) then
    raise exception 'lesson_incomplete' using errcode = 'check_violation';
  end if;
  return new;
end
$$;
create trigger check_publishable_on_insert before insert on public.lessons
  for each row when (new.status = 'published') execute function private.check_lesson_publishable();
create trigger check_publishable before update on public.lessons
  for each row when (
    new.status = 'published'
    and (old.status <> 'published' or new.exercise_id is distinct from old.exercise_id)
  )
  execute function private.check_lesson_publishable();

create function private.unpublish_announcement_unreviewed() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Waits for a publish on its way, so the two cannot miss each other.
  perform 1 from public.announcements where id = new.announcement_id for update;
  update public.announcements set status = 'draft' where id = new.announcement_id and status = 'published';
  return null;
end
$$;
create trigger unpublish_unreviewed after update on public.announcement_translations
  for each row when (old.review_status = 'reviewed' and new.review_status = 'draft')
  execute function private.unpublish_announcement_unreviewed();

create function private.unpublish_lesson_unreviewed() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.lessons where id = new.lesson_id for update;
  update public.lessons set status = 'draft' where id = new.lesson_id and status = 'published';
  return null;
end
$$;
create trigger unpublish_unreviewed after update on public.lesson_translations
  for each row when (old.review_status = 'reviewed' and new.review_status = 'draft')
  execute function private.unpublish_lesson_unreviewed();

-- Access ------------------------------------------------------------------------

alter table public.announcements enable row level security;
alter table public.announcement_translations enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_translations enable row level security;

revoke all on public.announcements, public.announcement_translations, public.lessons, public.lesson_translations
  from anon, authenticated;
grant select on public.announcements, public.announcement_translations, public.lessons, public.lesson_translations
  to anon, authenticated;
grant insert, update on public.announcements, public.announcement_translations, public.lessons, public.lesson_translations
  to authenticated;
grant all on public.announcements, public.announcement_translations, public.lessons, public.lesson_translations
  to service_role;

-- Published, started, not over, and meant for whoever is asking.
create function private.is_current(announcement public.announcements) returns boolean
language sql stable set search_path = ''
as $$
  select announcement.status = 'published' and announcement.deleted_at is null
    and announcement.starts_at <= now() and (announcement.ends_at is null or announcement.ends_at > now())
    and announcement.audience in ('everyone', case when auth.uid() is null then 'guests' else 'members' end)
$$;
revoke all on function private.is_current(public.announcements) from public;
grant execute on function private.is_current(public.announcements) to anon, authenticated, service_role;

create policy "people read current announcements" on public.announcements
  for select to anon, authenticated using (private.is_current(announcements));
create policy "staff read all announcements" on public.announcements
  for select to authenticated using ((select private.has_role('{editor,admin}')));
create policy "staff add announcements" on public.announcements
  for insert to authenticated with check ((select private.has_role('{editor,admin}')));
create policy "staff edit announcements" on public.announcements
  for update to authenticated
  using ((select private.has_role('{editor,admin}')))
  with check ((select private.has_role('{editor,admin}')));

create policy "people read text of current announcements" on public.announcement_translations
  for select to anon, authenticated
  using (
    review_status = 'reviewed'
    and exists (select 1 from public.announcements a where a.id = announcement_id and private.is_current(a))
  );
create policy "staff read all announcement text" on public.announcement_translations
  for select to authenticated using ((select private.has_role('{editor,admin}')));
create policy "staff add announcement text" on public.announcement_translations
  for insert to authenticated with check ((select private.has_role('{editor,admin}')));
create policy "staff edit announcement text" on public.announcement_translations
  for update to authenticated
  using ((select private.has_role('{editor,admin}')))
  with check ((select private.has_role('{editor,admin}')));

create policy "everyone reads published lessons" on public.lessons
  for select to anon, authenticated using (status = 'published' and deleted_at is null);
create policy "staff read all lessons" on public.lessons
  for select to authenticated using ((select private.has_role('{editor,admin}')));
create policy "staff add lessons" on public.lessons
  for insert to authenticated with check ((select private.has_role('{editor,admin}')));
create policy "staff edit lessons" on public.lessons
  for update to authenticated
  using ((select private.has_role('{editor,admin}')))
  with check ((select private.has_role('{editor,admin}')));

create policy "everyone reads reviewed text of published lessons" on public.lesson_translations
  for select to anon, authenticated
  using (
    review_status = 'reviewed'
    and exists (
      select 1 from public.lessons l
      where l.id = lesson_id and l.status = 'published' and l.deleted_at is null
    )
  );
create policy "staff read all lesson text" on public.lesson_translations
  for select to authenticated using ((select private.has_role('{editor,admin}')));
create policy "staff add lesson text" on public.lesson_translations
  for insert to authenticated with check ((select private.has_role('{editor,admin}')));
create policy "staff edit lesson text" on public.lesson_translations
  for update to authenticated
  using ((select private.has_role('{editor,admin}')))
  with check ((select private.has_role('{editor,admin}')));

-- What the banner shows. Staff may read every announcement, so the view asks again whether it is current.
create view public.current_announcements with (security_invoker = true) as
select
  a.id, a.starts_at,
  (
    select jsonb_object_agg(t.language, jsonb_build_object('title', t.title, 'body', t.body))
    from public.announcement_translations t
    where t.announcement_id = a.id and t.review_status = 'reviewed'
  ) as texts
from public.announcements a
where private.is_current(a);

revoke all on public.current_announcements from anon, authenticated;
grant select on public.current_announcements to anon, authenticated, service_role;

-- History -----------------------------------------------------------------------

create trigger audit after insert or update or delete on public.announcements
  for each row execute function private.write_audit();
create trigger audit after insert or update or delete on public.announcement_translations
  for each row execute function private.write_audit();
create trigger audit after insert or update or delete on public.lessons
  for each row execute function private.write_audit();
create trigger audit after insert or update or delete on public.lesson_translations
  for each row execute function private.write_audit();

-- As before, plus row names for the two new kinds of text.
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
      (entry ->> 'workout_id') || ':' || (entry ->> 'language'),
      (entry ->> 'lesson_id') || ':' || (entry ->> 'language'),
      (entry ->> 'announcement_id') || ':' || (entry ->> 'language')
    ),
    lower(tg_op),
    was,
    now_is
  );
  return null;
end
$$;
