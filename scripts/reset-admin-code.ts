// Removes the authenticators of FIRST_ADMIN_EMAIL, or of the email given, so its owner gets in with
// the password alone and can add a new one. For a lost phone.
import { createClient } from '@supabase/supabase-js'
import { findAccount } from './find-account.ts'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY
const email = (process.argv[2] ?? process.env.FIRST_ADMIN_EMAIL)?.trim().toLowerCase()
if (!url || !key || !email) {
  throw new Error('Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY and FIRST_ADMIN_EMAIL in .env.local')
}
const supabase = createClient(url, key, { auth: { persistSession: false } })

const user = await findAccount(supabase, email)
if (!user) throw new Error('No account uses that email.')
const { data, error } = await supabase.auth.admin.mfa.listFactors({ userId: user.id })
if (error) throw new Error(`Could not read the authenticators: ${error.message}`)
for (const { id } of data.factors) {
  const removed = await supabase.auth.admin.mfa.deleteFactor({ id, userId: user.id })
  if (removed.error) throw new Error(`Could not remove an authenticator: ${removed.error.message}`)
}
console.log(`Done: ${data.factors.length} authenticator${data.factors.length === 1 ? '' : 's'} removed.`)
