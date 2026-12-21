import type { SupabaseClient } from '@supabase/supabase-js'

/** The account with this email, looked for page by page. */
export async function findAccount(supabase: SupabaseClient, email: string) {
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) throw new Error(`Could not list accounts: ${error.message}`)
    const found = data.users.find((user) => user.email?.toLowerCase() === email)
    if (found || data.users.length < 1000) return found
  }
}
