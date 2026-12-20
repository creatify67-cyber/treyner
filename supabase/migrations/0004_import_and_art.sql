-- The exercise import, and the bucket that holds exercise pictures.

create function private.text_array(items jsonb) returns text[]
language sql immutable set search_path = ''
as $$
  select coalesce(array_agg(value order by position), '{}')
  from jsonb_array_elements_text(items) with ordinality as list (value, position)
$$;
revoke all on function private.text_array(jsonb) from public;
grant execute on function private.text_array(jsonb) to service_role;

-- Adds exercises that are not there yet, each with its English draft. Never changes existing rows.
create function public.import_exercises(items jsonb) returns integer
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
      primary_muscles, secondary_muscles, met, art_source, art_frames
    )
    select
      item ->> 'slug', item ->> 'source', item ->> 'sourceId', item ->> 'category', item ->> 'level',
      private.text_array(item -> 'equipment'),
      private.text_array(item -> 'primaryMuscles'),
      private.text_array(item -> 'secondaryMuscles'),
      (item ->> 'met')::numeric, item ->> 'artSource',
      private.text_array(item -> 'artFrames')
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
revoke all on function public.import_exercises(jsonb) from public, anon, authenticated;
grant execute on function public.import_exercises(jsonb) to service_role;

-- As before, plus: photos linked from free-exercise-db are for drafts only.
create or replace function private.check_exercise_publishable() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status = 'published' and (
    cardinality(new.art_frames) = 0
    or not private.all_filled(new.art_frames)
    or new.art_source = 'free-exercise-db'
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

-- Public means "readable by address". Listing needs a policy, and only staff have one.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exercise-art', 'exercise-art', true, 1048576, '{image/webp,image/png,image/jpeg}');

create policy "staff list exercise art" on storage.objects
  for select to authenticated
  using (bucket_id = 'exercise-art' and (select private.has_role('{editor,admin}')));
create policy "staff add exercise art" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'exercise-art' and (select private.has_role('{editor,admin}')));
create policy "staff replace exercise art" on storage.objects
  for update to authenticated
  using (bucket_id = 'exercise-art' and (select private.has_role('{editor,admin}')))
  with check (bucket_id = 'exercise-art' and (select private.has_role('{editor,admin}')));

-- Supabase adds this helper itself; nobody needs to call it through the API.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke all on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end
$$;
