// Lets another app offer "Sign in with Treyner": npm run app:register -- "Three Stops" https://…/callback
// Its secret is shown once by Supabase, so it goes into a file that git ignores, never onto the screen.
import { createClient } from '@supabase/supabase-js'
import { writeFileSync } from 'node:fs'

const [name, callback] = process.argv.slice(2)
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY
if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are missing in .env.local')
if (!name || !callback || new URL(callback).protocol !== 'https:') throw new Error('Give a name and the https address people come back to')

const { oauth } = createClient(url, key, { auth: { persistSession: false } }).auth.admin
const { data: known, error: unreadable } = await oauth.listClients()
if (unreadable) throw unreadable
// With no app yet, Supabase answers without a list.
if ((known.clients ?? []).some((client) => client.client_name === name)) throw new Error(`"${name}" is registered already. See Supabase, Authentication, OAuth Apps.`)

const { data, error } = await oauth.createClient({ client_name: name, redirect_uris: [callback] })
if (error) throw error
const file = `.env.${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.local`
writeFileSync(file, `TREYNER_CLIENT_ID=${data.client_id}\nTREYNER_CLIENT_SECRET=${data.client_secret}\n`, { mode: 0o600 })
console.log(`"${name}" may now ask people to sign in with Treyner.\nClient ID: ${data.client_id}\nThe secret is in ${file}. Put it where that app keeps its secrets, then delete the file.`)
