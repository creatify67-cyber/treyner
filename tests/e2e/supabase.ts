import { createClient, type SupabaseClient } from '@supabase/supabase-js'

try {
  process.loadEnvFile('.env.local')
} catch {
  // CI has no keys; tests that need them are skipped there.
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY

/** True when the tests can use the development project. */
export const hasSupabase = Boolean(url && key && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)

export const service = (): SupabaseClient =>
  createClient(url!, key!, { auth: { persistSession: false } })

export type TestUser = { id: string; email: string; password: string }

export async function makeUser(role: 'user' | 'editor' | 'admin'): Promise<TestUser> {
  const email = `e2e-${crypto.randomUUID()}@example.com`
  const password = crypto.randomUUID()
  const db = service()
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) throw error
  if (role !== 'user') {
    const changed = await db.from('user_roles').update({ role }).eq('user_id', data.user.id)
    if (changed.error) throw changed.error
  }
  return { id: data.user.id, email, password }
}

/** Removes only the account this run made. */
export async function removeUser(user?: TestUser) {
  if (user) await service().auth.admin.deleteUser(user.id)
}
