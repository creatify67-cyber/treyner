// Gives the admin role to FIRST_ADMIN_EMAIL. Sign up in the app with that address first.
import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY
const email = process.env.FIRST_ADMIN_EMAIL?.trim().toLowerCase()
if (!url || !key || !email) {
  throw new Error('Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY and FIRST_ADMIN_EMAIL in .env.local')
}
const supabase = createClient(url, key, { auth: { persistSession: false } })

async function findUser() {
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw new Error(`Could not list accounts: ${error.message}`)
    const found = data.users.find((user) => user.email?.toLowerCase() === email)
    if (found || data.users.length < 1000) return found
  }
}

const user = await findUser()
if (!user) throw new Error('No account uses FIRST_ADMIN_EMAIL yet. Sign up in the app first, then run this again.')
if (!user.email_confirmed_at) throw new Error('That account is not confirmed yet. Open the link in the email first.')

const { error } = await supabase.from('user_roles').update({ role: 'admin' }).eq('user_id', user.id)
if (error) throw new Error(`Could not change the role: ${error.message}`)
console.log('Done: FIRST_ADMIN_EMAIL is now an admin.')
