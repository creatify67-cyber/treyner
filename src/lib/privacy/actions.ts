'use server'

import { getAccount } from '@/lib/auth/current-user'
import { createServerSupabase } from '@/lib/supabase/server'
import { neverAgreed } from './new-account'
import { PRIVACY_VERSION } from './policy'

/** Writes down that the signed-in person agreed to the text in force. */
export async function agree(): Promise<boolean> {
  const supabase = await createServerSupabase()
  return !(await supabase.rpc('agree', { to_version: PRIVACY_VERSION })).error
}

/** Signs out somebody who does not agree. An account opened a moment ago goes too; an older one keeps everything. */
export async function decline(): Promise<boolean> {
  const account = await getAccount()
  const supabase = await createServerSupabase()
  if (account && !account.agreed && (await neverAgreed(account))) {
    if ((await supabase.rpc('delete_my_account')).error) return false
  }
  await supabase.auth.signOut({ scope: 'local' })
  return true
}

/** Removes the signed-in person's account for good. Staff have to give up their role first. */
export async function deleteAccount(): Promise<'done' | 'staff' | 'failed'> {
  const supabase = await createServerSupabase()
  const { error } = await supabase.rpc('delete_my_account')
  if (error) return error.message.includes('staff_account') ? 'staff' : 'failed'
  // The account is gone already; this only clears the cookies.
  await supabase.auth.signOut({ scope: 'local' })
  return 'done'
}
