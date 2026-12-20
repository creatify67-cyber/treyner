-- What the admin lists need: the launch set, search and review progress per language.

alter table public.exercises add column for_launch boolean not null default false;

-- Same as searchKey() in src/lib/exercises/search.ts; a test keeps the two equal.
create function private.search_key(text_in text) returns text
language sql immutable set search_path = ''
as $$
  select btrim(regexp_replace(
    regexp_replace(
      replace(regexp_replace(lower(text_in), '[''‘’ʻʼ`´]', '', 'g'), 'ё', 'е'),
      '[-_/.,()%\\*"]+', ' ', 'g'
    ),
    '\s+', ' ', 'g'
  ))
$$;

-- Same as translationStatus() in src/lib/exercises/translation-status.ts; a test keeps the two equal.
create function private.translation_state(
  name text, cues text[], common_mistake text, breathing_cue text, review public.review_status
) returns text
language sql immutable set search_path = ''
as $$
  select case
    when name is null then 'missing'
    when btrim(name) = ''
      or cardinality(cues) <> 3
      or not private.all_filled(cues)
      or btrim(coalesce(common_mistake, '')) = ''
      or btrim(coalesce(breathing_cue, '')) = '' then 'incomplete'
    when review = 'draft' then 'needs-review'
    else 'reviewed'
  end
$$;

revoke all on function private.search_key(text) from public;
revoke all on function private.translation_state(text, text[], text, text, public.review_status) from public;
grant execute on function private.search_key(text) to authenticated, service_role;
grant execute on function private.translation_state(text, text[], text, text, public.review_status)
  to authenticated, service_role;

-- security_invoker: the reader's own row rules still apply.
create view public.exercise_overview with (security_invoker = true) as
select
  e.id, e.slug, e.status, e.level, e.category, e.equipment, e.primary_muscles, e.secondary_muscles,
  e.art_source, e.art_frames, e.for_launch, e.updated_at,
  uz.name as name_uz, ru.name as name_ru, en.name as name_en,
  private.translation_state(uz.name, uz.cues, uz.common_mistake, uz.breathing_cue, uz.review_status) as state_uz,
  private.translation_state(ru.name, ru.cues, ru.common_mistake, ru.breathing_cue, ru.review_status) as state_ru,
  private.translation_state(en.name, en.cues, en.common_mistake, en.breathing_cue, en.review_status) as state_en,
  private.search_key(concat_ws(' ', uz.name, ru.name, en.name, e.slug)) as search
from public.exercises e
left join public.exercise_translations uz on uz.exercise_id = e.id and uz.language = 'uz'
left join public.exercise_translations ru on ru.exercise_id = e.id and ru.language = 'ru'
left join public.exercise_translations en on en.exercise_id = e.id and en.language = 'en'
where e.deleted_at is null;

revoke all on public.exercise_overview from anon, authenticated;
grant select on public.exercise_overview to authenticated, service_role;

-- `updated_at` marks edits. Publishing or unpublishing is not one, so it must not cause a false conflict.
create function private.touch_exercise() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if to_jsonb(new) - 'status' - 'updated_at' is distinct from to_jsonb(old) - 'status' - 'updated_at' then
    new.updated_at := clock_timestamp();
  end if;
  return new;
end
$$;
drop trigger touch_updated_at on public.exercises;
create trigger touch_updated_at before update on public.exercises
  for each row execute function private.touch_exercise();

-- As before, and also marks the launch set.
create or replace function public.import_exercises(items jsonb) returns integer
language plpgsql set search_path = ''
as $$
declare
  added_count integer;
begin
  with incoming as (
    select value as item from jsonb_array_elements(items)
  ),
  added as (
    insert into public.exercises (
      slug, source, source_id, category, level, equipment,
      primary_muscles, secondary_muscles, met, art_source, art_frames, for_launch
    )
    select
      item ->> 'slug', item ->> 'source', item ->> 'sourceId', item ->> 'category', item ->> 'level',
      private.text_array(item -> 'equipment'),
      private.text_array(item -> 'primaryMuscles'),
      private.text_array(item -> 'secondaryMuscles'),
      (item ->> 'met')::numeric, item ->> 'artSource',
      private.text_array(item -> 'artFrames'),
      coalesce((item ->> 'forLaunch')::boolean, false)
    from incoming
    on conflict (source, source_id) do nothing
    returning id, source, source_id
  ),
  texts as (
    insert into public.exercise_translations (exercise_id, language, name, instructions, cues)
    select
      added.id, 'en', item -> 'en' ->> 'name',
      private.text_array(item -> 'en' -> 'instructions'),
      private.text_array(item -> 'en' -> 'cues')
    from added
    join incoming on item ->> 'source' = added.source and item ->> 'sourceId' = added.source_id
  )
  select count(*) into added_count from added;
  return added_count;
end
$$;
