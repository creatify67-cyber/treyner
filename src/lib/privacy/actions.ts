'use server'

import { createServerSupabase } from '@/lib/supabase/server'

/** Removes the signed-in person's account for good. Staff have to give up their role first. */
export async function deleteAccount(): Promise<'done' | 'staff' | 'failed'> {
  const supabase = await createServerSupabase()
  const { error } = await supabase.rpc('delete_my_account')
  if (error) return error.message.includes('staff_account') ? 'staff' : 'failed'
  // The account is gone already; this only clears the cookies.
  await supabase.auth.signOut({ scope: 'local' })
  return 'done'
}
