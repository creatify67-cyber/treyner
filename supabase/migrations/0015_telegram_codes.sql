-- Signing in with a code that the Telegram bot sends.
--
-- The site works with the public key only, so these functions are open to anybody who has it. What keeps
-- others out is the pass: the site has it, and only its hash is here. `npm run bot:setup` puts it there.

create table private.telegram_pass (
  single boolean primary key default true check (single),
  hash bytea not null
);

-- One row for each page that asked. `code` is a keyed hash, so the codes cannot be read here either.
create table private.telegram_codes (
  request text primary key,
  telegram_id bigint not null,
  name text not null,
  username text,
  -- Null once it was used.
  code text,
  wrong integer not null default 0,
  codes_sent integer not null default 1,
  sent_at timestamptz not null default now()
);
create index telegram_codes_by_person on private.telegram_codes (telegram_id);
revoke all on private.telegram_pass, private.telegram_codes from public, anon, authenticated;
-- Nobody has a way to these tables. Without any rule, this keeps it so if somebody ever gets one.
alter table private.telegram_pass enable row level security;
alter table private.telegram_codes enable row level security;

create function private.check_telegram_pass(pass text) returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from private.telegram_pass p where p.hash = sha256(convert_to(pass, 'UTF8'))) then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
end
$$;
revoke all on function private.check_telegram_pass(text) from public;

create function private.forget_telegram_codes() returns void
language sql security definer set search_path = ''
as $$ delete from private.telegram_codes where sent_at < now() - interval '10 minutes' $$;
revoke all on function private.forget_telegram_codes() from public;

-- Keeps the code that is about to be sent: 'sent'. 'wait' after five in ten minutes, 'taken' when the page
-- already belongs to somebody else.
create function public.telegram_code(pass text, request text, telegram_id bigint, name text, username text, code text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  owner bigint;
begin
  perform private.check_telegram_pass(pass);
  perform private.forget_telegram_codes();
  -- Two messages at once from one person are counted one after the other.
  perform pg_advisory_xact_lock(telegram_code.telegram_id);
  if (select coalesce(sum(c.codes_sent), 0) from private.telegram_codes c where c.telegram_id = telegram_code.telegram_id) >= 5 then
    return 'wait';
  end if;
  insert into private.telegram_codes as c (request, telegram_id, name, username, code)
  values (telegram_code.request, telegram_code.telegram_id, left(telegram_code.name, 80), left(telegram_code.username, 80), telegram_code.code)
  on conflict on constraint telegram_codes_pkey do update
    set name = excluded.name, username = excluded.username, code = excluded.code, wrong = 0, codes_sent = c.codes_sent + 1, sent_at = now()
    where c.telegram_id = excluded.telegram_id
  returning c.telegram_id into owner;
  return case when owner is null then 'taken' else 'sent' end;
end
$$;

-- Who the code was sent to, once: {"status": "right", "person": …}. Otherwise 'wrong', or 'old' when only a
-- new code helps: used, older than five minutes, or five wrong answers.
create function public.telegram_answer(pass text, request text, code text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  asked private.telegram_codes;
begin
  perform private.check_telegram_pass(pass);
  select * into asked from private.telegram_codes c where c.request = telegram_answer.request for update;
  if asked.code is null or asked.sent_at < now() - interval '5 minutes' or asked.wrong >= 5 then
    return '{"status": "old"}';
  end if;
  if asked.code is distinct from telegram_answer.code then
    update private.telegram_codes c set wrong = c.wrong + 1 where c.request = asked.request;
    return '{"status": "wrong"}';
  end if;
  update private.telegram_codes c set code = null where c.request = asked.request;
  return jsonb_build_object('status', 'right', 'person',
    jsonb_build_object('id', asked.telegram_id::text, 'name', asked.name, 'username', asked.username));
end
$$;

-- For our own script, which holds the secret key.
create function public.set_telegram_pass(hash text) returns void
language sql security definer set search_path = ''
as $$
  insert into private.telegram_pass (hash) values (decode(hash, 'hex')) on conflict (single) do update set hash = excluded.hash
$$;

revoke all on function public.telegram_code(text, text, bigint, text, text, text) from public, anon, authenticated;
revoke all on function public.telegram_answer(text, text, text) from public, anon, authenticated;
revoke all on function public.set_telegram_pass(text) from public, anon, authenticated;
grant execute on function public.telegram_code(text, text, bigint, text, text, text) to anon;
grant execute on function public.telegram_answer(text, text, text) to anon;
grant execute on function public.set_telegram_pass(text) to service_role;

-- Names do not stay when nobody signs in for a while.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('forget telegram codes', '*/30 * * * *', 'select private.forget_telegram_codes()');
  end if;
end
$$;
