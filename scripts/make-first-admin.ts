// Gives the admin role to FIRST_ADMIN_EMAIL. Sign up in the app with that address first.
import { createClient } from '@supabase/supabase-js'
import { findAccount } from './find-account.ts'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY
const email = process.env.FIRST_ADMIN_EMAIL?.trim().toLowerCase()
if (!url || !key || !email) {
  throw new Error('Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY and FIRST_ADMIN_EMAIL in .env.local')
}
const supabase = createClient(url, key, { auth: { persistSession: false } })

const user = await findAccount(supabase, email)
if (!user) throw new Error('No account uses FIRST_ADMIN_EMAIL yet. Sign up in the app first, then run this again.')
if (!user.email_confirmed_at) throw new Error('That account is not confirmed yet. Open the link in the email first.')

const { error } = await supabase.from('user_roles').update({ role: 'admin' }).eq('user_id', user.id)
if (error) throw new Error(`Could not change the role: ${error.message}`)
console.log('Done: FIRST_ADMIN_EMAIL is now an admin.')
