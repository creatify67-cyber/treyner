import 'server-only'
import type { Account } from '@/lib/auth/current-user'
import { createServerSupabase } from '@/lib/supabase/server'

const WEEK_MS = 7 * 86_400_000

/**
 * True for an account somebody has only just opened and never agreed to anything in, so nothing is in it
 * and it may go when they say no. Accounts from before people were asked can be without a consent too;
 * those are older, and are never removed like this.
 */
export async function neverAgreed(account: Account): Promise<boolean> {
  if (Date.now() - Date.parse(account.joined) > WEEK_MS) return false
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.from('consents').select('version').eq('user_id', account.id).limit(1)
  return !error && data.length === 0
}
