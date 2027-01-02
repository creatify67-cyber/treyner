import { PGlite, type Transaction } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'

export type Role = 'user' | 'editor' | 'admin'
export type Db = Pick<Transaction, 'query' | 'exec'>

/** The parts of Supabase our migrations rely on, including its open default grants. */
const supabaseStandIn = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create schema auth;
  grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (
    id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb,
    created_at timestamptz default now(), last_sign_in_at timestamptz
  );
  create type auth.factor_status as enum ('unverified', 'verified');
  create table auth.mfa_factors (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade, status auth.factor_status not null
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
  create schema storage;
  grant usage on schema storage to anon, authenticated, service_role;
  create table storage.buckets (
    id text primary key, name text not null, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id), name text
  );
  alter table storage.objects enable row level security;
  grant all on storage.buckets, storage.objects to anon, authenticated, service_role;
`

const migrations = 'supabase/migrations'

export async function createTestDb() {
  const db = new PGlite()
  await db.exec(supabaseStandIn)
  for (const file of readdirSync(migrations).filter((name) => name.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(`${migrations}/${file}`, 'utf8'))
  }

  const inRole = <T>(role: string, userId: string | null, fn: (db: Db) => Promise<T>, aal = 'aal1') =>
    db.transaction(async (tx) => {
      const claims = JSON.stringify(userId ? { sub: userId, role, aal } : { role })
      await tx.query("select set_config('request.jwt.claims', $1, true)", [claims])
      await tx.exec(`set local role ${role}`)
      return fn(tx)
    }) as Promise<T>

  return {
    /** Full access, like the SQL editor. */
    admin: db as Db,
    /** Runs as a signed-in user, or a signed-out visitor when the id is null. */
    as: <T>(userId: string | null, fn: (db: Db) => Promise<T>) =>
      inRole(userId ? 'authenticated' : 'anon', userId, fn),
    /** The same, after the person also gave a sign-in code. */
    asWithCode: <T>(userId: string, fn: (db: Db) => Promise<T>) => inRole('authenticated', userId, fn, 'aal2'),
    /** Runs like our own scripts, which hold the secret key. */
    asService: <T>(fn: (db: Db) => Promise<T>) => inRole('service_role', null, fn),
    async makeUser(role: Role) {
      const { rows } = await db.query<{ id: string }>(
        'insert into auth.users (email) values ($1) returning id',
        [`${role}-${crypto.randomUUID()}@example.test`],
      )
      const id = rows[0].id
      await db.query('update public.user_roles set role = $1 where user_id = $2', [role, id])
      return id
    },
    close: () => db.close(),
  }
}

export type TestDb = Awaited<ReturnType<typeof createTestDb>>

export async function one<T>(db: Db, sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await db.query<T>(sql, params)
  if (rows.length !== 1) throw new Error(`expected 1 row, got ${rows.length}: ${sql}`)
  return rows[0]
}
